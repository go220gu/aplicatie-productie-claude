import type PocketBase from 'pocketbase';
import { createHash, randomBytes } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';
import { dependencyCycle, dependencyKeyLabel, evaluateOperationDependencies, type DependencyOperation, type DependencyRule, type OperationDependencyView } from '../operationDependencies';
type Data = Record<string, unknown>;
type Actor = { id: string; client?: PocketBase };
const STORE = 'workflow_issue_commits', STATE = 'operation-dependency:state', VERSION = 'operation-dependency:revision';
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const idFor = (value: string) => createHash('sha256').update('operation-dependency:' + value).digest('hex').slice(0, 15);
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{15}$/.test(value);
const validKey = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 200 && !['__proto__', 'constructor', 'prototype'].includes(value);
export class OperationDependenciesService {
  constructor(private admin: PocketBase) {}
  private async snapshot(actor: Actor, requested: string[], detail: boolean) {
    if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
    const user = await this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,name,nume_complet,email,assigned_machines' });
    const roles: string[] = Array.isArray(user.roluri) ? user.roluri : [], admin = user.username === 'admin' || roles.includes('admin');
    const permissions = admin ? [] : await this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
    const levels = permissions.filter(row => roles.includes(row.role_id) || roles.includes(row.role_name)).map(row => object(row.permissions));
    const canEdit = admin || levels.some(row => row.calendar === 'edit' || row.fise_comanda === 'edit');
    const canRead = canEdit || levels.some(row => row.calendar === 'view' || row.fise_comanda === 'view');
    const filter = (field: string, ids: string[]) => ids.map(id => this.admin.filter(`${field}={:id}`, { id })).join(' || ');
    const [loaded, tags] = await Promise.all([
      actor.client.collection('comenzi').getFullList({ filter: filter('id', requested), fields: 'id,titlu,ibee_id,client,status,tags_utilaje,planificare_resurse', requestKey: null }),
      this.admin.collection('global_tags').getFullList({ expand: 'linked_operators', requestKey: null }),
    ]);
    const orders = canRead ? loaded : loaded.filter(order => operatorOwnsProductionOrder(order, actor.id, user.assigned_machines, tags));
    if (!canRead && !orders.length) throw new WorkflowIssueError('Nu ai acces la operațiile solicitate.', 403);
    if (!orders.length) return { user, views: [] as OperationDependencyView[] };
    const ids = orders.map(order => order.id);
    const records = await this.admin.collection(STORE).getFullList({ filter: `(${filter('issue_key', ids)}) && (fingerprint="${STATE}" || fingerprint="${VERSION}")`, requestKey: null });
    const machines = tags.filter(tag => tag.tip === 'utilaj');
    const views: OperationDependencyView[] = [];
    for (const order of orders) {
      const raw = order.planificare_resurse;
      if (raw && (typeof raw !== 'object' || Array.isArray(raw))) throw new WorkflowIssueError('Planificarea comenzii are un format nevalid. Verifică operațiile înainte de a continua.', 409);
      const operations: DependencyOperation[] = Object.entries(object(raw)).filter(([key, plan]) => validKey(key) && !!plan && typeof plan === 'object' && !Array.isArray(plan)).map(([key, rawPlan], index) => {
        const plan = object(rawPlan), machine = machines.filter(tag => key === tag.nume || key.startsWith(String(tag.nume) + '_')).sort((a, b) => String(b.nume).length - String(a.nume).length)[0];
        const title = String(object(plan.source_task).title || '').trim();
        return { key, sourceTaskId: String(plan.source_task_id || ''), status: String(plan.status || 'idle'), label: `${machine?.nume || dependencyKeyLabel(key)}${title ? ' · ' + title : key !== machine?.nume && machine ? ' · operația ' + (index + 1) : ''}`.slice(0, 350) };
      });
      if (operations.length > 200) throw new WorkflowIssueError('Comanda are prea multe operații pentru acest editor.', 409);
      const signature = createHash('sha256').update(JSON.stringify(operations.map(item => [item.key, item.sourceTaskId]).sort(([a], [b]) => a.localeCompare(b)))).digest('hex');
      const own = records.filter(row => row.issue_key === order.id);
      const rules = own.filter(row => row.fingerprint === STATE).map(row => object(row.cursor) as unknown as DependencyRule);
      if (rules.some(rule => !validKey(rule.target?.key) || !Array.isArray(rule.prerequisites) || rule.prerequisites.some(parent => !validKey(parent?.key)))) throw new WorkflowIssueError('Legăturile salvate au un format nevalid. Solicită verificarea evidenței tehnice.', 409);
      const history = detail ? await this.admin.collection(STORE).getList(1, 20, { filter: this.admin.filter('issue_key={:id} && fingerprint="operation-dependency:event"', { id: order.id }), sort: '-created,-id', requestKey: null }) : null;
      views.push({ orderId: order.id, signature, revision: Number(own.find(row => row.fingerprint === VERSION)?.revision || 0), canEdit: canEdit && !['livrat', 'anulata'].includes(String(order.status)), states: Object.fromEntries(operations.map(operation => [operation.key, evaluateOperationDependencies(operation.key, operations, rules)])), ...(detail ? { operations, rules, history: history!.items.map(row => object(row.cursor) as NonNullable<OperationDependencyView['history']>[number]) } : {}) });
    }
    return { user, views };
  }
  async read(actor: Actor, body: Data) {
    if (!Array.isArray(body.orderIds) || !body.orderIds.length || body.orderIds.length > 50 || body.orderIds.some(id => !validId(id)) || body.detail !== undefined && typeof body.detail !== 'boolean' || body.detail === true && body.orderIds.length !== 1) throw new WorkflowIssueError('Selectează maximum 50 de comenzi valide; detaliile se cer pentru o singură comandă.');
    return (await this.snapshot(actor, [...new Set(body.orderIds)], body.detail === true)).views;
  }
  async check(actor: Actor, body: Data) {
    if (!validId(body.orderId) || !validKey(body.key)) throw new WorkflowIssueError('Operație invalidă.');
    const { views } = await this.snapshot(actor, [body.orderId], false);
    const status = views[0]?.states[body.key];
    if (!status) throw new WorkflowIssueError('Operația nu mai există sau nu mai este accesibilă.', 409);
    return status;
  }
  async save(actor: Actor, body: Data) {
    if (!validId(body.orderId) || !validKey(body.key) || !Number.isInteger(body.revision) || Number(body.revision) < 0 || !Array.isArray(body.prerequisites) || body.prerequisites.length > 16 || body.prerequisites.some(key => !validKey(key)) || new Set(body.prerequisites).size !== body.prerequisites.length) throw new WorkflowIssueError('Selectează maximum 16 etape anterioare distincte.');
    const { user, views } = await this.snapshot(actor, [body.orderId], true), view = views[0];
    if (!view?.canEdit) throw new WorkflowIssueError('Ai nevoie de drept de editare a calendarului sau fișei comenzii.', 403);
    if (body.revision !== view.revision) throw new WorkflowIssueError('Dependențele au fost schimbate de un coleg. Reîncarcă înainte de salvare.', 409);
    if (body.signature !== view.signature) throw new WorkflowIssueError('Lista operațiilor s-a schimbat. Reîncarcă înainte de a modifica legăturile.', 409);
    const operations = view.operations!, target = operations.find(operation => operation.key === body.key);
    if (!target || body.prerequisites.some(key => key === body.key || !operations.some(operation => operation.key === key))) throw new WorkflowIssueError('Alege alte operații existente din aceeași comandă.');
    const rule: DependencyRule = { target: { key: target.key, sourceTaskId: target.sourceTaskId }, prerequisites: body.prerequisites.map(key => { const operation = operations.find(item => item.key === key)!; return { key: operation.key, sourceTaskId: operation.sourceTaskId }; }) };
    const previous = view.rules!.find(item => item.target.key === body.key);
    const rules = [...view.rules!.filter(item => item.target.key !== body.key), rule];
    if (dependencyCycle(rules)) throw new WorkflowIssueError('Legătura ar crea un circuit. O operație nu poate depinde indirect de ea însăși.');
    const audit = { actorId: actor.id, actorName: String(user.nume_complet || user.name || user.email || actor.id).slice(0, 100), at: new Date().toISOString(), key: target.key, previous: previous?.prerequisites.map(item => item.key) || [], next: rule.prerequisites.map(item => item.key) };
    if ([rule, audit].some(value => Buffer.byteLength(JSON.stringify(value)) > 2048)) throw new WorkflowIssueError('Denumirile etapelor sunt prea lungi pentru jurnal. Redu numărul de legături sau scurtează denumirile.');
    const batch = this.admin.createBatch(), stateId = idFor(`state:${body.orderId}:${body.key}`), versionId = idFor(`version:${body.orderId}`);
    batch.collection(STORE).create({ id: idFor(`guard:${body.orderId}:${view.revision}`), kind: 'revision', issue_key: body.orderId, fingerprint: 'operation-dependency:guard', revision: view.revision });
    const state = { kind: 'cursor', issue_key: body.orderId, fingerprint: STATE, cursor: rule };
    if (previous) batch.collection(STORE).update(stateId, state); else batch.collection(STORE).create({ ...state, id: stateId });
    const version = { kind: 'revision', issue_key: body.orderId, fingerprint: VERSION, revision: view.revision + 1 };
    if (view.revision) batch.collection(STORE).update(versionId, version); else batch.collection(STORE).create({ ...version, id: versionId });
    batch.collection(STORE).create({ id: randomBytes(8).toString('hex').slice(0, 15), kind: 'cursor', issue_key: body.orderId, fingerprint: 'operation-dependency:event', cursor: audit });
    try { await batch.send(); }
    catch (error) {
      const latest = await this.snapshot(actor, [body.orderId], false);
      if (latest.views[0]?.revision !== view.revision) throw new WorkflowIssueError('Un coleg a salvat alte dependențe. Reîncarcă; modificările tale sunt păstrate în formular.', 409);
      throw error;
    }
    return (await this.snapshot(actor, [body.orderId], true)).views[0];
  }
}
