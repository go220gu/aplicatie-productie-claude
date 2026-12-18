import type PocketBase from 'pocketbase';
import { createHash, randomBytes } from 'node:crypto';
import { productionSignatures } from './productionConfirmationsService';
import { WorkflowIssueError } from './workflowIssuesService';
import type { RevisionHead, RevisionDetail, ProductionRevision } from '../productionRevisions';
import { activeCalendarEntry, activeMachinePlan, terminalProductionOrder, calendarProductionStatus, type CalendarProductionStatus } from '../calendarProduction';
import type { ConfirmationEvent } from '../productionConfirmations';
import { productionTargetValid, productionTaskId } from '../productionTaskTargets';
import { loadProductionTarget, loadProductionTargets } from './productionTaskTargets';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';

type Data = Record<string, unknown>;
type Actor = { id: string; client?: PocketBase };
const STORE = 'workflow_issue_commits';
const object = (v: unknown): Data => v && typeof v === 'object' && !Array.isArray(v) ? v as Data : {};
const rows = (v: unknown): Data[] => { const a = typeof v === 'string' && v ? JSON.parse(v) : v; if (a == null || a === '') return []; if (!Array.isArray(a)) throw new WorkflowIssueError('Date de producție nevalide.', 409); return a; };
const ids = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && !!s) : typeof v === 'string' && v ? [v] : [];
const key = (s: string) => createHash('sha256').update('production-revision:'+s).digest('hex').slice(0, 15);
const sections = ['files', 'technical', 'materials'] as const;
function cut(value: string, max = 700) { let out = '', size = 0; for (const c of value) { size += Buffer.byteLength(JSON.stringify(c)) - 2; if (size > max - 3) return out+'…'; out += c; } return out; }
const name = (u: Data) => cut(String(u.nume_complet || u.name || u.email || u.id), 160);
const fingerprint = (type: string) => `production-revision:${type}`;
// Only the calendar summary opts into projections; detail/edit reads keep their full records.
const calendarFields = {
  orders: 'id,status,planificare_resurse,tags_utilaje,titlu,descriere,manual_path,path_nas_print,elemente_oferta,status_flux,necesar_aprovizionare',
  tasks: 'id,group_id,notes,text,updated',
  linked: 'id,planificare_resurse,manual_path,path_nas_print,updated',
};
function groupBy<T>(rows: T[], key: (row: T) => unknown) {
  const groups = new Map<unknown, T[]>();
  for (const row of rows) { const id = key(row), group = groups.get(id); if (group) group.push(row); else groups.set(id, [row]); }
  return groups;
}

