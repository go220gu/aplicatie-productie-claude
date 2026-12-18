import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { quickOptional, quickProgressAccess } from './quickProgressAccess';
import { halaUserMachines, halaOrderIncluded, halaOrderDepartments, type HalaTag, type HalaOrder } from '../halaDepartments';
import { reportText, REPORT_MAX_PHOTOS, REPORT_MAX_PHOTO_BYTES, type ReportWork, type OperatorReport, type ReportAccess } from '../operatorReports';

type Actor = { id: string; client: PocketBase };
const STORE = 'operator_reports';
const hash = (value: string) => createHash('sha256').update('operator-reports:' + value).digest('hex').slice(0, 15);
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : typeof value === 'string' ? [value] : [];
const optional = async <T>(read: Promise<T>): Promise<T | null> => { try { return await read; } catch (e) { if (Number((e as {status?: number}).status) === 404) return null; throw e; } };

export class OperatorReportsService {
  constructor(private admin: PocketBase) {}
  async access(actor: Actor, includeUsers = false): Promise<ReportAccess> {
    const [rights, stored] = await Promise.all([quickProgressAccess(this.admin, actor.id, includeUsers), quickOptional(this.admin, hash('access'))]);
    const userIds = strings(stored?.cursor?.userIds);
    return { allowed: userIds.includes(actor.id), canManage: rights.canManage, revision: Number(stored?.revision || 0), ...(includeUsers && rights.canManage ? {userIds, users: rights.users?.map(user => ({id: user.id, name: user.name}))} : {}) };
  }
  async saveAccess(actor: Actor, input: Record<string, unknown>) {
    const access = await this.access(actor, true);
    if (!access.canManage) throw new WorkflowIssueError('Ai nevoie de drept de administrare.', 403);
    if (input.revision !== access.revision) throw new WorkflowIssueError('Configurația s-a schimbat. Reîncarcă înainte de salvare.', 409);
    if (!Array.isArray(input.userIds) || input.userIds.length > 80 || input.userIds.some(id => !validId(id) || !access.users?.some(user => user.id === id))) throw new WorkflowIssueError('Selectează maximum 80 de utilizatori valizi.');
    const batch = this.admin.createBatch();
    batch.collection('workflow_issue_commits').create({id: hash(`access-guard:${access.revision}`), kind: 'revision', issue_key: 'operator-reports', fingerprint: 'operator-reports:access-guard', revision: access.revision});
    batch.collection('workflow_issue_commits').upsert({id: hash('access'), kind: 'revision', issue_key: 'operator-reports', fingerprint: 'operator-reports:access', revision: access.revision + 1, cursor: {userIds: [...new Set(input.userIds)], actorId: actor.id, at: new Date().toISOString()}});
    try { await batch.send(); } catch (e) { if ((await this.access(actor)).revision !== access.revision) throw new WorkflowIssueError('Un coleg a modificat accesul. Reîncarcă.',409); throw e; }
    return this.access(actor, true);
  }
  private async schema() {
    const schema = await optional(this.admin.collections.getOne(STORE));
    const types = {reporter: 'text', target: 'text', status: 'select', submitted: 'text', revision: 'number', data: 'json', images: 'file'};
    const missing = Object.entries(types).filter(([name,type]) => !schema?.fields?.some(field => field.name === name && field.type === type)).map(([name]) => name);
    if (missing.length) throw new WorkflowIssueError(`Importă pocketbase/operator-reports/collections.json cu Merge with the existing collections. Colecția operator_reports lipsește sau este incompletă: ${missing.join(', ')}.`,503);
    if (!schema?.fields?.find(field => field.name === 'images')?.protected || ['listRule','viewRule','createRule','updateRule','deleteRule'].some(rule => schema[rule] !== null)) throw new WorkflowIssueError('operator_reports trebuie să aibă regulile API Locked și câmpul images Protected.',503);
  }
  private async catalog(actor: Actor) {
    const [user,tags] = await Promise.all([
      this.admin.collection('users').getOne(actor.id,{fields:'id,name,nume_complet,email,assigned_machines',requestKey:null}),
      this.admin.collection('global_tags').getFullList<HalaTag>({expand:'linked_operators',requestKey:null}),
    ]);
    return {user,tags,machines:halaUserMachines(tags,actor.id,user.assigned_machines)};
  }
  private orderWork(order: HalaOrder, machines: HalaTag[], tags: HalaTag[]): ReportWork {
    return {target: order.id, title: String(order.titlu || 'Comandă fără titlu'), client: String(order.client || ''), number: String(order.ibee_id || ''), departments: halaOrderDepartments(order,machines,tags).map(machine => machine.nume)};
  }
  async works(actor: Actor, query: string, page: number) {
    const {user,tags,machines} = await this.catalog(actor);
    const conditions: string[] = [];
    for (const tag of tags.filter(tag => tag.tip === 'persoana' && strings(tag.user_associated).includes(actor.id))) for (const value of [tag.id,tag.nume]) conditions.push(this.admin.filter('tags_persoane ~ {:value}',{value}));
    for (const machine of machines) { for (const value of [machine.id,machine.nume]) conditions.push(this.admin.filter('tags_utilaje ~ {:value}',{value})); conditions.push(this.admin.filter('planificare_resurse ~ {:name}',{name:machine.nume})); }
    const search = query.trim().slice(0,120), options = {sort:'-created,-id',skipTotal:true,requestKey:null};
    const orderFilter = conditions.length ? `(${conditions.join(' || ')}) && status !~ "livrat" && status !~ "anulat"` + (search ? ' && ' + this.admin.filter('(ibee_id ~ {:q} || client ~ {:q} || titlu ~ {:q})',{q:search}) : '') : '';
    const taskFilter = machines.map(machine => this.admin.filter('group_id={:group}',{group:`machine-task:${machine.id}`})).join(' || ');
    const [orders,tasks] = await Promise.all([
      orderFilter ? actor.client.collection('comenzi').getList(page,20,{...options,filter:orderFilter,fields:'id,titlu,client,ibee_id,tags_persoane,tags_utilaje,planificare_resurse'}) : null,
      taskFilter ? actor.client.collection('calendar_entries').getList(page,20,{...options,filter:`(${taskFilter}) && done=false` + (search ? ' && ' + this.admin.filter('text ~ {:q}',{q:search}) : ''),fields:'id,text,group_id'}) : null,
    ]);
    const works: ReportWork[] = (orders?.items || []).filter(order => halaOrderIncluded(order as HalaOrder,tags,actor.id,user.assigned_machines)).map(order => this.orderWork(order as HalaOrder,machines,tags));
    for (const task of tasks?.items || []) { const machine = machines.find(machine => task.group_id === `machine-task:${machine.id}`); if (machine) works.push({target:`task:${task.id}`,title:String(task.text || 'Task fără comandă'),client:'Task fără comandă',number:'',departments:[machine.nume]}); }
    return {works,hasMore:orders?.items.length === 20 || tasks?.items.length === 20};
  }
  private async target(actor: Actor, target: string) {
    const {user,tags,machines} = await this.catalog(actor);
    if (target.startsWith('task:') && validId(target.slice(5))) {
      const task = await actor.client.collection('calendar_entries').getOne(target.slice(5),{fields:'id,text,group_id',requestKey:null});
      const machine = machines.find(machine => task.group_id === `machine-task:${machine.id}`);
      if (!machine) throw new WorkflowIssueError('Taskul nu aparține unui departament al tău.',403);
      return {work:{target,title:String(task.text || 'Task fără comandă'),client:'Task fără comandă',number:'',departments:[machine.nume]},user};
    }
    if (!validId(target)) throw new WorkflowIssueError('Lucrare invalidă.');
    const order = await actor.client.collection('comenzi').getOne(target,{fields:'id,titlu,client,ibee_id,tags_persoane,tags_utilaje,planificare_resurse',requestKey:null});
    if (!halaOrderIncluded(order as HalaOrder,tags,actor.id,user.assigned_machines)) throw new WorkflowIssueError('Nu ești inclus în această lucrare.',403);
    return {work:this.orderWork(order as HalaOrder,machines,tags),user};
  }
  async create(actor: Actor, input: {target: string; text: string; requestId: string}, photos: File[]) {
    if (!validId(input.requestId)) throw new WorkflowIssueError('Identificator de trimitere invalid.');
    let text: string; try { text = reportText(input.text); } catch (e) { throw new WorkflowIssueError((e as Error).message); }
    if (photos.length > REPORT_MAX_PHOTOS) throw new WorkflowIssueError('Poți atașa maximum 6 fotografii.');
    const digest = createHash('sha256').update(JSON.stringify([input.target,text]));
    for (const photo of photos) {
      if (!photo.size || photo.size > REPORT_MAX_PHOTO_BYTES || !['image/jpeg','image/png','image/webp'].includes(photo.type)) throw new WorkflowIssueError('Fotografie invalidă sau prea mare. Alege din nou imaginile.');
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const valid = photo.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : photo.type === 'image/png' ? [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v) : String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
      if (!valid) throw new WorkflowIssueError('Conținutul fotografiei este invalid.');
      digest.update(photo.type).update(bytes);
    }
    const signature = digest.digest('hex'), id = hash(`${actor.id}:${input.requestId}`);
    await this.schema();
    const replay = async () => {
      const old = await optional(this.admin.collection(STORE).getOne<OperatorReport>(id,{requestKey:null}));
      if (old && (old.reporter !== actor.id || old.data.signature !== signature)) throw new WorkflowIssueError('Cererea a fost deja trimisă cu alt conținut. Reîncarcă formularul.',409);
      return old ? {id:old.id} : null;
    };
    const old = await replay(); if (old) return old;
    const {work,user} = await this.target(actor,input.target);
    const form = new FormData();
    for (const [key,value] of Object.entries({id,reporter:actor.id,target:work.target,status:'new',submitted:new Date().toISOString(),revision:1,data:JSON.stringify({work,author:String(user.nume_complet || user.name || user.email || actor.id),text,signature})})) form.set(key,String(value));
    photos.forEach((photo,i) => form.append('images',photo,`foto-${i+1}.${photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg'}`));
    try { const saved = await this.admin.collection(STORE).create(form,{requestKey:null}); return {id:saved.id}; }
    catch (e) { const result = await replay(); if (result) return result; throw e; }
  }
  private async reviewer(actor: Actor) { if (!(await this.access(actor)).allowed) throw new WorkflowIssueError('Nu ai acces la verificarea semnalărilor. Solicită acces în Administrare → Utilizatori → Semnalări.',403); }
  private async orderScope(actor: Actor, orderId?: string) {
    if (orderId === undefined) return '';
    if (!validId(orderId)) throw new WorkflowIssueError('Comandă invalidă.');
    await actor.client.collection('comenzi').getOne(orderId,{fields:'id',requestKey:null});
    return this.admin.filter('target={:id}',{id:orderId});
  }
  async summary(actor: Actor, orderId?: string) {
    const access = await this.access(actor);
    if (!access.allowed) return {...access,total:0};
    await this.schema();
    const scope = await this.orderScope(actor,orderId);
    const result = await this.admin.collection(STORE).getList(1,1,{filter:scope || 'status="new"',fields:'id',requestKey:null});
    return {...access,total:result.totalItems};
  }
  async list(actor: Actor, status: string, page: number, orderId?: string) {
    await this.reviewer(actor); await this.schema();
    const scope = await this.orderScope(actor,orderId);
    const filter = scope ? `(${scope})` + (status === 'all' ? '' : status === 'history' ? ' && status!="new"' : ' && status="new"') : status === 'history' ? 'status!="new"' : 'status="new"';
    const result = await this.admin.collection(STORE).getList<OperatorReport>(page,30,{filter,sort:'-submitted,-id',fields:'id,reporter,target,status,submitted,revision,data,images',requestKey:null});
    // Internal request signatures are never needed by clients.
    return {items:result.items.map(row => ({...row,data:{...row.data,signature:undefined}})),total:result.totalItems,hasMore:page < result.totalPages};
  }
  async review(actor: Actor, input: Record<string, unknown>) {
    await this.reviewer(actor); await this.schema();
    if (!validId(input.id) || !['resolved','not_needed'].includes(String(input.status))) throw new WorkflowIssueError('Acțiune invalidă.');
    const row = await this.admin.collection(STORE).getOne<OperatorReport>(input.id,{requestKey:null});
    if (row.status !== 'new' || row.revision !== input.revision) throw new WorkflowIssueError('Semnalarea a fost deja verificată. Reîncarcă lista.',409);
    const user = await this.admin.collection('users').getOne(actor.id,{fields:'id,nume_complet,name,email',requestKey:null});
    const reviewerName = String(user.nume_complet || user.name || user.email || actor.id);
    const authorExists = input.status === 'resolved' && await optional(this.admin.collection('users').getOne(row.reporter,{fields:'id',requestKey:null}));
    const batch = this.admin.createBatch();
    batch.collection('workflow_issue_commits').create({id:hash(`review:${row.id}:${row.revision}`),kind:'revision',issue_key:row.id,fingerprint:'operator-reports:review',revision:row.revision});
    batch.collection(STORE).update(row.id,{status:input.status,revision:row.revision+1,data:{...row.data,reviewedBy:actor.id,reviewerName,reviewedAt:new Date().toISOString()}});
    if (authorExists) {
      const work = row.data.work, label = [work.number ? `#${work.number}` : '',work.client,work.title].filter(Boolean).join(' · ');
      // Same transaction as the decision: a failed/retried review cannot lose or duplicate this receipt.
      batch.collection('notificari').create({id:hash(`resolved-notification:${row.id}:${row.revision}`),user_id:row.reporter,citit:false,tip:'info',link:`/semnaleaza/${row.id}`,text:`Mențiune rezolvată\n${reviewerName} a marcat ca rezolvată mențiunea ta pentru ${label}.`});
    }
    try { await batch.send(); } catch (e) { if ((await this.admin.collection(STORE).getOne(row.id)).revision !== row.revision) throw new WorkflowIssueError('Un coleg a verificat semnalarea între timp. Reîncarcă lista.',409); throw e; }
    return {ok:true};
  }
  private async readable(actor: Actor, id: string) {
    if (!validId(id)) throw new WorkflowIssueError('Semnalare invalidă.');
    const row = await this.admin.collection(STORE).getOne<OperatorReport>(id,{requestKey:null});
    // Authors can consult only their own receipt, without gaining access to the reviewer list.
    if (row.reporter !== actor.id) await this.reviewer(actor);
    return row;
  }
  async detail(actor: Actor, id: string) {
    const row = await this.readable(actor,id);
    return {...row,data:{...row.data,signature:undefined}};
  }
  async image(actor: Actor, id: string, filename: string) {
    const row = await this.readable(actor,id);
    if (!row.images.includes(filename)) throw new WorkflowIssueError('Fotografia nu există.',404);
    const token = await this.admin.files.getToken();
    const response = await fetch(this.admin.files.getURL(row,filename,{token}),{signal:AbortSignal.timeout(12000),cache:'no-store'});
    if (!response.ok) throw new WorkflowIssueError('Fotografia nu a putut fi încărcată.',503);
    return new Response(await response.arrayBuffer(),{headers:{'Content-Type':response.headers.get('content-type') || 'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
}
