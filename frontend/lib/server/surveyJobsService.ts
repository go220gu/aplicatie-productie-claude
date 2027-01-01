import type PocketBase from 'pocketbase';
import type {RecordModel} from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { quickProgressAccess } from './quickProgressAccess';
import { SurveysService } from './surveysService';
import { validateSurveyPhotos, readSurveyPhoto } from './surveyPhotoStorage';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';
import { isSurveyJob, validateSurveyJob, validatePhotoDimensions, validatePhotoTitle, type SurveyJob, type SurveyJobDraft, type SurveyJobPhoto } from '../surveyJobs';
import type { SurveyItem } from '../surveys';
import {validatePhotoCallouts} from '../surveyPhotoCallouts';
import {validatePhotoDetails} from '../surveyPhotoDetails';
import {validatePhotoView} from '../surveyPhotoGestures';
import {validatePhotoSurfaces} from '../surveyPhotoSurfaces';
type Actor={id:string;client:PocketBase};
const hash=(key:string)=>createHash('sha256').update('survey-jobs:'+key).digest('hex').slice(0,15);
const marker=(id:string)=>hash('job:'+id);
const optional=async<T>(p:Promise<T>)=>{try{return await p;}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}};
/** Releveul pornit dintr-un montaj, scris împreună cu el. Clientul scris de mână și agentul lipsă nu îl opresc: se completează la prima modificare a releveului. */
export function releveuLegat(b:ReturnType<PocketBase['createBatch']>,montaj:string,owner:string,data:SurveyJobDraft,client:string){
  const id='rv2'+hash(`montaj:${montaj}`).slice(0,12),at=new Date().toISOString(),zi=(v:string)=>v?`${v} 12:00:00.000Z`:'',interval=data.deadlineType==='interval';
  b.collection('workflow_issue_commits').create({id:hash(`guard:${id}:1`),kind:'revision',issue_key:id,revision:1,fingerprint:'surveys:job-guard'});
  b.collection('comenzi').create({id,titlu:`[Releveu] ${data.title}`,client,client_ref:data.clientId||null,agent_vanzari_ref:data.agentId||null,prioritate:data.priority,descriere:data.details,tags_utilaje:data.machines,tags_persoane:data.people,status:'releveu',in_productie:false,este_ferma:true,tip_deadline:interval?'flexibil':data.deadlineType,termen_limita:zi(interval?data.deadlineEnd:data.deadline),data_start:interval?zi(data.deadline):at,elemente_oferta:[],status_flux:{},planificare_resurse:{}});
  b.collection('site_surveys').create({id,owner,title:data.title,client,order:id,at});
  b.collection('workflow_issue_commits').create({id:marker(id),kind:'revision',issue_key:id,revision:1,fingerprint:'surveys:job',cursor:{...data,montaj,version:2,signature:hash(JSON.stringify(data)),owner,at}});
  return id;
}
export class SurveyJobsService {
  constructor(private admin:PocketBase,private fetcher:typeof fetch=fetch){}
  private accessCache=new Map<string,ReturnType<SurveyJobsService['loadAccess']>>();
  private schemaChecked=false;
  private async schema(){
    if(this.schemaChecked)return;
    for(const name of ['site_surveys','site_survey_items']){
      const schema=await optional(this.admin.collections.getOne(name));
      const expected=name==='site_surveys'?['owner','title','client','order','at']:['project','actor','revision','data','photo','at'];
      if(!schema||expected.some(field=>!schema.fields?.some(f=>f.name===field)))throw new WorkflowIssueError('Colecțiile releveelor sunt incomplete. Importă pocketbase/surveys/upgrade-manual.json cu Merge, fără ștergeri.',503);
      if(['listRule','viewRule','createRule','updateRule','deleteRule'].some(rule=>schema[rule]!==null)||name==='site_survey_items'&&!schema.fields.find(f=>f.name==='photo')?.protected)throw new WorkflowIssueError('Colecțiile releveelor trebuie să aibă regulile Locked, iar fotografia Protected.',503);
    }this.schemaChecked=true;
  }
  async access(actor:Actor){
    let result=this.accessCache.get(actor.id);if(!result){result=this.loadAccess(actor);this.accessCache.set(actor.id,result);}return result;
  }
  // Tombstone first, then bounded cleanup. Retrying never touches the parent order.
  async remove(actor:Actor,id:string){
    if(!isSurveyJob(id))throw new WorkflowIssueError('Releveu invalid.',404);
    const access=await this.access(actor);
    if(!access.canCreate)throw new WorkflowIssueError('Nu ai drept de ștergere a releveelor.',403);
    let stored=await optional(this.admin.collection('workflow_issue_commits').getOne(marker(id),{requestKey:null}));
    if(stored?.cursor?.version!==2)throw new WorkflowIssueError('Releveul nu există.',404);
    if(!stored.cursor.deleted){
      await this.authorized(actor,id);
      const revision=stored.revision+1,batch=this.admin.createBatch();
      batch.collection('workflow_issue_commits').create({id:hash(`guard:${id}:${revision}`),kind:'revision',issue_key:id,revision,fingerprint:'surveys:job-guard'});
      batch.collection('workflow_issue_commits').update(stored.id,{revision,cursor:{...stored.cursor,deleted:true,deletedBy:actor.id}});
      batch.collection('comenzi').update(id,{status:'anulata'});
      try{await batch.send();}catch(e){const current=await optional(this.admin.collection('workflow_issue_commits').getOne(marker(id)));if(!current?.cursor?.deleted)throw e;}
      stored=await this.admin.collection('workflow_issue_commits').getOne(marker(id));
    }
    if(!stored)throw new WorkflowIssueError('Releveul nu există.',404);
    if(!access.admin&&stored.cursor.deletedBy!==actor.id)throw new WorkflowIssueError('Ștergerea a fost inițiată de alt coleg.',403);
    const sources=[['site_survey_items','project'],['comenzi_simulari','comanda'],['calendar_entries','comanda']] as const;
    const rows=await Promise.all(sources.map(([name,field])=>this.admin.collection(name).getList(1,10,{filter:this.admin.filter(`${field}={:id}`,{id}),requestKey:null})));
    if(rows.some(r=>r.items.length)){
      const batch=this.admin.createBatch();
      rows.forEach((list,index)=>list.items.forEach(row=>{
        if(index===0)batch.collection('workflow_issue_commits').create({id:hash(`photo-guard:${row.id}:${row.revision}`),kind:'revision',issue_key:id,revision:row.revision,fingerprint:'surveys:photo-guard'});
        batch.collection(sources[index][0]).delete(row.id);
      }));
      try{await batch.send();}catch(e){const latest=await Promise.all(rows[0].items.map(row=>optional(this.admin.collection('site_survey_items').getOne(row.id))));if(!latest.some((row,index)=>!row||row.revision!==rows[0].items[index].revision))throw e;}
      return {removed:false};
    }
    const order=await optional(this.admin.collection('comenzi').getOne(id)),project=await optional(this.admin.collection('site_surveys').getOne(id));
    if(order||project){const batch=this.admin.createBatch();if(order)batch.collection('comenzi').delete(id);if(project)batch.collection('site_surveys').delete(id);await batch.send();}
    return {removed:true};
  }
  private async loadAccess(actor:Actor){
    const [rights,legacy,rules,user,tags]=await Promise.all([quickProgressAccess(this.admin,actor.id),new SurveysService(this.admin).access(actor),this.admin.collection('role_permissions').getFullList({requestKey:null}),this.admin.collection('users').getOne(actor.id,{requestKey:null}),this.admin.collection('global_tags').getFullList({expand:'linked_operators',requestKey:null})]);
    const roles=Array.isArray(user.roluri)?user.roluri:[];
    const create=rights.canManage||legacy.allowed||rules.some(r=>(roles.includes(r.role_id)||roles.includes(r.role_name))&&(r.permissions?.calendar==='edit'||r.permissions?.lista_comenzi==='edit'));
    return {admin:rights.canManage,canCreate:create,user,tags,archive:legacy.allowed||rights.canManage};
  }
  private async stored(id:string){if(!isSurveyJob(id))throw new WorkflowIssueError('Releveu invalid.',404);const row=await optional(this.admin.collection('workflow_issue_commits').getOne(marker(id),{requestKey:null}));if(row?.cursor?.version!==2||row.cursor.deleted)throw new WorkflowIssueError('Releveul nu există.',404);return row;}
  private visible(actor:Actor,access:Awaited<ReturnType<SurveyJobsService['access']>>,stored:RecordModel,order:RecordModel){
    const people=access.tags.filter(t=>t.tip==='persoana'&&(t.user_associated===actor.id||Array.isArray(t.user_associated)&&t.user_associated.includes(actor.id)));
    return access.admin||stored.cursor.owner===actor.id||people.some(t=>Array.isArray(order.tags_persoane)&&(order.tags_persoane.includes(t.id)||order.tags_persoane.includes(t.nume)))||operatorOwnsProductionOrder(order,actor.id,access.user.assigned_machines,access.tags);
  }
  private async authorized(actor:Actor,id:string){
    const [access,stored,order]=await Promise.all([this.access(actor),this.stored(id),this.admin.collection('comenzi').getOne(id,{requestKey:null})]);
    if(!this.visible(actor,access,stored,order))throw new WorkflowIssueError('Acest releveu nu îți este atribuit.',403);
    return {access,stored,order};
  }
  private async listJobs(actor:Actor,orders:RecordModel[],metadata?:RecordModel[]){
    if(!orders.length)return [];
    const access=await this.access(actor),filter=(field:string,values:string[])=>[...new Set(values)].map(value=>this.admin.filter(`${field}={:value}`,{value})).join(' || ');
    const markers=metadata||await this.admin.collection('workflow_issue_commits').getFullList({filter:'fingerprint="surveys:job" && ('+filter('issue_key',orders.map(o=>o.id))+')',fields:'issue_key,revision,cursor',requestKey:null});
    const rows=orders.flatMap(order=>{const stored=markers.find(m=>m.issue_key===order.id);return isSurveyJob(order.id)&&stored?.cursor?.version===2&&!stored.cursor.deleted&&this.visible(actor,access,stored,order)?[{order,stored}]:[];});
    if(!rows.length)return [];
    const agentIds=rows.map(r=>String(r.stored.cursor.agentId)),parentIds=rows.map(r=>String(r.stored.cursor.parentOrder||'')).filter(Boolean);
    const [agents,parents]=await Promise.all([
      this.admin.collection('agenti_vanzari').getFullList({filter:filter('id',agentIds),fields:'id,nume',requestKey:null}),
      parentIds.length?actor.client.collection('comenzi').getFullList({filter:filter('id',parentIds),fields:'id,titlu,ibee_id,numar',requestKey:null}).catch(e=>{if([403,404].includes(Number((e as {status?:number}).status)))return [];throw e;}):[],
    ]);
    return rows.map(({order,stored})=>{const parent=parents.find(p=>p.id===stored.cursor.parentOrder);return {...stored.cursor,id:order.id,revision:stored.revision,client:order.client,agentName:agents.find(a=>a.id===stored.cursor.agentId)?.nume||'',parentTitle:parent?`${parent.ibee_id||'—'} · ${parent.titlu}`:stored.cursor.parentOrder?'Comandă indisponibilă':''} as SurveyJob;});
  }
  async get(actor:Actor,id:string):Promise<SurveyJob>{const {stored,order}=await this.authorized(actor,id);let parentTitle='';if(stored.cursor.parentOrder){const parent=await optional(actor.client.collection('comenzi').getOne(stored.cursor.parentOrder,{fields:'id,titlu,ibee_id,numar'}));parentTitle=parent?`${parent.ibee_id||'—'} · ${parent.titlu}`:'Comandă indisponibilă';}const agent=await optional(this.admin.collection('agenti_vanzari').getOne(stored.cursor.agentId));return {...stored.cursor,id,revision:stored.revision,client:order.client,agentName:agent?.nume||'',parentTitle} as SurveyJob;}
  async list(actor:Actor,page:number,parent?:string){
    const access=await this.access(actor),clauses=['id ~ "rv2"'];
    if(parent){
      if(!/^[a-z0-9]{15}$/.test(parent))throw new WorkflowIssueError('Comandă invalidă.');await actor.client.collection('comenzi').getOne(parent,{fields:'id'});
      const links=await this.admin.collection('workflow_issue_commits').getList(page,30,{filter:this.admin.filter('fingerprint="surveys:job" && cursor.parentOrder={:parent}',{parent}),sort:'-id',skipTotal:true,requestKey:null});
      const records=links.items.length?await this.admin.collection('comenzi').getFullList({filter:links.items.map(r=>this.admin.filter('id={:id}',{id:r.issue_key})).join(' || '),requestKey:null}):[];
      const items=await this.listJobs(actor,records,links.items);
      return {items,hasMore:links.items.length===30,canCreate:access.canCreate,archive:access.archive};
    }
    if(!access.admin){
      const owned=await this.admin.collection('site_surveys').getFullList({filter:this.admin.filter('owner={:actor} && id ~ "rv2"',{actor:actor.id}),fields:'id',requestKey:null});
      const membership=access.tags.filter(tag=>tag.tip==='persoana'&&(tag.user_associated===actor.id||Array.isArray(tag.user_associated)&&tag.user_associated.includes(actor.id))||tag.tip==='utilaj'&&operatorOwnsProductionOrder({tags_utilaje:[tag.nume]},actor.id,access.user.assigned_machines,access.tags));
      const filters=[...owned.map(row=>this.admin.filter('id={:id}',{id:row.id})),...membership.flatMap(tag=>[tag.id,tag.nume].map(value=>this.admin.filter(`${tag.tip==='persoana'?'tags_persoane':'tags_utilaje'} ~ {:value}`,{value})))];
      if(!filters.length)return {items:[],hasMore:false,canCreate:access.canCreate,archive:access.archive};clauses.push('('+filters.join(' || ')+')');
    }
    const records=await this.admin.collection('comenzi').getList(page,30,{filter:clauses.join(' && '),sort:'-created,-id',skipTotal:true,requestKey:null});
    const items=await this.listJobs(actor,records.items);
    return {items,hasMore:records.items.length===30,canCreate:access.canCreate,archive:access.archive};
  }
  async save(actor:Actor,input:Record<string,unknown>){
    const access=await this.access(actor);if(!access.canCreate)throw new WorkflowIssueError('Nu ai drept de creare sau editare a releveelor.',403);
    await this.schema();
    let data;try{data=validateSurveyJob(input);}catch(e){throw new WorkflowIssueError((e as Error).message);}
    const updating=!!input.id;if(updating&&!isSurveyJob(input.id))throw new WorkflowIssueError('Releveu invalid.');
    if(!updating&&(typeof input.requestId!=='string'||!/^[a-z0-9]{15}$/.test(input.requestId)))throw new WorkflowIssueError('Cerere invalidă.');
    const id=updating?String(input.id):'rv2'+hash(`${actor.id}:${input.requestId}`).slice(0,12);
    const previous=await optional(this.admin.collection('workflow_issue_commits').getOne(marker(id),{requestKey:null}));
    if(updating){await this.authorized(actor,id);if(previous?.revision!==input.revision)throw new WorkflowIssueError('Un coleg a modificat releveul. Reîncarcă; datele tale sunt păstrate.',409);}
    else if(previous){if(previous.cursor.owner!==actor.id||previous.cursor.signature!==hash(JSON.stringify(data)))throw new WorkflowIssueError('Cererea a fost deja salvată cu alte date. Deschide releveul existent înainte de a continua.',409);return this.get(actor,id);}
    const [client,agent]=await Promise.all([actor.client.collection('clienti').getOne(data.clientId),actor.client.collection('agenti_vanzari').getOne(data.agentId)]);
    if(!client||!agent)throw new WorkflowIssueError('Client sau agent indisponibil.');
    if(data.parentOrder){if(data.parentOrder===id||isSurveyJob(data.parentOrder))throw new WorkflowIssueError('Alege o comandă normală ca părinte.');await actor.client.collection('comenzi').getOne(data.parentOrder,{fields:'id'});}
    for(const [names,type] of [[data.machines,'utilaj'],[data.people,'persoana']] as const)if(names.some(name=>!access.tags.some(t=>t.tip===type&&(t.nume===name||t.id===name))))throw new WorkflowIssueError('O etichetă nu mai există. Reîncarcă lista.');
    const priority=await this.admin.collection('workflow_priorities').getList(1,1,{filter:this.admin.filter('slug={:slug}',{slug:data.priority})});if(!priority.items.length)throw new WorkflowIssueError('Prioritate invalidă.');
    const at=previous?.cursor?.at||new Date().toISOString(),revision=Number(previous?.revision||0)+1;
    const order={titlu:`[Releveu] ${data.title}`,client:String(client.nume||client.name||''),client_ref:data.clientId,agent_vanzari_ref:data.agentId,prioritate:data.priority,descriere:data.details,tags_utilaje:data.machines,tags_persoane:data.people,status:'releveu',in_productie:false,este_ferma:true,tip_deadline:data.deadlineType==='interval'?'flexibil':data.deadlineType,termen_limita:data.deadlineType==='tbd'?'':`${data.deadlineType==='interval'?data.deadlineEnd:data.deadline} 12:00:00.000Z`,data_start:data.deadlineType==='interval'?`${data.deadline} 12:00:00.000Z`:at,...(updating?{}:{elemente_oferta:[],status_flux:{},planificare_resurse:{}})};
    const batch=this.admin.createBatch();
    batch.collection('workflow_issue_commits').create({id:hash(`guard:${id}:${revision}`),kind:'revision',issue_key:id,revision,fingerprint:'surveys:job-guard'});
    if(updating){batch.collection('comenzi').update(id,order);batch.collection('site_surveys').update(id,{title:data.title,client:order.client});}else{batch.collection('comenzi').create({id,...order});batch.collection('site_surveys').create({id,owner:actor.id,title:data.title,client:order.client,order:id,at});}
    batch.collection('workflow_issue_commits').upsert({id:marker(id),kind:'revision',issue_key:id,revision,fingerprint:'surveys:job',cursor:{...data,...(previous?.cursor?.montaj?{montaj:previous.cursor.montaj}:{}),version:2,signature:hash(JSON.stringify(data)),owner:previous?.cursor?.owner||actor.id,at}});
    try{await batch.send();}catch(e){const current=await optional(this.admin.collection('workflow_issue_commits').getOne(marker(id)));if(!updating&&current?.cursor?.owner===actor.id)return this.get(actor,id);if(current&&current.revision!==previous?.revision)throw new WorkflowIssueError('Releveul a fost modificat de un coleg. Valorile tale sunt păstrate.',409);throw e;}
    return this.get(actor,id);
  }
  async photos(actor:Actor,id:string,page:number){await this.authorized(actor,id);const rows=await this.admin.collection('site_survey_items').getList<SurveyJobPhoto>(page,40,{filter:this.admin.filter('project={:id}',{id}),sort:'at,id',skipTotal:true,requestKey:null});return {items:rows.items,hasMore:rows.items.length===40};}
  async upload(actor:Actor,id:string,requestId:string,file:File){
    await this.authorized(actor,id);await this.schema();if(!/^[a-z0-9]{15}$/.test(requestId))throw new WorkflowIssueError('Cerere invalidă.');
    const bytes=await validateSurveyPhotos([file]),photoId=hash(`upload:${actor.id}:${requestId}`),signature=createHash('sha256').update(id).update(bytes[0]).digest('hex');
    const replay=async()=>{const old=await optional(this.admin.collection('site_survey_items').getOne<SurveyJobPhoto>(photoId,{requestKey:null}));if(old&&(old.project!==id||old.data.signature!==signature||old.data.version!==2))throw new WorkflowIssueError('Cererea a fost deja folosită pentru altă fotografie.',409);return old;};
    const ensureActive=async(photo:SurveyJobPhoto)=>{try{await this.stored(id);return photo;}catch(e){await optional(this.admin.collection('site_survey_items').delete(photo.id));throw e;}};
    const previous=await replay();if(previous)return ensureActive(previous);
    const form=new FormData();for(const [key,value] of Object.entries({id:photoId,project:id,actor:actor.id,state:'draft',revision:1,at:new Date().toISOString(),data:JSON.stringify({version:2,signature,dimensions:[]})}))form.set(key,String(value));
    form.set('photo',file,`foto.${file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'}`);
    try{return await ensureActive(await this.admin.collection('site_survey_items').create<SurveyJobPhoto>(form,{requestKey:null}));}catch(e){const saved=await replay();if(saved)return ensureActive(saved);throw e;}
  }
  async editPhoto(actor:Actor,id:string,input:Record<string,unknown>,remove=false){
    await this.authorized(actor,id);if(typeof input.photoId!=='string'||!/^[a-z0-9]{15}$/.test(input.photoId))throw new WorkflowIssueError('Fotografie invalidă.');
    const photo=await optional(this.admin.collection('site_survey_items').getOne<SurveyJobPhoto>(input.photoId));if(!photo&&remove)return {removed:true};if(!photo||photo.project!==id||photo.data.version!==2)throw new WorkflowIssueError('Fotografia nu aparține releveului.',404);if(photo.revision!==input.revision)throw new WorkflowIssueError('Fotografia a fost modificată de un coleg. Reîncarcă înainte de a continua.',409);
    if(remove&&(photo.data.details?.length||photo.data.detailParent))throw new WorkflowIssueError('Șterge mai întâi detaliile din fotografia principală. Fotografiile de detaliu se șterg folosind lupa lor.');
    let dimensions,title,surfaces,callouts,view;try{view=input.view===undefined?photo.data.view:validatePhotoView(input.view);dimensions=remove?[]:validatePhotoDimensions(input.dimensions);title=input.title===undefined?photo.data.title:validatePhotoTitle(input.title);surfaces=remove?[]:validatePhotoSurfaces(input.surfaces===undefined?photo.data.surfaces:input.surfaces,dimensions);callouts=remove?[]:validatePhotoCallouts(input.callouts===undefined?photo.data.callouts:input.callouts,[...dimensions.map(d=>d.id),...surfaces.map(s=>s.id)]);validatePhotoDetails(photo.data.details,[...dimensions.map(d=>d.id),...surfaces.map(s=>s.id),...callouts.map(c=>c.id)]);}catch(e){throw new WorkflowIssueError((e as Error).message);}
    const batch=this.admin.createBatch();batch.collection('workflow_issue_commits').create({id:hash(`photo-guard:${photo.id}:${photo.revision}`),kind:'revision',issue_key:id,revision:photo.revision,fingerprint:'surveys:photo-guard'});
    if(remove){batch.collection('site_survey_items').delete(photo.id);batch.collection('site_surveys').update(id,{order:id});}else batch.collection('site_survey_items').update(photo.id,{revision:photo.revision+1,data:{...photo.data,dimensions,surfaces,callouts,...(view===undefined?{}:{view}),...(title===undefined?{}:{title})}});
    try{await batch.send();}catch(e){const current=await optional(this.admin.collection('site_survey_items').getOne(photo.id));if(!current&&remove)return {removed:true};if(!current||current.revision!==photo.revision)throw new WorkflowIssueError('Salvare concurentă; modificările tale nu au fost suprascrise. Reîncarcă fotografia.',409);throw e;}
    return remove?{removed:true}:this.admin.collection('site_survey_items').getOne(photo.id);
  }
  async detail(actor:Actor,id:string,input:Record<string,unknown>){
    await this.authorized(actor,id);
    if(typeof input.parentId!=='string'||!/^[a-z0-9]{15}$/.test(input.parentId)||!['save','remove'].includes(String(input.action)))throw new WorkflowIssueError('Cerere de detaliu invalidă.');
    const collection=this.admin.collection('site_survey_items'),parent=await collection.getOne<SurveyJobPhoto>(input.parentId);
    if(parent.project!==id||parent.data.version!==2||parent.data.detailParent)throw new WorkflowIssueError('Detaliile se adaugă doar unei fotografii principale din acest releveu.');
    const current=parent.data.details||[],raw=input.detail as {id?:string}|undefined,old=current.find(d=>d.id===(input.action==='remove'?input.detailId:raw?.id));
    if(input.action==='remove'&&!old)return{parent,photos:[],removed:[]};
    let details=current,child:SurveyJobPhoto|undefined,removed:SurveyJobPhoto|undefined;
    if(input.action==='remove'){removed=await collection.getOne<SurveyJobPhoto>(old!.photoId);details=current.filter(d=>d.id!==old!.id);}
    else{
      try{details=validatePhotoDetails([...current.filter(d=>d.id!==raw?.id),input.detail],[...parent.data.dimensions.map(d=>d.id),...(parent.data.surfaces||[]).map(s=>s.id),...(parent.data.callouts||[]).map(c=>c.id)]);}catch(e){throw new WorkflowIssueError((e as Error).message);}
      const next=details.at(-1)!;if(next.photoId===parent.id)throw new WorkflowIssueError('O fotografie nu poate fi propriul detaliu.');
      child=await collection.getOne<SurveyJobPhoto>(next.photoId);
      if(child.project!==id||child.data.version!==2||child.data.details?.length||(child.data.detailParent&&child.data.detailParent!==parent.id))throw new WorkflowIssueError('Fotografia aleasă nu poate fi legată ca detaliu.');
      if(old&&JSON.stringify(validatePhotoDetails([old])[0])===JSON.stringify(next)&&child.data.detailParent===parent.id)return{parent,photos:[child],removed:[]};
      if(child.revision!==input.childRevision)throw new WorkflowIssueError('Fotografia de detaliu a fost modificată. Reîncarcă înainte de salvare.',409);
      if(old){details=current.map(d=>d.id===old.id?next:d);if(old.photoId!==next.photoId)removed=await collection.getOne<SurveyJobPhoto>(old.photoId);}
    }
    if(parent.revision!==input.revision)throw new WorkflowIssueError('Fotografia principală a fost modificată. Reîncarcă înainte de a lega detaliul.',409);
    if(removed&&(removed.project!==id||removed.data.detailParent!==parent.id||removed.data.details?.length))throw new WorkflowIssueError('Legătura detaliului nu mai este validă.',409);
    if(removed&&removed.revision!==(input.action==='remove'?input.childRevision:input.previousChildRevision))throw new WorkflowIssueError('Fotografia veche de detaliu a fost modificată. Reîncarcă înainte de ștergere sau înlocuire.',409);
    const batch=this.admin.createBatch(),guard=(p:SurveyJobPhoto)=>batch.collection('workflow_issue_commits').create({id:hash(`photo-guard:${p.id}:${p.revision}`),kind:'revision',issue_key:id,revision:p.revision,fingerprint:'surveys:photo-guard'});
    guard(parent);batch.collection('site_survey_items').update(parent.id,{revision:parent.revision+1,data:{...parent.data,details}});
    if(child){guard(child);batch.collection('site_survey_items').update(child.id,{revision:child.revision+1,data:{...child.data,detailParent:parent.id}});}
    if(removed){guard(removed);batch.collection('site_survey_items').delete(removed.id);}
    try{await batch.send();}catch(e){const fresh=await collection.getOne<SurveyJobPhoto>(parent.id),freshChild=child?await optional(collection.getOne<SurveyJobPhoto>(child.id)):undefined,freshRemoved=removed?await optional(collection.getOne<SurveyJobPhoto>(removed.id)):undefined;if(fresh.revision!==parent.revision||(child&&freshChild?.revision!==child.revision)||(removed&&freshRemoved?.revision!==removed.revision))throw new WorkflowIssueError('Un coleg a modificat fotografia sau detaliul. Modificările tale nu au fost suprascrise; reîncarcă.',409);throw e;}
    return{parent:await collection.getOne<SurveyJobPhoto>(parent.id),photos:child?[await collection.getOne<SurveyJobPhoto>(child.id)]:[],removed:removed?[removed.id]:[]};
  }
  async image(actor:Actor,id:string,photoId:string){await this.authorized(actor,id);const photo=await this.admin.collection('site_survey_items').getOne<SurveyItem>(photoId);if(photo.project!==id)throw new WorkflowIssueError('Fotografie indisponibilă.',404);const image=await readSurveyPhoto(this.admin,this.fetcher,photo);return new Response(image.bytes,{headers:{'Content-Type':image.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
  async references(actor:Actor,id:string){await this.authorized(actor,id);const rows=await this.admin.collection('comenzi_simulari').getFullList({filter:this.admin.filter('comanda={:id}',{id}),sort:'created,id',requestKey:null});return rows.map(r=>({id:r.id,name:r.nume_original||r.imagine,file:r.imagine}));}
  async reference(actor:Actor,id:string,referenceId:string){await this.authorized(actor,id);const row=await this.admin.collection('comenzi_simulari').getOne(referenceId);if(row.comanda!==id)throw new WorkflowIssueError('Referință indisponibilă.',404);const token=await this.admin.files.getToken(),response=await this.fetcher(this.admin.files.getURL(row,row.imagine,{token}),{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw new WorkflowIssueError('Referința nu poate fi încărcată.',503);return new Response(await response.arrayBuffer(),{headers:{'Content-Type':response.headers.get('content-type')||'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});}
  async addReference(actor:Actor,id:string,file:File){await this.authorized(actor,id);const bytes=new Uint8Array(await file.arrayBuffer());const pdf=file.type==='application/pdf'&&new TextDecoder().decode(bytes.slice(0,5))==='%PDF-',image=['image/jpeg','image/png','image/webp'].includes(file.type);if(!file.size||file.size>3000000||(!pdf&&!image))throw new WorkflowIssueError('Referințele acceptă imagini sau PDF de maximum 3 MB.');if(image){const {validateSurveyPhotos}=await import('./surveyPhotoStorage');await validateSurveyPhotos([file]);}const form=new FormData();form.set('comanda',id);form.set('nume_original',file.name.slice(0,180));form.set('imagine',file,`referinta.${pdf?'pdf':file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'}`);const saved=await this.admin.collection('comenzi_simulari').create(form);try{await this.stored(id);return saved;}catch(e){await optional(this.admin.collection('comenzi_simulari').delete(saved.id));throw e;}}
}