export class ProductionRevisionsService {
  constructor(private admin: PocketBase, private clock = () => Date.now()) {}
  private async user(actor: Actor) { return this.admin.collection('users').getOne(actor.id, { fields: 'id,name,nume_complet,email,username,roluri,assigned_machines' }); }
  private async editor(actor: Actor, allowView = false, order?: Data) {
    const user = await this.user(actor), roles = ids(user.roluri);
    if (user.username !== 'admin' && !roles.includes('admin')) {
      const permissions = await this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
      const allowed = permissions.some(p => (roles.includes(p.role_id) || roles.includes(p.role_name)) && (object(p.permissions).fise_comanda === 'edit' || object(p.permissions).calendar === 'edit' || allowView && (object(p.permissions).fise_comanda === 'view' || object(p.permissions).calendar === 'view')));
      if (!allowed) {
        const tags = order ? await this.admin.collection('global_tags').getFullList({ expand: 'linked_operators' }) : [];
        const assigned = order && operatorOwnsProductionOrder(order,actor.id,user.assigned_machines,tags);
        if (!assigned) throw new WorkflowIssueError('Nu ai acces la această operațiune a comenzii.', 403);
      }
    }
    return user;
  }
  private client(actor: Actor) { if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401); return actor.client; }
  private async planned(order: Data) {
    if (terminalProductionOrder(order)) return false;
    if (activeMachinePlan(order.planificare_resurse)) return true;
    if (order._productionTask) return false;
    const entries = await this.admin.collection('calendar_entries').getFullList({ filter: this.admin.filter('comanda={:id} && done!=true && day>="1900-01-01" && day<="9999-12-31"', { id: order.id }), fields: 'day,done', requestKey: null });
    return entries.some(activeCalendarEntry);
  }
  private async optional(id: string) { try { return await this.admin.collection(STORE).getOne(id); } catch (e) { if ((e as { status?: number }).status === 404) return null; throw e; } }
  private record(id: string, orderId: string, type: string, cursor: unknown) { return { id, kind: 'cursor', issue_key: orderId, fingerprint: fingerprint(type), cursor }; }
  private async source(actor: Actor, body: Data) {
    const collection = String(body.collection), id = String(body.id || '');
    if (!['comenzi','estimari','estimari_articole','calendar_entries'].includes(collection)) throw new WorkflowIssueError('Sursă invalidă.');
    const client = this.client(actor);
    if (collection === 'calendar_entries') {
      if (!/^[a-z0-9]{15}$/.test(id)) return null;
      const orderId = 'machine-task:'+id;
      try { return { orderId, order: await loadProductionTarget(client, orderId) }; }
      catch (error) { if (Number((error as { status?: number }).status) === 404) return null; throw error; }
    }
    let orderId = collection === 'comenzi' ? id : '';
    let source = object(body.data);
    let recovered = false;
    if (id) {
      if (!/^[a-z0-9]{15}$/.test(id)) throw new WorkflowIssueError('Sursă invalidă.');
      try { source = await client.collection(collection).getOne(id); }
      catch (e) { if ((e as { status?: number }).status !== 404) throw e; if (collection === 'comenzi') return null; source = object(body.data); recovered = true; }
    }
    if (collection === 'estimari_articole') orderId = String(source.comanda_id || '');
    if (collection === 'estimari') {
      const articleId = String(source.articol_id || '');
      if (recovered && /^[a-z0-9]{15}$/.test(String(source.comanda_id || ''))) orderId = String(source.comanda_id);
      else {
      if (!/^[a-z0-9]{15}$/.test(articleId)) return null;
      orderId = String((await client.collection('estimari_articole').getOne(articleId, { fields: 'comanda_id' })).comanda_id || '');
      }
    }
    if (!/^[a-z0-9]{15}$/.test(orderId)) return null;
    return { orderId, order: collection === 'comenzi' && id ? source : await client.collection('comenzi').getOne(orderId) };
  }
  private async snapshot(actor: Actor, orderId: string, saved?: Data) {
    const client = this.client(actor), task = !!productionTaskId(orderId), order: Data = saved || (task ? await loadProductionTarget(client,orderId) : await client.collection('comenzi').getOne<Data>(orderId));
    const [articles, versions] = await Promise.all([
      task ? [] : client.collection('estimari_articole').getFullList({ filter: client.filter('comanda_id={:id}', { id: orderId }), requestKey: null }),
      task ? [] : client.collection('estimari').getFullList({ filter: client.filter('articol_id.comanda_id={:id} && selectata=true', { id: orderId }), requestKey: null }),
    ]);
    const signatures = productionSignatures(order, articles, versions);
    const item = (r: Data) => `${r.nume || r.denumire || ''}: ${r.cantitate_necesara ?? r.cantitate ?? r.tiraj ?? ''} ${r.um || r.format || ''}`;
    const materials = versions.flatMap(v => [...rows(v.json_materiale), ...rows(v.json_ambalare)]);
    const summaries = {
      files: cut(`Prelucrare: ${order.manual_path || '—'}\nPrint: ${order.path_nas_print || '—'}`),
      technical: cut(`${order.titlu || ''}\n${order.descriere || ''}\n${order.operator_details || ''}\nArticole: ${rows(order.elemente_oferta).map(item).join('; ')}\nFlux: ${JSON.stringify(order.status_flux || {})}\nProcese: ${versions.flatMap(v => rows(v.json_procese)).map(item).join('; ')}`),
      materials: cut(`${task ? String(order.descriere || '')+'\n'+String(order.operator_details || '')+'\n' : ''}Tiraje: ${articles.map(item).join('; ')}\nConsumuri (${materials.length}): ${materials.map(item).join('; ')}\nNecesar: ${rows(order.necesar_aprovizionare).map(r => `${item(r)} [${r.status || 'necomandat'}]`).join('; ')}`),
    };
    const stamp = key(JSON.stringify({ order: order.updated, articles: articles.map(r => [r.id, r.updated]), versions: versions.map(r => [r.id, r.updated]), signatures }));
    return { order, signatures, summaries, stamp };
  }
  async prepare(actor: Actor, body: Data) {
    const source = await this.source(actor, body); if (!source || !await this.planned(source.order)) return { token: null };
    const user = await this.editor(actor, false, source.order), snapshot = await this.snapshot(actor, source.orderId, source.order);
    const token = randomBytes(12).toString('hex').slice(0, 15), batch = this.admin.createBatch();
    batch.collection(STORE).create(this.record(token, source.orderId, 'prepared', { actorId: actor.id, actorName: name(user), at: new Date(this.clock()).toISOString() }));
    for (const section of sections) batch.collection(STORE).create(this.record(key(`${token}:before:${section}`), source.orderId, 'before', { signature: snapshot.signatures[section], summary: snapshot.summaries[section] }));
    await batch.send(); return { token, orderId: source.orderId };
  }
  private async recipients(order: Data, actorId: string) {
    const [users, tags, confirmations, issues] = await Promise.all([
      this.admin.collection('users').getFullList({ fields: 'id,assigned_machines,name,nume_complet' }),
      this.admin.collection('global_tags').getFullList({ expand: 'linked_operators', requestKey: null }),
      this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:id} && fingerprint="production-readiness:state"', { id: order.id }) }),
      this.admin.collection('workflow_issues').getFullList({ filter: productionTaskId(String(order.id)) ? this.admin.filter('source_collection="calendar_entries" && source_record={:id} && state!="resolved"', {id:productionTaskId(String(order.id))}) : this.admin.filter('order_ref={:id} && state!="resolved"', { id: order.id }), fields: 'owner,reporter,watchers' }),
    ]);
    const result = new Set<string>(), plans = object(order.planificare_resurse);
    for (const tag of tags) {
      const machine = tag.tip === 'utilaj' && (ids(order.tags_utilaje).includes(tag.nume) || ids(order.tags_utilaje).includes(tag.id) || Object.keys(plans).some(k => tags.filter(t => t.tip === 'utilaj' && (k === t.nume || k.startsWith(t.nume+'_'))).sort((a,b) => b.nume.length-a.nume.length)[0]?.id === tag.id));
      if (machine) {
        for (const user of users) if (ids(user.assigned_machines).includes(tag.id)) result.add(user.id);
        const linked = tag.expand?.linked_operators;
        for (const operator of Array.isArray(linked) ? linked : linked ? [linked] : []) for (const id of ids(operator.user_associated)) result.add(id);
      }
      if (ids(order.tags_persoane).includes(tag.nume)) for (const id of ids(tag.user_associated)) result.add(id);
    }
    if (order.agent_vanzari_ref) { const agent = await this.admin.collection('agenti_vanzari').getOne(String(order.agent_vanzari_ref), { fields: 'user_account' }); ids(agent.user_account).forEach(id => result.add(id)); }
    for (const row of confirmations) { const id = object(row.cursor).actorId; if (typeof id === 'string') result.add(id); }
    for (const issue of issues) [...ids(issue.owner), ...ids(issue.reporter), ...ids(issue.watchers)].forEach(id => result.add(id));
    return [...result].filter(id => id !== actorId && users.some(u => u.id === id)).sort();
  }
  private async chunks(eventId: string) {
    const result = await this.admin.collection(STORE).getFullList({ filter: this.admin.filter('fingerprint={:f}', { f: fingerprint(`recipients:${eventId}`) }) });
    return result.flatMap(row => ids(object(row.cursor).ids));
  }
  private async deliver(head: RevisionHead) {
    const recipients = await this.chunks(head.id);
    for (let index = 0; index < recipients.length; index += 40) {
      const guard = key(`${head.id}:delivery:${index}`); if (await this.optional(guard)) continue;
      const batch = this.admin.createBatch();
      batch.collection(STORE).create(this.record(guard, head.orderId, 'delivery', { eventId: head.id }));
      for (const userId of recipients.slice(index, index+40)) {
        batch.collection(STORE).create(this.record(key(`${head.id}:ack:${userId}`), head.orderId, `waiting:${userId}`, { eventId: head.id, actorId: userId }));
        batch.collection('notificari').create({ id: key(`${head.id}:notice:${userId}`), user_id: userId, text: `${head.actorName} a modificat datele de producție pentru ${head.title}. Confirmă primirea modificărilor.`, link: `${productionTaskId(head.orderId) ? '/operator' : '/comenzi/'+head.orderId}?production_revision=${head.id}`, citit: false });
      }
      try { await batch.send(); } catch (e) { if (!await this.optional(guard)) throw e; }
    }
  }
  async finish(actor: Actor, token: string) {
    const prepared = await this.optional(token);
    if (!prepared || !['prepared','event','unchanged','alias'].some(t => prepared.fingerprint === fingerprint(t))) throw new WorkflowIssueError('Captură de modificare indisponibilă.', 404);
    const info = object(prepared.cursor);
    if (info.actorId !== actor.id) throw new WorkflowIssueError('Captura aparține altui utilizator.', 403);
    if (prepared.fingerprint === fingerprint('unchanged')) return { id: null };
    if (prepared.fingerprint === fingerprint('alias')) { const head = await this.head(String(info.eventId)); await this.deliver(head); return { id: head.id }; }
    if (prepared.fingerprint === fingerprint('event')) { await this.deliver(info as unknown as RevisionHead); return { id: token }; }
    const orderId = prepared.issue_key, snapshot = await this.snapshot(actor, orderId);
    if (info.fallback === true) return this.publish(actor, token, orderId, snapshot.order, sections.map(section => ({ section, before: 'Comparația anterioară nu a putut fi capturată. Verifică datele salvate.', after: snapshot.summaries[section] })), info, true, snapshot.stamp);
    const changes: RevisionDetail[] = [];
    for (const section of sections) { const before = object((await this.optional(key(`${token}:before:${section}`)))?.cursor); if (before.signature !== snapshot.signatures[section]) changes.push({ section, before: String(before.summary || 'Date anterioare indisponibile'), after: snapshot.summaries[section] }); }
    if (!changes.length) { await this.admin.collection(STORE).update(token, { fingerprint: fingerprint('unchanged') }); return { id: null }; }
    return this.publish(actor, token, orderId, snapshot.order, changes, info, false, snapshot.stamp);
  }
  private async publish(actor: Actor, token: string, orderId: string, order: Data, changes: RevisionDetail[], info: Data, incompleteBefore = false, stamp = token) {
    const transition = key(`transition:${orderId}:${actor.id}:${stamp}`), previous = await this.optional(transition);
    if (previous) { const eventId = String(object(previous.cursor).eventId); if (eventId !== token) await this.admin.collection(STORE).update(token, { fingerprint: fingerprint('alias'), cursor: { actorId: actor.id, eventId } }); await this.deliver(await this.head(eventId)); return { id: eventId }; }
    const recipients = await this.recipients(order, actor.id);
    const head: RevisionHead = { id: token, orderId, title: cut(`${order.ibee_id ? '#'+order.ibee_id+' · ' : ''}${order.titlu || ''}`, 200), actorId: actor.id, actorName: String(info.actorName), at: new Date(this.clock()).toISOString(), sections: changes.map(c => c.section), recipientCount: recipients.length, incompleteBefore };
    const batch = this.admin.createBatch(), guard = key(`${token}:published`);
    batch.collection(STORE).create(this.record(guard, orderId, 'publish-guard', {}));
    batch.collection(STORE).create(this.record(transition, orderId, 'transition', { eventId: token }));
    batch.collection(STORE).update(token, { fingerprint: fingerprint('event'), cursor: head });
    for (const change of changes) batch.collection(STORE).create(this.record(key(`${token}:change:${change.section}`), orderId, `detail:${token}`, change));
    for (let i = 0; i < recipients.length; i += 40) batch.collection(STORE).create(this.record(key(`${token}:recipients:${i}`), orderId, `recipients:${token}`, { ids: recipients.slice(i, i+40) }));
    try { await batch.send(); } catch (e) {
      if (!await this.optional(guard)) { const concurrent = await this.optional(transition); if (!concurrent) throw e; const eventId = String(object(concurrent.cursor).eventId); if (eventId !== token) await this.admin.collection(STORE).update(token, { fingerprint: fingerprint('alias'), cursor: { actorId: actor.id, eventId } }); await this.deliver(await this.head(eventId)); return { id: eventId }; }
    }
    await this.deliver(head); return { id: token };
  }
  async fallback(actor: Actor, body: Data) {
    const source = await this.source(actor, body); if (!source || !await this.planned(source.order)) return { id: null };
    const user = await this.editor(actor, false, source.order);
    const token = String(body.token || ''); if (!/^[a-z0-9]{15}$/.test(token)) throw new WorkflowIssueError('Identificator invalid.');
    if (await this.optional(token)) return this.finish(actor, token);
    const snapshot = await this.snapshot(actor, source.orderId, source.order);
    await this.admin.collection(STORE).create(this.record(token, source.orderId, 'prepared', { actorId: actor.id, actorName: name(user), fallback: true }));
    return this.publish(actor, token, source.orderId, source.order, sections.map(section => ({ section, before: 'Comparația anterioară nu a putut fi capturată. Verifică datele salvate.', after: snapshot.summaries[section] })), { actorName: name(user) }, true, snapshot.stamp);
  }
  private async head(eventId: string) { const record = await this.optional(eventId); if (!record || record.fingerprint !== fingerprint('event')) throw new WorkflowIssueError('Modificare indisponibilă.', 404); return object(record.cursor) as unknown as RevisionHead; }
  async detail(actor: Actor, eventId: string): Promise<ProductionRevision> {
    const head = await this.head(eventId), recipients = await this.chunks(eventId);
    const order = await loadProductionTarget(this.client(actor), head.orderId);
    if (head.actorId !== actor.id && !recipients.includes(actor.id)) await this.editor(actor, true, order);
    const [changes, users, acks] = await Promise.all([
      this.admin.collection(STORE).getFullList({ filter: this.admin.filter('fingerprint={:f}', { f: fingerprint(`detail:${eventId}`) }) }),
      this.admin.collection('users').getFullList({ fields: 'id,name,nume_complet' }),
      this.admin.collection(STORE).getFullList({ filter: this.admin.filter('fingerprint={:f}', { f: fingerprint(`ack:${eventId}`) }) }),
    ]);
    return { ...head, changes: changes.map(row => object(row.cursor) as unknown as RevisionDetail), canAcknowledge: recipients.includes(actor.id) && !acks.some(row => object(row.cursor).actorId === actor.id), recipients: recipients.map(id => ({ id, name: name(users.find(u => u.id === id) || { id }), acknowledgedAt: String(object(acks.find(row => object(row.cursor).actorId === id)?.cursor).at || '') })) };
  }
  async acknowledge(actor: Actor, eventId: string) {
    const detail = await this.detail(actor, eventId); if (!detail.recipients.some(r => r.id === actor.id)) throw new WorkflowIssueError('Nu ești destinatarul acestei notificări.', 403);
    const id = key(`${eventId}:ack:${actor.id}`); if ((await this.optional(id))?.fingerprint === fingerprint(`ack:${eventId}`)) return this.detail(actor, eventId);
    await this.deliver(detail);
    const batch = this.admin.createBatch();
    const guard = key(`${eventId}:ack-guard:${actor.id}`);
    batch.collection(STORE).create(this.record(guard, detail.orderId, 'ack-guard', {}));
    batch.collection(STORE).update(id, { fingerprint: fingerprint(`ack:${eventId}`), cursor: { actorId: actor.id, at: new Date(this.clock()).toISOString() } });
    const noticeId = key(`${eventId}:notice:${actor.id}`);
    // Acknowledgement is distinct from the bell's ordinary read flag.
    const notice = await this.admin.collection('notificari').getList(1, 1, { filter: this.admin.filter('id={:id}', { id: noticeId }) });
    if (notice.items.length) batch.collection('notificari').update(noticeId, { citit: true, link: `${productionTaskId(detail.orderId) ? '/operator' : '/comenzi/'+detail.orderId}?production_revision=${eventId}&production_revision_ack=1` });
    try { await batch.send(); } catch (e) { if (!await this.optional(guard)) throw e; }
    return this.detail(actor, eventId);
  }
  async pending(actor: Actor) {
    const notices = await this.admin.collection(STORE).getList(1, 50, { filter: this.admin.filter('fingerprint={:f}', { f: fingerprint(`waiting:${actor.id}`) }), sort: 'created' });
    const result: RevisionHead[] = [];
    for (const notice of notices.items) { const id = String(object(notice.cursor).eventId || ''); if (id) { try { const head = await this.head(id); await loadProductionTarget(this.client(actor),head.orderId); result.push(head); } catch (e) { if (![403,404].includes(Number((e as { status?: number }).status))) throw e; await this.admin.collection(STORE).update(notice.id, { fingerprint: fingerprint(`retired:${actor.id}`) }); } } }
    return result;
  }
  async describe(actor: Actor, id: string) {
    const order = await loadProductionTarget(this.client(actor),id); await this.editor(actor,true,order);
    return {id:order.id,titlu:order.titlu,client:order._productionTask?(order._linkedOrderId?'Task inițial al comenzii':'Task fără comandă'):order.client,ibee_id:order.ibee_id,manual_path:order.manual_path,path_nas_print:order.path_nas_print,descriere:[order.descriere,order.operator_details].filter(Boolean).join('\n\n'),linkedOrderId:order._linkedOrderId};
  }
  async history(actor: Actor, orderId: string) {
    const order = await loadProductionTarget(this.client(actor),orderId); await this.editor(actor, true, order);
    const records = await this.admin.collection(STORE).getList(1, 10, { filter: this.admin.filter('issue_key={:id} && fingerprint="production-revision:event"', { id: orderId }), sort: '-created' });
    return records.items.map(row => object(row.cursor) as unknown as RevisionHead);
  }
  async calendarStatus(actor: Actor, body: Data): Promise<CalendarProductionStatus[]> {
    const requested = [...new Set(ids(body.orderIds))];
    if (requested.length > 50 || requested.some(id => !productionTargetValid(id))) throw new WorkflowIssueError('Selectează maximum 50 de comenzi valide.');
    if (!requested.length) return [];
    let assignedOnly=false;
    try { await this.editor(actor, true); } catch(error) { if (!(error instanceof WorkflowIssueError) || error.status !== 403) throw error; assignedOnly=true; }
    const client = this.client(actor), filter = (field: string, values: string[]) => values.map(id => this.admin.filter(`${field}={:id}`, { id })).join(' || ');
    let orders = await loadProductionTargets(client, requested, calendarFields);
    if (assignedOnly) {
      const [user,tags]=await Promise.all([this.user(actor),this.admin.collection('global_tags').getFullList({expand:'linked_operators'})]);
      orders=orders.filter(order=>operatorOwnsProductionOrder(order,actor.id,user.assigned_machines,tags));
      if(!orders.length)throw new WorkflowIssueError('Nu ai acces la lucrările solicitate.',403);
    }
    if (!orders.length) return [];
    const orderIds = orders.map(order => String(order.id)), plainIds = orderIds.filter(id => !productionTaskId(id)), scope = filter('issue_key', orderIds);
    const [articles, versions, confirmations, revisions, waiting, entries] = await Promise.all([
      plainIds.length ? client.collection('estimari_articole').getFullList({ filter: filter('comanda_id', plainIds), fields: 'id,comanda_id,nume,tiraj,descriere', requestKey: null }) : [],
      plainIds.length ? client.collection('estimari').getFullList({ filter: `(${filter('articol_id.comanda_id', plainIds)}) && selectata=true`, fields: 'id,articol_id,descriere_tehnica,json_procese,json_materiale,json_ambalare', requestKey: null }) : [],
      this.admin.collection(STORE).getFullList({ filter: `(${scope}) && fingerprint="production-readiness:state"`, fields: 'issue_key,cursor', requestKey: null }),
      this.admin.collection(STORE).getFullList({ filter: `(${scope}) && fingerprint="production-revision:event"`, fields: 'issue_key,cursor', requestKey: null }),
      this.admin.collection(STORE).getFullList({ filter: `(${scope}) && fingerprint~"production-revision:waiting:"`, fields: 'issue_key,cursor', requestKey: null }),
      plainIds.length ? this.admin.collection('calendar_entries').getFullList({ filter: `(${filter('comanda', plainIds)}) && done!=true && day>="1900-01-01" && day<="9999-12-31"`, fields: 'comanda,day,done' }) : [],
    ]);
    // Index this request's data once, preserving record order and every historical revision.
    const articlesByOrder = groupBy(articles, article => article.comanda_id);
    const orderByArticle = new Map(articles.map(article => [article.id, article.comanda_id]));
    const versionsByOrder = groupBy(versions, version => orderByArticle.get(version.articol_id));
    const confirmationsByOrder = groupBy(confirmations, row => row.issue_key);
    const revisionsByOrder = groupBy(revisions, row => row.issue_key);
    const waitingByOrder = groupBy(waiting, row => row.issue_key);
    const activeOrders = new Set(entries.filter(activeCalendarEntry).map(entry => entry.comanda));
    return orders.map((order): CalendarProductionStatus => {
      const active = !terminalProductionOrder(order) && (activeMachinePlan(order.planificare_resurse) || activeOrders.has(order.id));
      try {
        const owned = articlesByOrder.get(order.id) || [], ownWaiting = waitingByOrder.get(order.id) || [];
        const current = Object.fromEntries((confirmationsByOrder.get(order.id) || []).map(row => { const event = object(row.cursor) as unknown as ConfirmationEvent; return [event.section,event]; }));
        const orderRevisions=(revisionsByOrder.get(order.id) || []).map(row=>object(row.cursor) as unknown as RevisionHead);
        const pendingForUser=new Set(ownWaiting.filter(row=>object(row.cursor).actorId===actor.id).map(row=>String(object(row.cursor).eventId)));
        const pendingRevisionId=orderRevisions.filter(row=>pendingForUser.has(row.id)).sort((a,b)=>a.at.localeCompare(b.at))[0]?.id;
        return {...calendarProductionStatus({ orderId: String(order.id), active, signatures: productionSignatures(order, owned, versionsByOrder.get(order.id) || []), confirmations: current, pendingReceipts: ownWaiting.length, revisions: orderRevisions }),pendingRevisionId};
      } catch { return { orderId: String(order.id), active, state: 'unknown', pendingReceipts: 0, outdated: [] }; }
    });
  }
}
