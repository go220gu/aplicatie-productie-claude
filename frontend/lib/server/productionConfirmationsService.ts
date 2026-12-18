import type PocketBase from 'pocketbase';
import { createHash, randomBytes } from 'node:crypto';
import { CONFIRMATION_SECTIONS, type ConfirmationEvent, type ConfirmationSection, type ProductionConfirmationView } from '../productionConfirmations';
import { WorkflowIssueError } from './workflowIssuesService';
import { productionTargetValid, productionTaskId } from '../productionTaskTargets';
import { loadProductionTarget } from './productionTaskTargets';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';

const COLLECTION = 'workflow_issue_commits';
type Actor = { id: string; client?: PocketBase };
type Data = Record<string, unknown>;
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const idFor = (value: string) => hash(`production-readiness:${value}`).slice(0, 15);
const stateId = (orderId: string, section: string) => idFor(`state:${orderId}:${section}`);
const text = (value: unknown) => String(value || '').trim();
function array(value: unknown): Data[] {
  const parsed = typeof value === 'string' && value ? JSON.parse(value) : value;
  if (parsed == null || parsed === '') return [];
  if (!Array.isArray(parsed) || parsed.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw new WorkflowIssueError('Datele comenzii au un format nevalid. Verifică articolele și consumurile înainte de confirmare.', 409);
  return parsed;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
const financial = new Set(['pret_unitar', 'pret_magazie', 'total_cost', 'moneda', 'pret_format', 'pret_total']);
function productionOnly(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(productionOnly);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([key]) => !financial.has(key)).map(([key, entry]) => [key, productionOnly(entry)]));
  return value;
}

/** Signatures describe saved production inputs, never browser-supplied confirmation data. */
export function productionSignatures(order: Data, articles: Data[], estimates: Data[]): Record<ConfirmationSection, string> {
  const items = [...articles].sort((a, b) => text(a.id).localeCompare(text(b.id)));
  const versions = [...estimates].sort((a, b) => text(a.id).localeCompare(text(b.id)));
  const flux = object(order.status_flux);
  const signed = (value: unknown) => hash(canonical(value));
  if (order._productionTask) return {
    files: signed({ processing: text(order.manual_path), print: text(order.path_nas_print), machine: order._taskMachine }),
    technical: signed({ title: order.titlu, description: order.descriere, details: order.operator_details, machine: order._taskMachine }),
    materials: signed({ description: order.descriere, details: order.operator_details, machine: order._taskMachine }),
  };
  return {
    files: signed({ processing: text(order.manual_path), print: text(order.path_nas_print) }),
    technical: signed({ title: order.titlu || '', description: order.descriere || '', lines: array(order.elemente_oferta).map(line => ({ name: line.denumire, quantity: line.cantitate, unit: line.um, description: line.descriere })),
      flux: { graphics: flux.aprobare_grafica, design: flux.proiectare, dtp: flux.dtp },
      articles: items.map(item => ({ id: item.id, name: item.nume, quantity: item.tiraj, description: item.descriere })),
      versions: versions.map(version => ({ id: version.id, article: version.articol_id, description: version.descriere_tehnica, processes: productionOnly(array(version.json_procese)) })) }),
    materials: signed({ procurement: productionOnly(array(order.necesar_aprovizionare)), state: flux.aprovizionare,
      articles: items.map(item => ({ id: item.id, quantity: item.tiraj })),
      versions: versions.map(version => ({ id: version.id, article: version.articol_id, materials: productionOnly(array(version.json_materiale)), packaging: productionOnly(array(version.json_ambalare)) })) }),
  };
}

