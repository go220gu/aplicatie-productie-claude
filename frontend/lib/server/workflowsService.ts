import { reconcileMachineTags, taggedMachineIds } from '../workflowMachineSync';
import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { createHash, randomBytes } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { loadProductionTarget, loadProductionTargets } from './productionTaskTargets';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';
import { validCalendarDay } from '../calendarProduction';
import { workflowCycle, workflowStatuses, workflowTargetValid, findWorkflowNode, workflowNodeOptions, workflowRequiresScheduling, workflowDummyColor, type WorkflowNode, type WorkflowNodeView, type WorkflowView, type WorkflowTemplate, type WorkflowMachine, type WorkflowRegion } from '../workflows';
import { dependencyKeyLabel, type DependencyStatus } from '../operationDependencies';
import { nextQuickProgress, type ProgressSnapshot } from '../calendarQuickProgress';
import { quickProgressAccess, quickAccessId, quickOptional } from './quickProgressAccess';
import { enforceAppFeature } from './appFeaturesService';
type Data = Record<string, unknown>;
type Actor = { id: string; client?: PocketBase };
const STORE = 'workflow_issue_commits', NODE = 'visual-workflow:node', HEADER = 'visual-workflow:header';
const object = (v: unknown): Data => v && typeof v === 'object' && !Array.isArray(v) ? v as Data : {};
const hash = (text: string) => createHash('sha256').update('visual-workflow:' + text).digest('hex');
const idFor = (text: string) => hash(text).slice(0, 15);
const randomId = () => randomBytes(8).toString('hex').slice(0, 15);
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
const day = (v: unknown) => typeof v === 'string' && validCalendarDay(v.slice(0, 10)) ? v.slice(0, 10) : '';
/** List results prove view access only for equivalent, request-independent rules. */
export function workflowListProvesView(schema: { listRule?: unknown; viewRule?: unknown } | null) {
  return !!schema && typeof schema.listRule === 'string' && schema.listRule === schema.viewRule && !/@request(?!\.auth\b)/.test(schema.listRule);
}
type WorkflowReadScope = {
  access: Awaited<ReturnType<WorkflowsService['rights']>>; roots: Map<string, WorkflowView>;
  aliases: Map<string, RecordModel | null>; records: Map<string, RecordModel[]>; sources: Map<string, Data | undefined>;
  resolved: Map<string, string>; linked: Map<string, Promise<Data | undefined>>;
  tasks: Map<string, RecordModel | undefined>; orders: Map<string, RecordModel | undefined>; listedOrdersProveView: boolean;
};
export class WorkflowsService {
  constructor(private admin: PocketBase) {}
  private async optional(id: string) { try { return await this.admin.collection(STORE).getOne(id, { requestKey: null }); } catch (e) { if ((e as {status?: number}).status === 404) return null; throw e; } }
  private async rights(actor: Actor) {
    if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
    const [user, permissions, tags] = await Promise.all([
      this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,assigned_machines', requestKey: null }),
      this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions', requestKey: null }),
      this.admin.collection('global_tags').getFullList({ expand: 'linked_operators', requestKey: null }),
    ]);
    const roles: string[] = Array.isArray(user.roluri) ? user.roluri : [], admin = user.username === 'admin' || roles.includes('admin');
    const levels = permissions.filter(row => roles.includes(row.role_id) || roles.includes(row.role_name)).map(row => object(row.permissions));
    const edit = admin || levels.some(p => p.calendar === 'edit' || p.fise_comanda === 'edit');
    const read = edit || levels.some(p => p.calendar === 'view' || p.fise_comanda === 'view');
    return { user, tags, read, edit };
  }
  private async resolve(actor: Actor, target: string, aliases?: Map<string, RecordModel | null>, pending?: Map<string, Promise<RecordModel | null>>) {
    if (!workflowTargetValid(target)) throw new WorkflowIssueError('Lucrare invalidă.');
    let root = target;
    if (target.startsWith('machine-task:')) {
      try { const record = await actor.client!.collection('calendar_entries').getOne(target.slice(13), { fields: 'id,notes', requestKey: null }); const meta = object(JSON.parse(String(record.notes || '{}'))); if (workflowTargetValid(meta.workflowRoot)) root = meta.workflowRoot; } catch (error) { if (Number((error as {status?: number}).status) !== 404) throw error; }
    }
    let alias = aliases?.get(root);
    if (!aliases?.has(root)) {
      let request = pending?.get(root);
      if (!request) { request = this.optional(idFor(`alias:${root}`)); pending?.set(root, request); }
      alias = await request; aliases?.set(root, alias);
    }
    if (alias && workflowTargetValid(object(alias.cursor).root)) root = String(object(alias.cursor).root);
    return root;
  }
  private async readRecords(actor: Actor, collection: string, ids: string[], cache?: Map<string, RecordModel | undefined>) {
    const missing = [...new Set(ids)].filter(id => !cache?.has(id));
    if (missing.length) {
      const read: RecordModel[] = [];
      for (let offset = 0; offset < missing.length; offset += 100) {
        const batches = [missing.slice(offset, offset + 50), missing.slice(offset + 50, offset + 100)].filter(batch => batch.length);
        const records = await Promise.all(batches.map(batch => actor.client!.collection(collection).getFullList({ filter: batch.map(id => actor.client!.filter('id={:id}', { id })).join(' || '), requestKey: null })));
        read.push(...records.flat());
      }
      if (!cache) return read;
      const indexed = new Map(read.map(row => [row.id, row]));
      for (const id of missing) cache.set(id, indexed.get(id));
    }
    return ids.flatMap(id => { const row = cache?.get(id); return row ? [row] : []; });
  }
  private async stored(root: string, preloaded?: RecordModel[]) {
    const [header, records] = preloaded ? [preloaded.find(row => row.id === idFor(`header:${root}`)) || null, preloaded] : await Promise.all([this.optional(idFor(`header:${root}`)), this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:root} && (fingerprint={:f} || fingerprint="visual-workflow:region")', { root, f: NODE }), requestKey: null })]);
    const nodeRecords = records.filter(row => row.fingerprint === NODE), regionRecords = records.filter(row => row.fingerprint === 'visual-workflow:region');
    return { header, records: nodeRecords, nodes: nodeRecords.map(row => object(row.cursor) as unknown as WorkflowNode), regionRecords, regions: regionRecords.map(row => object(row.cursor) as unknown as WorkflowRegion) };
  }
  private async imported(root: string, source: Data, machines: WorkflowMachine[], preloaded?: RecordModel[]): Promise<WorkflowNode[]> {
    const free = root.startsWith('machine-task:'), plans = object(source.planificare_resurse);
    const nodes: WorkflowNode[] = Object.entries(plans).filter(([, plan]) => !!plan && typeof plan === 'object').map(([key, raw], index) => {
      const plan = object(raw), machine = free ? machines.find(m => m.id === source._taskMachine) : machines.filter(m => key === m.name || key.startsWith(m.name + '_')).sort((a, b) => b.name.length - a.name.length)[0];
      return { id: idFor(`import:${root}:${key}`), machineId: machine?.id || String(source._taskMachine || ''), label: String(object(plan.source_task).title || machine?.name || dependencyKeyLabel(key)).slice(0, 120), instructions: '', x: 40 + index * 260, y: 40, incoming: [], binding: free ? { type: 'task', taskId: root.slice(13) } : { type: 'order', orderId: root, key, sourceTaskId: String(plan.source_task_id || '') } };
    });
    if (!free && nodes.length) {
      const rules = preloaded ? preloaded.filter(row => row.fingerprint === 'operation-dependency:state') : await this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:id} && fingerprint="operation-dependency:state"', { id: root }), requestKey: null });
      for (const node of nodes) {
        const key = node.binding?.type === 'order' ? node.binding.key : '', rule = rules.find(row => object(object(row.cursor).target).key === key);
        if (!rule) continue;
        node.incoming = (Array.isArray(object(rule.cursor).prerequisites) ? object(rule.cursor).prerequisites as Data[] : []).map(parent => nodes.find(candidate => candidate.binding?.type === 'order' && candidate.binding.key === parent.key && candidate.binding.sourceTaskId === String(parent.sourceTaskId || ''))?.id || idFor(`missing:${String(parent.key)}`));
        if (node.incoming.length && node.binding?.type === 'order' && node.binding.sourceTaskId !== String(object(object(rule.cursor).target).sourceTaskId || '')) node.incoming.push(idFor(`replaced:${key}`));
      }
    }
    return nodes;
  }
  async readBatch(actor: Actor, targets: string[]) {
    if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
    if (targets.some(target => !workflowTargetValid(target))) throw new WorkflowIssueError('Lucrare invalidă.');
    const plain = [...new Set(targets.filter(target => !target.startsWith('machine-task:')))];
    const [access, aliasRows, orderSchema] = await Promise.all([this.rights(actor), plain.length ? this.admin.collection(STORE).getFullList({ filter: plain.map(root => this.admin.filter('id={:id}', { id: idFor(`alias:${root}`) })).join(' || '), requestKey: null }) : [], this.admin.collections.getOne('comenzi', { fields: 'listRule,viewRule' }).catch(() => null)]);
    const aliases = new Map(plain.map(root => [root, aliasRows.find(row => row.id === idFor(`alias:${root}`)) || null]));
    const roots = [...new Set(plain.map(root => { const alias = aliases.get(root); return alias && workflowTargetValid(object(alias.cursor).root) ? String(object(alias.cursor).root) : root; }).filter(root => !root.startsWith('machine-task:')))];
    const [records, sources] = await Promise.all([
      roots.length ? this.admin.collection(STORE).getFullList({ filter: `(${roots.map(root => this.admin.filter('issue_key={:root}', { root })).join(' || ')}) && (fingerprint="${HEADER}" || fingerprint="${NODE}" || fingerprint="visual-workflow:region" || fingerprint="operation-dependency:state")`, requestKey: null }) : [],
      roots.length ? loadProductionTargets(actor.client, roots).catch(error => { if (Number((error as { status?: number }).status) === 403) return []; throw error; }) : [],
    ]);
    // Request-local only: authenticated collection reads retain PocketBase rules.
    const indexedSources = new Map(sources.map(row => [String(row.id), row]));
    const byRoot = new Map<string, RecordModel[]>(roots.map(root => [root, []]));
    for (const row of records) byRoot.get(row.issue_key)?.push(row);
    const shared: WorkflowReadScope = { access, aliases, records: byRoot, sources: new Map(roots.map(root => [root, indexedSources.get(root)])), roots: new Map(), resolved: new Map(), linked: new Map(), tasks: new Map(), orders: new Map(sources.map(row => [String(row.id), row as RecordModel])), listedOrdersProveView: workflowListProvesView(orderSchema) };
    const taskIds = new Set<string>(), orderIds = new Set<string>();
    for (const row of records) {
      const value = object(row.cursor), binding = object(value.binding);
      if (row.fingerprint === NODE && binding.type === 'task' && validId(binding.taskId)) taskIds.add(binding.taskId);
      if (row.fingerprint === NODE && binding.type === 'order' && validId(binding.orderId)) orderIds.add(binding.orderId);
      if (row.fingerprint === HEADER && validId(value.linkedOrderId)) orderIds.add(value.linkedOrderId);
    }
    // A collection-level 403 must not hide unrelated workflows that need no records from it.
    await Promise.all([this.readRecords(actor, 'calendar_entries', [...taskIds], shared.tasks), this.readRecords(actor, 'comenzi', [...orderIds], shared.orders)].map(request => request.catch(error => { if (Number((error as { status?: number }).status) !== 403) throw error; })));
    const result: WorkflowView[] = [], pendingViews = new Map<string, Promise<WorkflowView>>(), pendingAliases = new Map<string, Promise<RecordModel | null>>();
    for (let i = 0; i < targets.length; i += 8) {
      const batch = await Promise.all(targets.slice(i, i + 8).map(async target => { try {
        const root = shared.resolved.get(target) || await this.resolve(actor, target, shared.aliases, pendingAliases); shared.resolved.set(target, root);
        let pending = pendingViews.get(root); if (!pending) { pending = this.read(actor, target, shared); pendingViews.set(root, pending); }
        return { ...await pending, target };
      } catch (error) { if ([403, 404].includes(Number((error as {status?: number}).status))) return null; throw error; } }));
      result.push(...batch.filter((view): view is WorkflowView => !!view));
    }
    return result;
  }
  async read(actor: Actor, target: string, shared?: WorkflowReadScope): Promise<WorkflowView> {
    const access = shared?.access || await this.rights(actor), root = shared?.resolved.get(target) || await this.resolve(actor, target, shared?.aliases);
    const cached = shared?.roots.get(root); if (cached) return { ...cached, target };
    const sourceRequest = shared?.sources?.has(root) ? Promise.resolve(shared.sources.get(root)) : loadProductionTarget(actor.client!, root).catch(error => { if (Number((error as {status?: number}).status) !== 404) throw error; return undefined; });
    const [saved, source] = await Promise.all([this.stored(root, shared?.records?.get(root)), sourceRequest]);
    const meta = object(saved.header?.cursor);
    const machines: WorkflowMachine[] = access.tags.filter(tag => tag.tip === 'utilaj' && tag.activ !== false).map(tag => ({ id: tag.id, name: String(tag.nume || ''), color: String(tag.culoare || '#6366f1') }));
    const linkedOrderId = validId(meta.linkedOrderId) ? meta.linkedOrderId : !root.startsWith('machine-task:') ? root : undefined;
    let linked: Data | undefined;
    if (linkedOrderId) {
      const listed = shared?.orders.get(linkedOrderId);
      if (shared?.listedOrdersProveView && listed) linked = listed;
      else {
        let request = shared?.linked.get(linkedOrderId);
        if (!request) { request = actor.client!.collection('comenzi').getOne(linkedOrderId, { requestKey: null }).catch(error => { if (Number((error as {status?: number}).status) !== 404) throw error; return undefined; }); shared?.linked.set(linkedOrderId, request); }
        linked = await request;
      }
    }
    let nodes = saved.header ? [...saved.nodes] : source ? await this.imported(root, source, machines, shared?.records?.get(root)) : [];
    // Operations added from the existing calendar also join the saved graph without rewriting their plans.
    if (saved.header && linked && Object.keys(object(linked.planificare_resurse)).some(key => !nodes.some(node => node.binding?.type === 'order' && node.binding.orderId === linkedOrderId && node.binding.key === key))) {
      const extra = await this.imported(String(linkedOrderId), linked, machines, shared?.records?.get(String(linkedOrderId)));
      const aliases = new Map<string, string>(), additions: WorkflowNode[] = [];
      for (const candidate of extra) {
        if (nodes.some(node => candidate.binding?.type === 'order' && node.binding?.type === 'order' && candidate.binding.orderId === node.binding.orderId && candidate.binding.key === node.binding.key)) continue;
        const available = nodes.filter(node => node.kind !== 'dummy' && node.machineId === candidate.machineId && !node.binding);
        if (available.length === 1) {
          const original = available[0], index = nodes.findIndex(node => node.id === original.id);
          nodes[index] = { ...original, binding: candidate.binding }; aliases.set(candidate.id, original.id);
        } else additions.push({ ...candidate, y: candidate.y + 400 });
      }
      nodes.push(...additions.map(node => ({ ...node, incoming: node.incoming.map(id => aliases.get(id) || id) })));
    }
    if (linked) { const selected = taggedMachineIds(linked.tags_utilaje, machines), previous = Array.isArray(meta.machineTagIds) ? meta.machineTagIds as string[] : []; nodes = reconcileMachineTags(nodes, selected, previous, machines, id => idFor(`tag:${root}:${id}`)).nodes; }
    if (nodes.length > 40) throw new WorkflowIssueError('Workflow-ul poate avea maximum 40 de operații.');
    const taskIds = [...new Set(nodes.flatMap(node => node.binding?.type === 'task' ? [node.binding.taskId] : []))];
    const preserveTaskOrder = taskIds.length > 1 && !linked?.titlu && !source?.titlu && !meta.title;
    const tasks = taskIds.length ? preserveTaskOrder || !shared ? await actor.client!.collection('calendar_entries').getFullList({ filter: taskIds.map(id => actor.client!.filter('id={:id}', { id })).join(' || '), requestKey: null }) : await this.readRecords(actor, 'calendar_entries', taskIds, shared.tasks) : [];
    const orderIds = [...new Set(nodes.flatMap(node => node.binding?.type === 'order' ? [node.binding.orderId] : []))];
    const knownOrders = orderIds.flatMap(id => { const order = shared?.sources?.get(id); return order ? [order] : []; });
    const remainingIds = orderIds.filter(id => !knownOrders.some(order => order.id === id));
    const orders = [...knownOrders, ...(remainingIds.length ? await this.readRecords(actor, 'comenzi', remainingIds, shared?.orders) : [])];
    if (!source && !linked && !tasks.length) throw new WorkflowIssueError('Lucrarea nu mai este accesibilă.', 404);
    const proof = source || linked || { tags_utilaje: nodes.map(node => node.machineId), planificare_resurse: {} };
    const assigned = operatorOwnsProductionOrder({ ...proof, tags_utilaje: [...(Array.isArray(proof.tags_utilaje) ? proof.tags_utilaje : []), ...nodes.map(node => node.machineId), ...tasks.map(task => String(task.group_id || '').slice(13))] }, actor.id, access.user.assigned_machines, access.tags);
    if (!access.read && !assigned) throw new WorkflowIssueError('Nu ai acces la acest workflow.', 403);
    const runtime: WorkflowNodeView[] = nodes.map(node => {
      if (node.kind === 'dummy') return { ...node, machineId: '', machineName: node.label, color: workflowDummyColor(node.dummyState), scheduled: false, start: '', end: '', status: 'dummy', progress: 0, problem: false, missing: false, dependency: { state: 'none', waiting: [], missing: [] } };
      let machine = machines.find(item => item.id === node.machineId); let plan: Data = !node.binding && node.manualProgress ? { status: node.manualProgress.status, progress: node.manualProgress.progress } : {}, missing = !machine;
      if (node.binding?.type === 'task') { const task = tasks.find(row => node.binding?.type === 'task' && row.id === node.binding.taskId); try { const actual = machines.find(item => task?.group_id === `machine-task:${item.id}`); if (!task || !actual) missing = true; else { machine = actual; missing = false; plan = object(object(JSON.parse(String(task.notes))).plan); } } catch { missing = true; } }
      if (node.binding?.type === 'order') { const binding = node.binding, order = orders.find(item => item.id === binding.orderId), candidate = object(object(order?.planificare_resurse)[binding.key]); if (!Object.keys(candidate).length || String(candidate.source_task_id || '') !== binding.sourceTaskId) missing = true; else plan = candidate; }
      const start = day(plan.start), end = day(plan.end) || start; if (start && end && end < start) missing = true;
      return { ...node, machineId: machine?.id || node.machineId, machineName: machine?.name || 'Departament indisponibil', color: machine?.color || '#94a3b8', scheduled: !!node.binding && !missing && !!start && !!end, start, end, status: missing ? 'missing' : String(plan.status || 'idle'), progress: plan.status === 'finished' ? 100 : Math.max(0, Math.min(100, Number(plan.progress) || 0)), problem: plan.problem_active === true || plan.status === 'problem', missing, dependency: { state: 'none', waiting: [], missing: [] } };
    });
    const signature = hash(JSON.stringify(runtime.map(node => [node.id, node.machineId, node.binding || null, node.missing, !saved.header ? node.incoming : null]))), closed = ['livrat', 'anulata'].includes(String(linked?.status || source?.status));
    const view: WorkflowView = { target, root, signature, revision: Number(saved.header?.revision || 0), saved: !!saved.header, closed, canEdit: access.edit && !closed, title: String(linked?.titlu || source?.titlu || meta.title || tasks[0]?.text || 'Lucrare'), linkedOrderId, client: String(linked?.client || ''), number: String(linked?.ibee_id || linked?.numar || ''), machines, nodes: workflowStatuses(runtime), regions: saved.regions };
    shared?.roots.set(root, view); return view;
  }
  private clean(value: unknown, machines: WorkflowMachine[]): WorkflowNode[] {
    if (!Array.isArray(value) || value.length > 40) throw new WorkflowIssueError('Adaugă maximum 40 de operații.');
    const nodes = value.map(raw => {
      const node = object(raw);
      const dummy = node.kind === 'dummy';
      if (node.groupId !== undefined && !validId(node.groupId) || node.locked !== undefined && typeof node.locked !== 'boolean') throw new WorkflowIssueError('Grup sau blocare invalida.');
      if (node.dummyState !== undefined && !['grey', 'yellow', 'green'].includes(String(node.dummyState))) throw new WorkflowIssueError('Stare DUMMY invalida.');
      if (node.kind !== undefined && node.kind !== 'machine' && !dummy || node.showOnCalendar !== undefined && typeof node.showOnCalendar !== 'boolean' || node.requiresScheduling !== undefined && typeof node.requiresScheduling !== 'boolean' || dummy && node.machineId !== '') throw new WorkflowIssueError('Tipul cartonașului sau vizibilitatea sa sunt invalide.');
      if (!validId(node.id) || !dummy && (!validId(node.machineId) || !machines.some(machine => machine.id === node.machineId)) || typeof node.label !== 'string' || !node.label.trim() || node.label.length > 120 || typeof node.instructions !== 'string' || node.instructions.length > 1000 || !Number.isFinite(node.x) || !Number.isFinite(node.y) || Number(node.x) < 0 || Number(node.y) < 0 || Number(node.x) > 6000 || Number(node.y) > 6000 || !Array.isArray(node.incoming) || node.incoming.length > 16 || node.incoming.some(id => !validId(id)) || new Set(node.incoming).size !== node.incoming.length) throw new WorkflowIssueError('Operațiile trebuie să aibă un departament definit, titlu, poziție și legături valide.');
      return { id: node.id, machineId: dummy ? '' : String(node.machineId), label: node.label.trim(), instructions: node.instructions, x: Number(node.x), y: Number(node.y), incoming: node.incoming as string[], ...workflowNodeOptions({ kind: dummy ? 'dummy' : undefined, showOnCalendar: node.showOnCalendar as boolean | undefined, requiresScheduling: node.requiresScheduling as boolean | undefined, dummyState: node.dummyState as WorkflowNode['dummyState'], groupId: node.groupId as string | undefined, locked: node.locked === true }) };
    });
    if (new Set(nodes.map(node => node.id)).size !== nodes.length || nodes.some(node => node.incoming.some(id => id === node.id || !nodes.some(parent => parent.id === id))) || workflowCycle(nodes)) throw new WorkflowIssueError('Workflow-ul conține operații duplicate, legături lipsă sau un circuit.');
    return nodes;
  }
  private cleanRegions(value: unknown): WorkflowRegion[] {
    if (!Array.isArray(value) || value.length > 20) throw new WorkflowIssueError('Adaugă maximum 20 de zone.');
    const regions = value.map(raw => {
      const region = object(raw);
      if (region.imageId !== undefined && !validId(region.imageId) || !validId(region.id) || typeof region.title !== 'string' || !region.title.trim() || region.title.length > 120 || typeof region.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(region.color) || ['x', 'y', 'width', 'height'].some(key => !Number.isFinite(region[key])) || Number(region.x) < 0 || Number(region.y) < 0 || Number(region.width) < 120 || Number(region.height) < 80 || Number(region.x) + Number(region.width) > 6000 || Number(region.y) + Number(region.height) > 6000 || region.groupId !== undefined && !validId(region.groupId) || region.locked !== undefined && typeof region.locked !== 'boolean') throw new WorkflowIssueError('Zona trebuie să aibă titlu, culoare și dimensiuni valide.');
      return { ...(region.imageId ? { imageId: String(region.imageId) } : {}), id: region.id, title: region.title.trim(), color: region.color, x: Number(region.x), y: Number(region.y), width: Number(region.width), height: Number(region.height), ...(region.groupId ? { groupId: String(region.groupId) } : {}), ...(region.locked ? { locked: true } : {}) };
    });
    if (regions.filter(region => region.imageId).length > 8) throw new WorkflowIssueError('Adauga maximum 8 imagini intr-un workflow.');
    if (new Set(regions.map(region => region.id)).size !== regions.length) throw new WorkflowIssueError('Zone duplicate.');
    return regions;
  }
  async uploadImage(actor: Actor, target: string, file: Blob) {
    const view = await this.read(actor, target); if (!view.canEdit) throw new WorkflowIssueError('Nu ai drept de editare a workflow-ului.', 403);
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1048576 || file.size < 20) throw new WorkflowIssueError('Încarcă o imagine PNG sau JPEG de maximum 1 MB.');
    const bytes = Buffer.from(await file.arrayBuffer());
    const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (!(file.type === 'image/png' ? png : jpeg)) throw new WorkflowIssueError('Fișierul nu este o imagine validă.');
    try {
      const image = await this.admin.collection('workflow_images').create({ root: view.root, actor: actor.id, image: file });
      return { id: image.id, data: `data:${file.type};base64,${bytes.toString('base64')}` };
    } catch (error) { if (Number((error as {status?: number}).status) === 404) throw new WorkflowIssueError('Importă mai întâi colecția workflow_images din fișierul pocketbase/workflow-images/collection.json, cu Merge, fără ștergeri.', 503); throw error; }
  }
  private async imageAsset(actor: Actor, imageId: string, view?: WorkflowView, templateId?: string) {
    if (!validId(imageId)) throw new WorkflowIssueError('Imagine invalidă.');
    const asset = await this.admin.collection('workflow_images').getOne(imageId, { requestKey: null });
    if (view && (view.regions?.some(region => region.imageId === imageId) || view.canEdit && asset.root === view.root)) return asset;
    try { await this.read(actor, String(asset.root)); return asset; } catch { /* A shared template can grant use without access to the source order. */ }
    const templates = await this.templates(actor);
    if (templates.some(template => (!templateId || template.id === templateId) && template.regions?.some(region => region.imageId === imageId))) return asset;
    throw new WorkflowIssueError('Nu ai acces la această imagine.', 403);
  }
  private async validateRegionImages(actor: Actor, regions: WorkflowRegion[], view?: WorkflowView) {
    const ids = [...new Set(regions.map(region => region.imageId).filter((id): id is string => !!id))];
    await Promise.all(ids.map(id => this.imageAsset(actor, id, view)));
  }
  async readImage(actor: Actor, body: Data) {
    const view = await this.read(actor, String(body.target)), asset = await this.imageAsset(actor, String(body.imageId), view, body.templateId ? String(body.templateId) : undefined);
    const token = await this.admin.files.getToken(), url = this.admin.files.getURL(asset, String(asset.image), { token });
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new WorkflowIssueError('Imaginea nu a putut fi încărcată.', 503);
    const bytes = Buffer.from(await response.arrayBuffer()); if (bytes.length > 1048576) throw new WorkflowIssueError('Imaginea depășește limita permisă.');
    const mime = bytes[0] === 137 ? 'image/png' : 'image/jpeg';
    return { id: asset.id, data: `data:${mime};base64,${bytes.toString('base64')}` };
  }
  private async commit(root: string, revision: number, nodes: WorkflowNode[], meta: Data, actor: Actor, extra?: (batch: ReturnType<PocketBase['createBatch']>) => void, regions?: WorkflowRegion[], syncTags = false) {
    const current = await this.stored(root); if (Number(current.header?.revision || 0) !== revision) throw new WorkflowIssueError('Workflow-ul a fost modificat. Reîncarcă înainte de salvare.', 409);
    // Progress is server-owned; ordinary layout saves and DUMMY changes must preserve it.
    nodes = nodes.map(node => { const manualProgress = node.manualProgress || current.nodes.find(old => old.id === node.id)?.manualProgress; return manualProgress ? { ...node, manualProgress } : node; });
    if (Buffer.byteLength(JSON.stringify(meta)) > 2048) throw new WorkflowIssueError('Titlul lucrării este prea lung pentru configurarea workflow-ului.');
    let tagUpdate: { orderId: string; tags: string[] } | null = null;
    if (syncTags) {
      const orderId = validId(meta.linkedOrderId) ? meta.linkedOrderId : !root.startsWith('machine-task:') ? root : '';
      if (orderId) {
        const order = await actor.client!.collection('comenzi').getOne(orderId, { requestKey: null }), access = await this.rights(actor), machines = access.tags.filter(tag => tag.tip === 'utilaj').map(tag => ({ id: tag.id, name: String(tag.nume), color: '' }));
        const ids = [...new Set(nodes.filter(node => node.kind !== 'dummy').map(node => node.machineId))], unknown = (Array.isArray(order.tags_utilaje) ? order.tags_utilaje as string[] : []).filter(tag => !taggedMachineIds([tag], machines).length);
        const tags = [...new Set([...unknown, ...ids.flatMap(id => { const machine = machines.find(machine => machine.id === id); return machine ? [machine.name] : []; })])];
        meta = { ...meta, machineTagIds: ids }; if (JSON.stringify(tags) !== JSON.stringify(order.tags_utilaje || [])) tagUpdate = { orderId, tags };
      }
    }
    const batch = this.admin.createBatch();
    const record = (fingerprint: string, cursor: unknown) => ({ kind: 'cursor', issue_key: root, fingerprint, cursor });
    for (const node of nodes) { if (Buffer.byteLength(JSON.stringify(node)) > 2048) throw new WorkflowIssueError('Instrucțiunile acestei operații sunt prea lungi pentru salvare.'); const id = idFor(`node:${root}:${node.id}`), data = record(NODE, node); const existing = current.records.find(row => row.id === id); if (existing) { if (JSON.stringify(existing.cursor) !== JSON.stringify(node)) batch.collection(STORE).update(id, data); } else batch.collection(STORE).create({ id, ...data }); }
    current.records.filter(row => !nodes.some(node => idFor(`node:${root}:${node.id}`) === row.id)).forEach(row => batch.collection(STORE).delete(row.id));
    const nextRegions = regions || current.regions;
    for (const region of nextRegions) { const id = idFor(`region:${root}:${region.id}`), data = record('visual-workflow:region', region); const existing = current.regionRecords.find(row => row.id === id); if (existing) { if (JSON.stringify(existing.cursor) !== JSON.stringify(region)) batch.collection(STORE).update(id, data); } else batch.collection(STORE).create({ id, ...data }); }
    current.regionRecords.filter(row => !nextRegions.some(region => idFor(`region:${root}:${region.id}`) === row.id)).forEach(row => batch.collection(STORE).delete(row.id));
    batch.collection(STORE).create({ id: idFor(`guard:${root}:${revision}`), kind: 'revision', issue_key: root, fingerprint: 'visual-workflow:guard', revision });
    const header = { ...record(HEADER, meta), revision: revision + 1 };
    if (current.header) batch.collection(STORE).update(current.header.id, header); else batch.collection(STORE).create({ id: idFor(`header:${root}`), ...header });
    batch.collection(STORE).create({ id: randomId(), ...record('visual-workflow:event', { actorId: actor.id, at: new Date().toISOString(), revision: revision + 1, nodes: nodes.map(node => node.id) }) });
    if (tagUpdate) batch.collection('comenzi').update(tagUpdate.orderId, { tags_utilaje: tagUpdate.tags });
    extra?.(batch);
    try { await batch.send(); } catch (error) { if (Number((await this.optional(idFor(`header:${root}`)))?.revision || 0) !== revision) throw new WorkflowIssueError('Un coleg a salvat între timp. Reîncarcă; draftul tău este păstrat.', 409); throw error; }
  }
  /** Internal operator entry point. The hall service verifies membership and the
   * exact operation first; no public layout-edit permission is granted here. */
  async bindHallOperation(actor: Actor, view: WorkflowView, nodeId: string, binding: NonNullable<WorkflowNode['binding']>, write: (batch: ReturnType<PocketBase['createBatch']>) => void) {
    const node = view.nodes.find(item => item.id === nodeId);
    if (!node || node.kind === 'dummy' || node.binding || binding.type !== 'order' || binding.orderId !== view.linkedOrderId) throw new WorkflowIssueError('Operația a fost programată între timp. Reîncarcă lista.', 409);
    const nodes = view.nodes.map(item => ({ id: item.id, machineId: item.machineId, label: item.label, instructions: item.instructions, x: item.x, y: item.y, incoming: item.incoming, ...workflowNodeOptions(item), ...(item.id === nodeId ? { binding } : item.binding ? { binding: item.binding } : {}) }));
    const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
    await this.commit(view.root, view.revision, nodes, { ...meta, title: view.title, linkedOrderId: view.linkedOrderId }, actor, write);
  }
  async save(actor: Actor, body: Data) {
    const view = await this.read(actor, String(body.target));
    if (!view.canEdit) throw new WorkflowIssueError('Ai nevoie de drept de editare în calendar sau fișa comenzii.', 403);
    if (body.revision !== view.revision || body.signature !== view.signature) throw new WorkflowIssueError('Workflow-ul sau operațiile s-au schimbat. Reîncarcă înainte de salvare.', 409);
    const draft = this.clean(body.nodes, view.machines);
    const nodes = draft.map(node => { const previous = view.nodes.find(item => item.id === node.id); if (previous?.locked && node.locked && (previous.x !== node.x || previous.y !== node.y)) throw new WorkflowIssueError('Deblocheaza cartonasul inainte de a-l muta.'); if (node.kind === 'dummy' && (node.dummyState || 'grey') !== (previous?.dummyState || 'grey')) throw new WorkflowIssueError('Culoarea DUMMY se schimba numai prin actiunea autorizata Ctrl+click.', 403); if (previous && (previous.kind === 'dummy') !== (node.kind === 'dummy')) throw new WorkflowIssueError('Tipul unui cartonas existent nu poate fi schimbat. Creeaza alt cartonas.'); if (previous?.binding && previous.machineId !== node.machineId) throw new WorkflowIssueError('Departamentul unei operații deja programate se schimbă din calendar.'); return { ...node, ...(previous?.binding ? { binding: previous.binding } : {}) }; });
    if (view.nodes.some(node => node.binding && !node.missing && !nodes.some(item => item.id === node.id))) throw new WorkflowIssueError('Scoate întâi operația din calendar înainte să o ștergi din workflow. Progresul existent este păstrat.');
    const regions = body.regions === undefined ? view.regions || [] : this.cleanRegions(body.regions);
    if (regions.some(region => nodes.some(node => node.id === region.id))) throw new WorkflowIssueError('Identificatori duplicati intre cartonase si zone.');
    await this.validateRegionImages(actor, regions, view);
    for (const region of regions) { const old = view.regions?.find(item => item.id === region.id); if (old?.locked && region.locked && (old.x !== region.x || old.y !== region.y || old.width !== region.width || old.height !== region.height)) throw new WorkflowIssueError('Deblocheaza zona inainte de a o muta sau redimensiona.'); }
    const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
    await this.commit(view.root, view.revision, nodes, { ...meta, title: view.title, ...(view.linkedOrderId ? { linkedOrderId: view.linkedOrderId } : {}) }, actor, undefined, regions, true);
    return this.read(actor, view.root);
  }
  async syncMachines(actor: Actor, body: Data) {
    const view = await this.read(actor, String(body.target));
    const access = await this.rights(actor); if (!access.edit) throw new WorkflowIssueError('Nu ai drept de modificare a departamentelor.', 403);
    const orderId = view.linkedOrderId; if (!orderId) return { tags: [], warning: '' };
    const order = await actor.client!.collection('comenzi').getOne(orderId, { requestKey: null }), meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
    const selected = taggedMachineIds(order.tags_utilaje, view.machines), previous = Array.isArray(meta.machineTagIds) ? meta.machineTagIds as string[] : taggedMachineIds(body.previousTags, view.machines);
    const result = reconcileMachineTags(view.nodes, selected, previous, view.machines, id => idFor(`tag:${view.root}:${id}`));
    if (result.nodes.length > 40) throw new WorkflowIssueError('Workflow-ul poate avea maximum 40 de operatii.');
    const nodes = this.clean(result.nodes, view.machines).map(node => { const previous = result.nodes.find(item => item.id === node.id)!; return { ...node, ...(previous.binding ? { binding: previous.binding } : {}) }; });
    await this.commit(view.root, view.revision, nodes, { ...meta, title: view.title, linkedOrderId: orderId }, actor, undefined, view.regions || [], true);
    const saved = await actor.client!.collection('comenzi').getOne(orderId, { requestKey: null });
    return { tags: saved.tags_utilaje || [], warning: result.protectedIds.length ? 'Au fost pastrate departamentele cu programari, progres sau pozitii blocate: ' + result.protectedIds.map(id => view.machines.find(machine => machine.id === id)?.name || id).join(', ') : '' };
  }
  async plan(actor: Actor, body: Data) {
    const view = await this.read(actor, String(body.target)), node = view.nodes.find(item => item.id === body.nodeId);
    if (!view.canEdit && !(body.calendarPlacement === true && (await this.rights(actor)).edit)) throw new WorkflowIssueError('Nu ai drept de planificare.', 403);
    if (node?.kind === 'dummy') throw new WorkflowIssueError('Cartonașele DUMMY sunt vizuale și nu se programează.');
    if (node && !workflowRequiresScheduling(node)) throw new WorkflowIssueError('Bifeaza Necesita programare inainte de planificarea pe departament.');
    if (!view.saved || body.revision !== view.revision || !node || node.binding) throw new WorkflowIssueError('Salvează workflow-ul și alege o operație încă neprogramată.', 409);
    if (!validCalendarDay(body.start) || !validCalendarDay(body.end) || String(body.end) < String(body.start)) throw new WorkflowIssueError('Interval calendaristic invalid.');
    const slot = body.slot === undefined ? 0 : body.slot;
    if (typeof slot !== 'number' || !Number.isSafeInteger(slot) || slot < 0) throw new WorkflowIssueError('Poziția operației este invalidă.');
    let source: Data; try { source = await loadProductionTarget(actor.client!, view.root); } catch { const first = view.nodes.find(item => item.binding?.type === 'task' && !item.missing); if (view.linkedOrderId) source = await actor.client!.collection('comenzi').getOne(view.linkedOrderId); else { if (!first || first.binding?.type !== 'task') throw new WorkflowIssueError('Datele lucrării nu sunt disponibile.'); source = await loadProductionTarget(actor.client!, `machine-task:${first.binding.taskId}`); } }
    const taskId = idFor(`task:${view.root}:${node.id}`), plan = { start: String(body.start), end: String(body.end), calendar_slot: slot, status: node.manualProgress?.status || 'idle', progress: node.manualProgress?.progress || 0, ...(node.manualProgress?.completedAt ? { completed_at: node.manualProgress.completedAt } : {}) };
    const metadata = { version: 1, details: String(source.descriere || ''), serverPath: String(source.manual_path || ''), printServerPath: String(source.path_nas_print || ''), plan, workflowRoot: view.root, workflowNodeId: node.id, ...(view.linkedOrderId ? { workflowOrderId: view.linkedOrderId, orderClient: view.client, orderNumber: view.number } : {}) };
    const nodes = view.nodes.map(item => ({ id: item.id, machineId: item.machineId, label: item.label, instructions: item.instructions, x: item.x, y: item.y, incoming: item.incoming, ...workflowNodeOptions(item), ...(item.id === node.id ? { binding: { type: 'task' as const, taskId } } : item.binding ? { binding: item.binding } : {}) }));
    const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
    await this.commit(view.root, view.revision, nodes, meta, actor, batch => { batch.collection('calendar_entries').create({ id: taskId, group_id: `machine-task:${node.machineId}`, text: view.title, notes: JSON.stringify(metadata), day: body.start, slot, done: plan.status === 'finished', created_by: actor.id }); }, undefined, true);
    return this.read(actor, view.root);
  }
  async check(actor: Actor, target: string, key: string): Promise<DependencyStatus> {
    const view = await this.read(actor, target), node = findWorkflowNode(view, target, key);
    if (view.closed) throw new WorkflowIssueError('Comanda este livrată sau anulată. Reîncarcă programul.', 409);
    if (!node || node.missing) throw new WorkflowIssueError('Operația nu mai este disponibilă sau a fost înlocuită. Verifică workflow-ul.', 409);
    return node.dependency;
  }
  async setProgress(actor: Actor, body: Data) {
    if (!(await quickProgressAccess(this.admin, actor.id)).allowed) throw new WorkflowIssueError('Nu ai drept pentru ajustarea progresului.', 403);
    if (!validId(body.requestId) || !Array.isArray(body.changes) || !body.changes.length || body.changes.length > 40) throw new WorkflowIssueError('Selectează între 1 și 40 de ajustări valide.');
    const view = await this.read(actor, String(body.target));
    if (view.closed) throw new WorkflowIssueError('Comanda este livrată sau anulată.', 409);
    const eventId = quickAccessId(`bulk:${actor.id}:${body.requestId}`);
    if (await quickOptional(this.admin, eventId)) return { view, replayed: true };
    if (body.revision !== view.revision || body.signature !== view.signature) throw new WorkflowIssueError('Workflow-ul s-a schimbat. Reîncarcă înainte de salvare.', 409);
    const changes = body.changes.map(raw => object(raw)), seen = new Set<string>();
    if (changes.some(change => { const node = view.nodes.find(item => item.id === change.nodeId); return node && (node.kind === 'dummy' || !node.binding); })) await enforceAppFeature(this.admin, 'operationDependencies');
    const at = new Date().toISOString(), recordChanges = new Map<string, { collection: string; id: string; original: Data; data: Data; scopeKey: string; revision: number }>();
    const nextNodes: WorkflowNode[] = view.nodes.map(item => ({ id: item.id, machineId: item.machineId, label: item.label, instructions: item.instructions, x: item.x, y: item.y, incoming: item.incoming, ...workflowNodeOptions(item), ...(item.binding ? { binding: item.binding } : {}), ...(item.manualProgress ? { manualProgress: item.manualProgress } : {}) }));
    const references = new Map(view.nodes.filter(node => changes.some(change => change.nodeId === node.id) && node.binding).map(node => { const binding = node.binding!; const collection = binding.type === 'task' ? 'calendar_entries' : 'comenzi', id = binding.type === 'task' ? binding.taskId : binding.orderId; return [`${collection}:${id}`, { collection, id }]; }));
    await Promise.all([...references].map(async ([key, ref]) => { const scopeKey = quickAccessId(`scope:${ref.collection}:${ref.id}`); const [original, scope] = await Promise.all([actor.client!.collection(ref.collection).getOne(ref.id, { requestKey: null }), quickOptional(this.admin, scopeKey)]); recordChanges.set(key, { ...ref, original, data: {}, scopeKey, revision: Number(scope?.revision || 0) }); }));
    const audits: Data[] = []; let graphChanged = false;
    for (const change of changes) {
      const id = String(change.nodeId), node = view.nodes.find(item => item.id === id), expected = object(change.expected), progress = change.progress;
      if (!node || node.missing || seen.has(id)) throw new WorkflowIssueError('Operație indisponibilă sau duplicată.', 409);
      if (typeof progress !== 'number' || !Number.isInteger(progress) || progress < 0 || progress > 100) throw new WorkflowIssueError('Progresul trebuie să fie între 0 și 100.');
      seen.add(id);
      const target = nextNodes.find(item => item.id === id)!;
      if (node.kind === 'dummy') {
        if (![0, 50, 100].includes(progress)) throw new WorkflowIssueError('DUMMY are numai trei stări.');
        if (expected.dummyState !== (node.dummyState || 'grey')) throw new WorkflowIssueError('Starea DUMMY s-a schimbat. Reîncarcă; ajustările tale sunt păstrate.', 409);
        target.dummyState = progress === 0 ? 'grey' : progress === 50 ? 'yellow' : 'green'; graphChanged = true;
        audits.push({ nodeId: id, previous: node.dummyState || 'grey', next: target.dummyState }); continue;
      }
      if (expected.status !== node.status || expected.progress !== node.progress) throw new WorkflowIssueError(`Progresul pentru ${node.label} s-a schimbat. Reîncarcă înainte de salvare.`, 409);
      const nextStatus = progress === 100 ? 'finished' : progress === 0 ? 'idle' : node.status === 'running' ? 'running' : 'paused';
      if (!node.binding) {
        target.manualProgress = { status: nextStatus, progress, ...(progress === 100 ? { completedAt: node.manualProgress?.completedAt || at } : {}) }; graphChanged = true;
        audits.push({ nodeId: id, previous: { status: node.status, progress: node.progress }, next: target.manualProgress }); continue;
      }
      if (!node.scheduled) throw new WorkflowIssueError('Programarea nu mai este disponibilă.', 409);
      const binding = node.binding, collection = binding.type === 'task' ? 'calendar_entries' : 'comenzi', recordId = binding.type === 'task' ? binding.taskId : binding.orderId, key = `${collection}:${recordId}`;
      const pending = recordChanges.get(key)!;
      let old: Data;
      if (binding.type === 'task') {
        if (pending.original.group_id !== `machine-task:${node.machineId}`) throw new WorkflowIssueError('Operația a fost mutată pe alt departament.', 409);
        old = object(object(JSON.parse(String(pending.original.notes))).plan);
      } else {
        if (['livrat', 'anulata'].includes(String(pending.original.status))) throw new WorkflowIssueError('Comanda este închisă.', 409);
        old = object(object(pending.original.planificare_resurse)[binding.key]);
        if (!Object.keys(old).length || String(old.source_task_id || '') !== binding.sourceTaskId) throw new WorkflowIssueError('Operația a fost înlocuită.', 409);
      }
      const actualProgress = old.status === 'finished' ? 100 : Math.max(0, Math.min(100, Number(old.progress) || 0));
      if ((old.status || 'idle') !== expected.status || actualProgress !== expected.progress) throw new WorkflowIssueError('Operatorul a modificat progresul. Reîncarcă înainte de salvare.', 409);
      const next: Data = { ...old, status: nextStatus, progress }; delete next.completed_at;
      if (progress === 100) next.completed_at = old.completed_at || at;
      if (binding.type === 'task') pending.data = { notes: JSON.stringify({ ...object(JSON.parse(String(pending.original.notes))), plan: next }), done: progress === 100 };
      else pending.data = { planificare_resurse: { ...object(pending.data.planificare_resurse || pending.original.planificare_resurse), [binding.key]: next } };
      audits.push({ nodeId: id, binding, previous: { status: node.status, progress: node.progress }, next: { status: nextStatus, progress } });
    }
    // Detect independent operator edits made during preparation; merge is per record, not per slider.
    await Promise.all([...recordChanges.values()].map(async pending => {
      const latest = await actor.client!.collection(pending.collection).getOne(pending.id, { requestKey: null });
      const fields = pending.collection === 'comenzi' ? ['planificare_resurse', 'status'] : ['notes', 'done', 'group_id'];
      if (fields.some(field => JSON.stringify(latest[field]) !== JSON.stringify(pending.original[field]))) throw new WorkflowIssueError('Programul a fost modificat în timpul salvării. Reîncarcă; ajustările sunt păstrate.', 409);
    }));
    const writes = (batch: ReturnType<PocketBase['createBatch']>) => {
      for (const pending of recordChanges.values()) {
        batch.collection(STORE).create({ id: quickAccessId(`scope-guard:${pending.scopeKey}:${pending.revision}`), kind: 'revision', issue_key: pending.scopeKey, fingerprint: 'quick-progress:guard', revision: pending.revision });
        batch.collection(STORE).upsert({ id: pending.scopeKey, kind: 'revision', issue_key: pending.scopeKey, fingerprint: 'quick-progress:scope', revision: pending.revision + 1 });
        batch.collection(pending.collection).update(pending.id, pending.data);
      }
      for (const item of audits) batch.collection(STORE).create({ id: quickAccessId(`bulk-item:${actor.id}:${body.requestId}:${item.nodeId}`), kind: 'cursor', issue_key: view.root, fingerprint: 'quick-progress:event', cursor: { actorId: actor.id, at, ...item } });
      batch.collection(STORE).create({ id: eventId, kind: 'cursor', issue_key: view.root, fingerprint: 'quick-progress:event', cursor: { actorId: actor.id, at, kind: 'bulk', nodeIds: [...seen] } });
    };
    try {
      if (graphChanged) { const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor); await this.commit(view.root, view.revision, nextNodes, meta, actor, writes); }
      else { const batch = this.admin.createBatch(); writes(batch); await batch.send(); }
    } catch (error) { if (await quickOptional(this.admin, eventId)) return { view: await this.read(actor, view.target), replayed: true }; if (Number((error as {status?: number}).status) === 400) throw new WorkflowIssueError('Un coleg a salvat între timp. Reîncarcă înainte de salvare.', 409); throw error; }
    const warnings: string[] = [];
    await Promise.all(audits.map(async item => {
      const node = view.nodes.find(node => node.id === item.nodeId), binding = node?.binding;
      if (!node || binding?.type !== 'order') return;
      const next = object(item.next), previous = object(item.previous), record = recordChanges.get(`comenzi:${binding.orderId}`)!.original;
      const followups = [this.admin.collection('comentarii').create({ comanda_id: binding.orderId, user_id: actor.id, text: `[${binding.key}] Verificare progres din calendar: ${next.progress}% · ${next.status}` })];
      if (next.status === 'finished' && previous.status !== 'finished') followups.push(this.admin.collection('operator_completari').create({ utilaj: node.machineName, comanda_id: binding.orderId, machine_key: binding.key, data_finalizare: at, titlu: record.titlu || '', client: record.client || '', ibee_id: record.ibee_id || '' }));
      if ((await Promise.allSettled(followups)).some(result => result.status === 'rejected')) warnings.push('Progresele sunt salvate; o parte din istoricul secundar nu a putut fi actualizat.');
    }));
    return { view: await this.read(actor, view.target), saved: changes.length, ...(warnings.length ? { warning: warnings[0] } : {}) };
  }
  async quickCycle(actor: Actor, body: Data) {
    if (!(await quickProgressAccess(this.admin, actor.id)).allowed) throw new WorkflowIssueError('Nu ai drept pentru ajustarea rapidă a progresului.', 403);
    if (!validId(body.requestId)) throw new WorkflowIssueError('Identificatorul acțiunii este invalid.');
    const view = await this.read(actor, String(body.target));
    if (view.closed) throw new WorkflowIssueError('Comanda este livrată sau anulată.', 409);
    const node = body.nodeId ? view.nodes.find(node => node.id === body.nodeId) : findWorkflowNode(view, String(body.target), String(body.key || ''));
    if (!node || node.missing) throw new WorkflowIssueError('Operația nu mai este disponibilă. Reîncarcă programul.', 409);
    const eventId = quickAccessId(`event:${actor.id}:${body.requestId}`);
    if (await quickOptional(this.admin, eventId)) return { replayed: true };
    const expected = object(body.expected), at = new Date().toISOString();
    const audit = (batch: ReturnType<PocketBase['createBatch']>, result: Data) => batch.collection(STORE).create({ id: eventId, kind: 'cursor', issue_key: view.root, fingerprint: 'quick-progress:event', cursor: { actorId: actor.id, at, target: view.root, nodeId: node.id, ...result } });
    if (node.kind === 'dummy') {
      await enforceAppFeature(this.admin, 'operationDependencies');
      const previous = node.dummyState || 'grey';
      if (expected.dummyState !== previous) throw new WorkflowIssueError('Starea DUMMY s-a schimbat. Reîncearcă după actualizare.', 409);
      const next = previous === 'grey' ? 'yellow' : previous === 'yellow' ? 'green' : 'grey';
      const nodes = view.nodes.map(item => ({ id: item.id, machineId: item.machineId, label: item.label, instructions: item.instructions, x: item.x, y: item.y, incoming: item.incoming, ...workflowNodeOptions(item), ...(item.binding ? { binding: item.binding } : {}), ...(item.id === node.id ? { dummyState: next as WorkflowNode['dummyState'] } : {}) }));
      const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
      await this.commit(view.root, view.revision, nodes, meta, actor, batch => { audit(batch, { kind: 'dummy', previous, next }); });
      return { dummyState: next };
    }
    if (!node.binding) {
      await enforceAppFeature(this.admin, 'operationDependencies');
      const current: ProgressSnapshot = { status: node.status, progress: node.progress, ...(node.manualProgress?.completedAt ? { completedAt: node.manualProgress.completedAt } : {}) };
      if (expected.status !== current.status || expected.progress !== current.progress) throw new WorkflowIssueError('Progresul s-a schimbat. Reîncearcă după actualizare.', 409);
      const stateId = quickAccessId(`visual-state:${view.root}:${node.id}`), state = await quickOptional(this.admin, stateId), stored = object(state?.cursor);
      const signature = hash(JSON.stringify(current)), continuing = stored.lastSignature === signature, original = continuing ? object(stored.original) as unknown as ProgressSnapshot : current;
      const step = nextQuickProgress(original, continuing ? Number(stored.stage) : 0);
      const next: ProgressSnapshot = { status: step.next.status, progress: step.next.progress, ...(step.next.status === 'finished' ? { completedAt: step.stage === 0 ? step.next.completedAt || at : at } : {}) };
      const nodes = view.nodes.map(item => ({ id: item.id, machineId: item.machineId, label: item.label, instructions: item.instructions, x: item.x, y: item.y, incoming: item.incoming, ...workflowNodeOptions(item), ...(item.binding ? { binding: item.binding } : {}), ...(item.id === node.id ? { manualProgress: next } : {}) }));
      const meta = object((await this.optional(idFor(`header:${view.root}`)))?.cursor);
      await this.commit(view.root, view.revision, nodes, meta, actor, batch => {
        const data = { kind: 'cursor', issue_key: view.root, fingerprint: 'quick-progress:state', cursor: { original, stage: step.stage, lastSignature: hash(JSON.stringify(next)) } };
        if (state) batch.collection(STORE).update(stateId, data); else batch.collection(STORE).create({ id: stateId, ...data });
        audit(batch, { kind: 'visual-machine', previous: current, next, stage: step.stage, restored: step.stage === 0 });
      });
      return { progress: next.progress, status: next.status, restored: step.stage === 0 };
    }
    if (!node.scheduled) throw new WorkflowIssueError('Programarea operației nu mai este disponibilă. Reîncarcă programul.', 409);
    const binding = node.binding, collection = binding.type === 'task' ? 'calendar_entries' : 'comenzi', recordId = binding.type === 'task' ? binding.taskId : binding.orderId;
    const identity = binding.type === 'task' ? `task:${binding.taskId}` : `order:${binding.orderId}:${binding.key}:${binding.sourceTaskId}`;
    const scopeKey = quickAccessId(`scope:${collection}:${recordId}`), stateId = quickAccessId(`state:${identity}`);
    const [record, state, scope] = await Promise.all([actor.client!.collection(collection).getOne(recordId, { requestKey: null }), quickOptional(this.admin, stateId), quickOptional(this.admin, scopeKey)]);
    const planFrom = (record: Data) => {
      if (binding.type === 'task') { if (record.group_id !== `machine-task:${node.machineId}`) throw new WorkflowIssueError('Lucrarea a fost mutată pe alt departament.', 409); return object(object(JSON.parse(String(record.notes))).plan); }
      if (['livrat', 'anulata'].includes(String(record.status))) throw new WorkflowIssueError('Comanda este livrată sau anulată.', 409);
      const plan = object(object(record.planificare_resurse)[binding.key]);
      if (!Object.keys(plan).length || String(plan.source_task_id || '') !== binding.sourceTaskId) throw new WorkflowIssueError('Operația a fost înlocuită.', 409);
      return plan;
    };
    const old = planFrom(record), snapshot = (plan: Data): ProgressSnapshot => ({ status: String(plan.status || 'idle'), progress: plan.status === 'finished' ? 100 : Math.max(0, Math.min(100, Number(plan.progress) || 0)), ...(plan.completed_at ? { completedAt: String(plan.completed_at) } : {}) });
    const current = snapshot(old);
    if (expected.status !== current.status || expected.progress !== current.progress) throw new WorkflowIssueError('Operatorul sau un coleg a modificat progresul. Reîncearcă după actualizare.', 409);
    const signature = (plan: Data) => hash(JSON.stringify([snapshot(plan), plan.problem_active || false, plan.problem_desc || '']));
    const stored = object(state?.cursor), continuing = stored.lastSignature === signature(old), original = continuing ? object(stored.original) as unknown as ProgressSnapshot : current;
    const step = nextQuickProgress(original, continuing ? Number(stored.stage) : 0);
    const next: Data = { ...old, status: step.next.status, progress: step.next.progress };
    delete next.completed_at;
    if (step.next.status === 'finished') { const completion = step.stage === 0 ? step.next.completedAt : at; if (completion) next.completed_at = completion; }
    // Read again immediately before writing, merging unrelated changes from the current record.
    const latest = await actor.client!.collection(collection).getOne(recordId, { requestKey: null });
    if (signature(planFrom(latest)) !== signature(old)) throw new WorkflowIssueError('Progresul s-a schimbat în timpul salvării. Reîncearcă.', 409);
    const revision = Number(scope?.revision || 0), batch = this.admin.createBatch();
    batch.collection(STORE).create({ id: quickAccessId(`scope-guard:${scopeKey}:${revision}`), kind: 'revision', issue_key: scopeKey, fingerprint: 'quick-progress:guard', revision });
    const scopeData = { kind: 'revision', issue_key: scopeKey, fingerprint: 'quick-progress:scope', revision: revision + 1 };
    if (scope) batch.collection(STORE).update(scopeKey, scopeData); else batch.collection(STORE).create({ id: scopeKey, ...scopeData });
    const cycleData = { kind: 'cursor', issue_key: scopeKey, fingerprint: 'quick-progress:state', cursor: { original, stage: step.stage, lastSignature: signature(next) } };
    if (state) batch.collection(STORE).update(stateId, cycleData); else batch.collection(STORE).create({ id: stateId, ...cycleData });
    if (binding.type === 'task') batch.collection(collection).update(recordId, { notes: JSON.stringify({ ...object(JSON.parse(String(latest.notes))), plan: next }), done: next.status === 'finished' });
    else batch.collection(collection).update(recordId, { planificare_resurse: { ...object(latest.planificare_resurse), [binding.key]: next } });
    audit(batch, { kind: 'machine', binding, previous: current, next: snapshot(next), stage: step.stage, restored: step.stage === 0 });
    try { await batch.send(); } catch (error) { if (await quickOptional(this.admin, eventId)) return { replayed: true }; if (Number((await quickOptional(this.admin, scopeKey))?.revision || 0) !== revision) throw new WorkflowIssueError('Un coleg a modificat programul între timp. Reîncearcă.', 409); throw error; }
    const warnings: string[] = [];
    if (binding.type === 'order') {
      try { await this.admin.collection('comentarii').create({ comanda_id: recordId, user_id: actor.id, text: `[${binding.key}] Din calendar (Ctrl+click): ${step.next.progress}% · ${step.next.status}${step.stage === 0 ? ' · revenire la starea inițială' : ''}` }); } catch { warnings.push('Progres salvat; comentariul nu a putut fi înregistrat.'); }
      if (next.status === 'finished' && old.status !== 'finished') { try { await this.admin.collection('operator_completari').create({ utilaj: node.machineName, comanda_id: recordId, machine_key: binding.key, data_finalizare: next.completed_at || at, titlu: latest.titlu || '', client: latest.client || '', ibee_id: latest.ibee_id || '' }); } catch { warnings.push('Istoricul completărilor nu a putut fi actualizat.'); } }
    }
    return { progress: step.next.progress, status: step.next.status, restored: step.stage === 0, ...(warnings.length ? { warning: warnings.join(' ') } : {}) };
  }
  async link(actor: Actor, body: Data) {
    const view = await this.read(actor, String(body.target));
    if (!view.saved) return { handled: false };
    if (!view.canEdit || !validId(body.orderId)) throw new WorkflowIssueError('Nu ai drept de asociere a lucrării.', 403);
    if (view.linkedOrderId) { if (view.linkedOrderId === body.orderId) return { handled: true }; throw new WorkflowIssueError('Workflow-ul este deja legat de altă comandă.'); }
    const target = await this.read(actor, body.orderId);
    if (!target.canEdit || target.saved) throw new WorkflowIssueError('Comanda destinație are deja un workflow sau nu poate fi modificată. Alege o comandă fără workflow salvat.');
    const nodes = [...view.nodes, ...target.nodes.map(node => ({ ...node, y: node.y + 400 }))].map(({ id, machineId, label, instructions, x, y, incoming, binding, kind, showOnCalendar, requiresScheduling, dummyState, groupId, locked }) => ({ id, machineId, label, instructions, x, y, incoming, ...workflowNodeOptions({ kind, showOnCalendar, requiresScheduling, dummyState, groupId, locked }), ...(binding ? { binding } : {}) }));
    this.clean(nodes, view.machines);
    const oldAlias = await this.optional(idFor(`alias:${body.orderId}`)); if (oldAlias) throw new WorkflowIssueError('Comanda este deja asociată unui workflow.', 409);
    await this.commit(view.root, view.revision, nodes, { title: target.title, linkedOrderId: body.orderId }, actor, batch => {
      batch.collection(STORE).create({ id: idFor(`guard:${target.root}:${target.revision}`), kind: 'revision', issue_key: target.root, fingerprint: 'visual-workflow:guard', revision: target.revision });
      batch.collection(STORE).create({ id: idFor(`alias:${body.orderId}`), kind: 'cursor', issue_key: body.orderId, fingerprint: 'visual-workflow:alias', cursor: { root: view.root } });
    }, undefined, true);
    return { handled: true };
  }
  async templates(actor: Actor): Promise<WorkflowTemplate[]> {
    const access = await this.rights(actor); if (!access.read) throw new WorkflowIssueError('Șabloanele sunt disponibile pentru calendar și fișa comenzii.', 403);
    const headers = await this.admin.collection(STORE).getFullList({ filter: 'fingerprint="visual-template:header"', requestKey: null });
    return Promise.all(headers.filter(row => !object(row.cursor).deleted).map(async header => { const nodes = await this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:id} && (fingerprint="visual-template:node" || fingerprint="visual-template:region")', { id: header.issue_key }), requestKey: null }); return { id: header.issue_key, name: String(object(header.cursor).name), revision: Number(header.revision), nodes: nodes.filter(row => row.fingerprint === 'visual-template:node').map(row => object(row.cursor) as unknown as WorkflowNode), regions: nodes.filter(row => row.fingerprint === 'visual-template:region').map(row => object(row.cursor) as unknown as WorkflowRegion) }; }));
  }
  async saveTemplate(actor: Actor, body: Data) {
    const access = await this.rights(actor); if (!access.edit) throw new WorkflowIssueError('Nu ai drept de modificare a șabloanelor.', 403);
    const name = String(body.name || '').trim(); if (!name || name.length > 100) throw new WorkflowIssueError('Completează numele șablonului, maximum 100 de caractere.');
    const machines = access.tags.filter(tag => tag.tip === 'utilaj').map(tag => ({ id: tag.id, name: String(tag.nume), color: String(tag.culoare || '') }));
    const nodes = this.clean(body.nodes, machines).map(node => node.kind === 'dummy' ? { ...node, dummyState: 'grey' as const } : node), id = body.id === undefined ? randomId() : body.id;
    if (!validId(id)) throw new WorkflowIssueError('Șablon invalid.');
    const header = await this.optional(idFor(`template:${id}`)), revision = Number(header?.revision || 0);
    if (header && body.revision !== revision) throw new WorkflowIssueError('Șablonul a fost modificat. Reîncarcă lista.', 409);
    const old = await this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:id} && (fingerprint="visual-template:node" || fingerprint="visual-template:region")', { id }), requestKey: null });
    const regions = body.regions === undefined ? old.filter(row => row.fingerprint === 'visual-template:region').map(row => object(row.cursor) as unknown as WorkflowRegion) : this.cleanRegions(body.regions);
    await this.validateRegionImages(actor, regions);
    if (!nodes.length && !regions.length) throw new WorkflowIssueError('Selecteaza cel putin un cartonas sau o zona.');
    if (regions.some(region => nodes.some(node => node.id === region.id))) throw new WorkflowIssueError('Identificatori duplicati.');
    const batch = this.admin.createBatch();
    batch.collection(STORE).create({ id: idFor(`template-guard:${id}:${revision}`), kind: 'revision', issue_key: id, fingerprint: 'visual-template:guard', revision });
    old.forEach(row => batch.collection(STORE).delete(row.id));
    for (const node of nodes) { if (Buffer.byteLength(JSON.stringify(node)) > 2048) throw new WorkflowIssueError('Instrucțiunile șablonului sunt prea lungi.'); batch.collection(STORE).create({ id: randomId(), kind: 'cursor', issue_key: id, fingerprint: 'visual-template:node', cursor: node }); }
    for (const region of regions) batch.collection(STORE).create({ id: randomId(), kind: 'cursor', issue_key: id, fingerprint: 'visual-template:region', cursor: region });
    const data = { kind: 'cursor', issue_key: id, fingerprint: 'visual-template:header', revision: revision + 1, cursor: { name } };
    if (header) batch.collection(STORE).update(header.id, data); else batch.collection(STORE).create({ id: idFor(`template:${id}`), ...data });
    await batch.send(); return { id };
  }
  async deleteTemplate(actor: Actor, body: Data) {
    const access = await this.rights(actor); if (!access.edit) throw new WorkflowIssueError('Nu ai drept de ștergere a șabloanelor.', 403);
    if (!validId(body.id)) throw new WorkflowIssueError('Șablon invalid.');
    const header = await this.optional(idFor(`template:${body.id}`)); if (!header || header.revision !== body.revision) throw new WorkflowIssueError('Șablonul a fost modificat. Reîncarcă lista.', 409);
    const batch = this.admin.createBatch(); batch.collection(STORE).create({ id: idFor(`template-guard:${body.id}:${body.revision}`), kind: 'revision', issue_key: body.id, fingerprint: 'visual-template:guard', revision: body.revision }); batch.collection(STORE).update(header.id, { cursor: { ...object(header.cursor), deleted: true }, revision: Number(body.revision) + 1 }); await batch.send(); return { ok: true };
  }
}
