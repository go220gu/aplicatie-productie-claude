import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { halaOrderDepartments, halaOrderIncluded, halaUserMachines, type HalaTag, type HalaOrder } from '../halaDepartments';
import { machinePlanKeys, machineTasksForDay, type MachineOrder, type MachinePlan } from '../machineCalendar';
import { standaloneMetadata, standalonePlanPayload, standaloneTasksAsOrders, type StandaloneTaskRecord } from '../machineStandaloneTasks';
import { bucharestClock } from '../notificationCenter';
import { WorkflowsService } from './workflowsService';
import { WorkflowIssueError } from './workflowIssuesService';
import { readAppFeatureState } from './appFeaturesService';
import { appFeatureEnabled, normalizeAppFeatures } from '../appFeatures';

type Data = Record<string, unknown>;
type Actor = { id: string; client: PocketBase };
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{15}$/.test(value);
const keyFor = (value: string) => createHash('sha256').update('hala-operations:' + value).digest('hex').slice(0, 15);
const STORE = 'workflow_issue_commits';
const optional = async (request: Promise<Data>) => { try { return await request; } catch (error) { if (Number((error as { status?: number }).status) === 404) return null; throw error; } };
const closed = (status: unknown) => /livrat|anulat/i.test(String(status || ''));
const snapshot = (plan: MachinePlan) => ({ status: plan.status || 'idle', progress: plan.status === 'finished' ? 100 : Math.max(0, Math.min(100, Number(plan.progress) || 0)) });
const calendarDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && Number.isFinite(Date.parse(value)) ? value.slice(0, 10) : '';
const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)])) : value;