export class ProductionConfirmationsService {
  constructor(private admin: PocketBase, private clock = () => Date.now()) {}
  private async access(actor: Actor, orderId: string) {
    if (!productionTargetValid(orderId)) throw new WorkflowIssueError('Comandă invalidă.');
    if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
    const user = await this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,name,nume_complet,email,assigned_machines' });
    const roles = Array.isArray(user.roluri) ? user.roluri : [];
    const admin = user.username === 'admin' || roles.includes('admin');
    const records = admin ? [] : await this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
    const permissions = records.filter(row => roles.includes(row.role_id) || roles.includes(row.role_name)).flatMap(row => [object(row.permissions).fise_comanda, object(row.permissions).calendar]);
    const editable = admin || permissions.includes('edit');
    // Collection rules may further restrict access to this individual order.
    const order = productionTaskId(orderId) ? await loadProductionTarget(actor.client, orderId) : await actor.client.collection('comenzi').getOne(orderId, { requestKey: null });
    if (!editable && !permissions.includes('view')) {
      const tags=await this.admin.collection('global_tags').getFullList({expand:'linked_operators'});
      if(!operatorOwnsProductionOrder(order,actor.id,user.assigned_machines,tags))throw new WorkflowIssueError('Nu ai acces la fișa comenzii.',403);
    }
    return { user, editable, order };
  }
  private async snapshot(actor: Actor, orderId: string) {
    const access = await this.access(actor, orderId);
    const client = actor.client!;
    const [articles, estimates, records, history] = await Promise.all([
      productionTaskId(orderId) ? [] : client.collection('estimari_articole').getFullList({ filter: client.filter('comanda_id={:id}', { id: orderId }), fields: 'id,nume,tiraj,descriere', requestKey: null }),
      productionTaskId(orderId) ? [] : client.collection('estimari').getFullList({ filter: client.filter('articol_id.comanda_id={:id} && selectata=true', { id: orderId }), fields: 'id,articol_id,descriere_tehnica,json_procese,json_materiale,json_ambalare', requestKey: null }),
      this.admin.collection(COLLECTION).getFullList({ filter: this.admin.filter('issue_key={:id} && fingerprint="production-readiness:state"', { id: orderId }) }),
      this.admin.collection(COLLECTION).getList(1, 30, { filter: this.admin.filter('issue_key={:id} && fingerprint="production-readiness:event"', { id: orderId }), sort: '-created,-id' }),
    ]);
    const signatures = productionSignatures(access.order, articles, estimates);
    const sections = Object.fromEntries(CONFIRMATION_SECTIONS.map(section => {
      const record = records.find(row => row.id === stateId(orderId, section));
      const event = record ? object(record.cursor) as unknown as ConfirmationEvent : null;
      return [section, { revision: record?.revision || 0, signature: signatures[section], state: !event || event.status === 'pending' ? 'pending' : event.signature === signatures[section] ? event.status : 'outdated', event }];
    })) as ProductionConfirmationView['sections'];
    return { access, view: { orderId, canConfirm: access.editable, sections, history: history.items.map(row => object(row.cursor) as unknown as ConfirmationEvent) } satisfies ProductionConfirmationView };
  }
  async read(actor: Actor, orderId: string) { return (await this.snapshot(actor, orderId)).view; }
  async change(actor: Actor, orderId: string, body: Data) {
    const { access, view } = await this.snapshot(actor, orderId);
    if (!access.editable) throw new WorkflowIssueError('Ai nevoie de drept de editare pentru a confirma pregătirea.', 403);
    if (!CONFIRMATION_SECTIONS.includes(body.section as ConfirmationSection) || !['confirmed', 'not_required', 'pending'].includes(String(body.status))) throw new WorkflowIssueError('Confirmare invalidă.');
    const section = body.section as ConfirmationSection, current = view.sections[section];
    if (!Number.isInteger(body.revision) || current.revision !== body.revision || current.signature !== body.signature) throw new WorkflowIssueError('Datele sau confirmarea au fost modificate. Reverifică înainte de a confirma.', 409);
    const event: ConfirmationEvent = { section, status: body.status as ConfirmationEvent['status'], revision: current.revision + 1, signature: current.signature,
      actorId: actor.id, actorName: text(access.user.nume_complet || access.user.name || access.user.email || actor.id).slice(0, 160), at: new Date(this.clock()).toISOString() };
    const batch = this.admin.createBatch();
    // Unique revision guards serialize two Vercel instances; state and audit event commit together.
    batch.collection(COLLECTION).create({ id: idFor(`guard:${orderId}:${section}:${current.revision}`), kind: 'revision', issue_key: orderId, revision: current.revision, fingerprint: 'production-readiness:guard' });
    batch.collection(COLLECTION).create({ id: randomBytes(12).toString('hex').slice(0, 15), kind: 'cursor', issue_key: orderId, revision: event.revision, fingerprint: 'production-readiness:event', cursor: event });
    const data = { kind: 'cursor', issue_key: orderId, revision: event.revision, fingerprint: 'production-readiness:state', cursor: event };
    if (current.revision) batch.collection(COLLECTION).update(stateId(orderId, section), data);
    else batch.collection(COLLECTION).create({ id: stateId(orderId, section), ...data });
    try { await batch.send(); }
    catch (error) {
      const latest = await this.admin.collection(COLLECTION).getList(1, 1, { filter: this.admin.filter('id={:id}', { id: stateId(orderId, section) }) });
      if ((latest.items[0]?.revision || 0) !== current.revision) throw new WorkflowIssueError('Alt coleg a modificat confirmarea. Reverifică înainte de a continua.', 409);
      throw error;
    }
    // A concurrent source edit is visible as outdated even when it occurs during this transaction.
    return this.read(actor, orderId);
  }
}