export class HalaOperationsService {
  constructor(private admin: PocketBase, private now = () => new Date()) {}
  private async access(actor: Actor, edit: boolean) {
    const [user, roles, tags] = await Promise.all([
      this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,assigned_machines,nume_complet,name', requestKey: null }),
      this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions', requestKey: null }),
      this.admin.collection('global_tags').getFullList<HalaTag>({ expand: 'linked_operators', requestKey: null }),
    ]);
    const ownRoles = ids(user.roluri), adminName = (value: unknown) => ['admin', 'administrator'].includes(String(value).toLowerCase());
    const administrator = user.username === 'admin' || ownRoles.some(adminName) || roles.some(row => (ownRoles.includes(row.role_id) || ownRoles.includes(row.role_name)) && adminName(row.role_name));
    const levels = roles.filter(row => ownRoles.includes(row.role_id) || ownRoles.includes(row.role_name)).map(row => object(row.permissions));
    if (!administrator && (!levels.some(row => ['view', 'edit'].includes(String(row.mod_hala))) || edit && !levels.some(row => row.mod_hala === 'edit' || row.mod_operator === 'edit'))) throw new WorkflowIssueError('Ai nevoie de drept de editare în Mod hală sau Mod operator.', 403);
    return { user, tags };
  }
  async read(actor: Actor, input: Data) {
    if (!Array.isArray(input.orderIds) || !input.orderIds.length || input.orderIds.length > 50 || input.orderIds.some(id => !validId(id))) throw new WorkflowIssueError('Selecteaza maximum 50 de comenzi.');
    const { user, tags } = await this.access(actor, false), machines = halaUserMachines(tags, actor.id, user.assigned_machines);
    const orders = await actor.client.collection('comenzi').getFullList({ filter: [...new Set(input.orderIds)].map(id => this.admin.filter('id={:id}', { id })).join(' || '), fields: 'id,tags_persoane,tags_utilaje,planificare_resurse', requestKey: null });
    const targets = orders.filter(order => halaOrderDepartments(order as HalaOrder, machines, tags).length > 0).map(order => order.id);
    return targets.length ? new WorkflowsService(this.admin).readBatch(actor, targets) : [];
  }
  async change(actor: Actor, input: Data) {
    if (!validId(input.orderId) || !validId(input.machineId) || !validId(input.eventId) || !['start', 'pause', 'finish', 'problem', 'resolve'].includes(String(input.action)) || (input.nodeId !== undefined && !validId(input.nodeId)) || (input.key !== undefined && (typeof input.key !== 'string' || input.key.length > 200))) throw new WorkflowIssueError('Operație invalidă.');
    const expected = object(input.expected);
    if (typeof expected.status !== 'string' || typeof expected.progress !== 'number' || !Number.isFinite(expected.progress) || expected.progress < 0 || expected.progress > 100) throw new WorkflowIssueError('Reîncarcă starea operației înainte de modificare.', 409);
    const { user, tags } = await this.access(actor, true);
    const orderId = input.orderId, machineId = input.machineId;
    const order = await actor.client.collection('comenzi').getOne(orderId, { fields: 'id,titlu,client,ibee_id,numar,status,tags_persoane,tags_utilaje,planificare_resurse', requestKey: null });
    const owned = halaUserMachines(tags, actor.id, user.assigned_machines);
    if (!halaOrderIncluded(order as HalaOrder, tags, actor.id, user.assigned_machines) || !halaOrderDepartments(order as HalaOrder, owned, tags).some(machine => machine.id === machineId)) throw new WorkflowIssueError('Nu ești inclus în acest departament al comenzii.', 403);
    if (closed(order.status)) throw new WorkflowIssueError('Comanda este livrată sau anulată. Solicită redeschiderea ei.', 409);
    const machine = owned.find(machine => machine.id === machineId)!;
    const requestSignature = keyFor(JSON.stringify([orderId, machineId, input.nodeId || '', input.key || '', input.action, expected.status, expected.progress, String(input.description || '').trim(), input.confirmDependencies === true]));
    const eventId = keyFor(`event:${actor.id}:${input.eventId}`), previous = await optional(this.admin.collection(STORE).getOne(eventId, { requestKey: null }));
    if (previous) {
      const saved = object(previous.cursor);
      if (saved.requestSignature !== requestSignature) throw new WorkflowIssueError('Identificatorul acțiunii a fost deja folosit.', 409);
      return { ...object(saved.result), replayed: true };
    }
    const headId = keyFor(`head:${orderId}`), head = await optional(this.admin.collection(STORE).getOne(headId, { requestKey: null })), revision = Number(head?.revision || 0);
    const workflows = new WorkflowsService(this.admin), view = await workflows.read(actor, orderId);
    if (view.linkedOrderId !== orderId) throw new WorkflowIssueError('Deschide comanda principală a acestui workflow pentru a modifica operațiile.', 409);
    const candidates = view.nodes.filter(node => node.kind !== 'dummy' && node.machineId === machineId);
    const node = input.nodeId ? candidates.find(node => node.id === input.nodeId) : input.key ? candidates.find(node => node.binding?.type === 'order' && node.binding.orderId === orderId && node.binding.key === input.key) : candidates.length === 1 ? candidates[0] : undefined;
    if (input.nodeId && !node || !input.nodeId && !input.key && candidates.length > 1) throw new WorkflowIssueError('Selectează operația departamentului din lista actualizată.', 409);
    if (node?.missing && node.binding) throw new WorkflowIssueError('Programarea operației nu mai există. Reîncarcă lista.', 409);
    const names = tags.filter(tag => tag.tip === 'utilaj').map(tag => tag.nume);
    let collection = 'comenzi', recordId = orderId, key = typeof input.key === 'string' ? input.key : machine.nume;
    if (node?.binding?.type === 'task') { collection = 'calendar_entries'; recordId = node.binding.taskId; }
    else if (node?.binding?.type === 'order') { if (node.binding.orderId !== orderId) throw new WorkflowIssueError('Operația aparține altei comenzi.', 409); key = node.binding.key; }
    else if (node && Object.hasOwn(object(order.planificare_resurse), key)) key = `${machine.nume}__hala_${node.id}`;
    if (collection === 'comenzi' && (!key || !machinePlanKeys({ [key]: {} }, machine.nume, names).includes(key))) throw new WorkflowIssueError('Operația nu aparține departamentului selectat.', 403);
    const sourceFields = collection === 'calendar_entries' ? 'id,group_id,text,notes,day,slot,done' : 'id,status,tags_utilaje,planificare_resurse';
    const source = await actor.client.collection(collection).getOne(recordId, { fields: sourceFields, requestKey: null });
    if (collection === 'calendar_entries' && source.group_id !== `machine-task:${machineId}`) throw new WorkflowIssueError('Taskul a fost mutat pe alt departament.', 409);
    const old: MachinePlan = collection === 'calendar_entries' ? standaloneMetadata(source as unknown as StandaloneTaskRecord).plan : object(object(source.planificare_resurse)[key]);
    if (node?.binding?.type === 'order' && String(old.source_task_id || '') !== node.binding.sourceTaskId) throw new WorkflowIssueError('Operația a fost înlocuită. Reîncarcă lista.', 409);
    if (collection === 'comenzi' && input.key && !Object.keys(old).length && !node) throw new WorkflowIssueError('Operația a fost eliminată. Reîncarcă lista.', 409);
    const base: MachinePlan = Object.keys(old).length ? old : { status: node?.manualProgress?.status || 'idle', progress: node?.manualProgress?.progress || 0, ...(node?.instructions ? { operator_details: node.instructions } : {}) };
    const before = snapshot(base);
    if (before.status !== expected.status || before.progress !== expected.progress) throw new WorkflowIssueError('Un coleg a modificat operația. Lista a fost actualizată; verifică starea înainte de a reîncerca.', 409);
    if (input.action === 'start' && node?.dependency && !['none', 'ready'].includes(node.dependency.state) && input.confirmDependencies !== true) {
      const features = await readAppFeatureState(this.admin);
      if (appFeatureEnabled(normalizeAppFeatures(features?.cursor?.flags), 'operationDependencies')) throw Object.assign(new WorkflowIssueError('Există etape anterioare neterminate. Pornești totuși operația?', 409), { code: 'DEPENDENCIES_PENDING' });
    }
    if (before.status === 'finished' && input.action !== 'start' && input.action !== 'resolve') throw new WorkflowIssueError('Operația este terminată. Folosește Pornește pentru a o redeschide.', 409);
    const at = this.now().toISOString(), today = bucharestClock(this.now()).date, next: MachinePlan = { ...base };
    let autoScheduled = false;
    if (input.action === 'start') {
      next.status = 'running'; delete next.completed_at;
      if (before.status === 'finished') next.progress = 0;
      if (!calendarDate(next.start)) {
        // Append to the visible day queue without moving any existing operation.
        const [orders, tasks] = await Promise.all([
          this.admin.collection('comenzi').getFullList({ filter: this.admin.filter('in_productie=true && planificare_resurse ~ {:name}', { name: machine.nume }), fields: 'id,ibee_id,numar,data_start,termen_limita,planificare_resurse', requestKey: null }),
          this.admin.collection('calendar_entries').getFullList({ filter: this.admin.filter('group_id={:group} && (done=false || day={:today} || notes~{:today})', { group: `machine-task:${machineId}`, today }), fields: 'id,group_id,text,notes,day,slot,done', requestKey: null }),
        ]);
        const scheduled = machineTasksForDay([...(orders as MachineOrder[]), ...standaloneTasksAsOrders(tasks as unknown as StandaloneTaskRecord[], [{ id: machine.id, nume: machine.nume }])], { id: machine.id, nume: machine.nume }, today, names, today);
        const slot = scheduled.reduce((rank, task) => Math.max(rank, Number(task.plan.day_order?.[today] ?? task.plan.calendar_slot ?? 0) + 1), 0);
        next.start = today; next.end = today; next.calendar_slot = slot; next.day_order = { ...next.day_order, [today]: slot }; autoScheduled = true;
      }
    } else if (input.action === 'pause') next.status = 'paused';
    else if (input.action === 'finish') { next.status = 'finished'; next.progress = 100; next.completed_at = at; }
    else if (input.action === 'problem') {
      const description = String(input.description || '').trim();
      if (!description || description.length > 2000) throw new WorkflowIssueError('Descrie problema în maximum 2000 de caractere.');
      next.status = 'problem'; next.problem_active = true; next.problem_desc = description;
    } else { next.problem_active = false; next.problem_desc = ''; next.pending_problem_alert = null; if (next.status === 'problem') next.status = 'paused'; }
    const latest = await this.admin.collection(collection).getOne(recordId, { fields: sourceFields, requestKey: null });
    if (collection === 'comenzi' && closed(latest.status)) throw new WorkflowIssueError('Comanda a fost livrată sau anulată între timp.', 409);
    if (JSON.stringify(canonical(collection === 'calendar_entries' ? latest.notes : latest.planificare_resurse)) !== JSON.stringify(canonical(collection === 'calendar_entries' ? source.notes : source.planificare_resurse))) throw new WorkflowIssueError('Programarea a fost modificată de un coleg. Reîncarcă și reîncearcă.', 409);
    const result = { orderId, machineId, status: next.status, progress: Number(next.progress || 0), autoScheduled, day: today };
    const notices: { user_id: string; text: string; link: string; citit: boolean }[] = [];
    if (input.action === 'problem') {
      const settings = await this.admin.collection('app_settings').getList(1, 1, { fields: 'comenzi_defaults', requestKey: null });
      const recipients = ids(object(object(settings.items[0]?.comenzi_defaults).operator_alerts).recipient_user_ids);
      const users = recipients.length ? await this.admin.collection('users').getFullList({ filter: recipients.map(id => this.admin.filter('id={:id}', { id })).join(' || '), fields: 'id', requestKey: null }) : [];
      const link = '/operator?' + new URLSearchParams({ utilaj: machine.nume, machine_alert: 'problem', alert_group: eventId, machine_sender: actor.id, machine_id: machineId });
      for (const recipient of users) notices.push({ user_id: recipient.id, text: `${user.nume_complet || user.name || user.id} a raportat o problemă la ${machine.nume}, comanda ${order.ibee_id || ''} · ${order.titlu || ''}: ${next.problem_desc}`, link, citit: false });
    }
    const write = (batch: ReturnType<PocketBase['createBatch']>) => {
      batch.collection(STORE).create({ id: keyFor(`guard:${orderId}:${revision}`), kind: 'revision', issue_key: orderId, fingerprint: 'hala-operation:guard', revision });
      batch.collection(STORE).upsert({ id: headId, kind: 'revision', issue_key: orderId, fingerprint: 'hala-operation:head', revision: revision + 1 });
      batch.collection(STORE).create({ id: eventId, kind: 'cursor', issue_key: orderId, fingerprint: 'hala-operation:event', cursor: { actorId: actor.id, at, requestSignature, orderId, machineId, action: input.action, ...(input.nodeId ? { nodeId: input.nodeId } : {}), ...(input.key ? { key: input.key } : {}), source: { collection, id: recordId, key }, before, after: snapshot(next), result } });
      batch.collection(collection).update(recordId, collection === 'calendar_entries' ? standalonePlanPayload(latest as unknown as StandaloneTaskRecord, next) : {
        planificare_resurse: { ...object(latest.planificare_resurse), [key]: next },
        ...(input.action === 'start' ? { in_productie: true, tags_utilaje: ids(latest.tags_utilaje).some(tag => tag === machine.id || tag === machine.nume) ? ids(latest.tags_utilaje) : [...ids(latest.tags_utilaje), machine.nume] } : {}),
      });
      notices.forEach(notice => batch.collection('notificari').create(notice));
    };
    try {
      if (node && !node.binding) await workflows.bindHallOperation(actor, view, node.id, { type: 'order', orderId, key, sourceTaskId: String(next.source_task_id || '') }, write);
      else { const batch = this.admin.createBatch(); write(batch); await batch.send(); }
    } catch (error) {
      const saved = await optional(this.admin.collection(STORE).getOne(eventId, { requestKey: null }));
      if (saved) return { ...object(object(saved.cursor).result), replayed: true };
      if (Number((await optional(this.admin.collection(STORE).getOne(headId, { requestKey: null })))?.revision || 0) !== revision) throw new WorkflowIssueError('Un coleg a salvat între timp. Reîncarcă și reîncearcă.', 409);
      throw error;
    }
    const followups: Promise<unknown>[] = [this.admin.collection('comentarii').create({ comanda_id: orderId, user_id: actor.id, text: `[${machine.nume}] Mod hală: ${input.action}${autoScheduled ? ` · programat automat ${today}` : ''}${input.confirmDependencies ? ' · pornire confirmată înaintea etapelor anterioare' : ''}` }, { requestKey: null })];
    if (input.action === 'finish' && collection === 'comenzi') followups.push(this.admin.collection('operator_completari').create({ utilaj: machine.nume, comanda_id: orderId, machine_key: key, data_finalizare: at, titlu: order.titlu || '', client: order.client || '', ibee_id: order.ibee_id || '' }, { requestKey: null }));
    const warning = (await Promise.allSettled(followups)).some(item => item.status === 'rejected') ? 'Starea este salvată; o parte din istoricul secundar nu a putut fi actualizată.' : '';
    return { ...result, ...(warning ? { warning } : {}), ...(input.action === 'problem' && !notices.length ? { warning: 'Problema este salvată. Nu sunt configurați destinatari pentru alertele operatorilor.' } : {}) };
  }
}
