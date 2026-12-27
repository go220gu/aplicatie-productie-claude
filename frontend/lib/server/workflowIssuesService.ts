import PocketBase, { type RecordModel } from 'pocketbase';
import { createHash, randomBytes } from 'node:crypto';
import type { WorkflowIssue, IssueHistory } from '../workflowIssues';

const ISSUES = 'workflow_issues', COMMITS = 'workflow_issue_commits';
type Data = Record<string, unknown>;
type Source = RecordModel & { planificare_resurse?: Data; notes?: string; group_id?: string };
type Notice = { id: string; user_id: string; text: string; citit: boolean; link: string };
type Actor = { id: string; client?: PocketBase };
export class WorkflowIssueError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const text = (value: unknown, max = 4000) => String(value ?? '').trim().slice(0, max);
const ids = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && !!id))] : [];
const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 15);
// Date fields are stored with a space, not ISO's T; filters compare their text.
const pbDate = (value: string) => value.replace('T', ' ');
const identifier = () => randomBytes(12).toString('hex').slice(0, 15);
const fail = (message: string, status = 400): never => { throw new WorkflowIssueError(message, status); };
const status = (error: unknown) => Number(object(error).status);
function due(value: unknown) {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : fail('Termenul de preluare nu este valid.');
}
const activeProblem = (plan: Data) => plan.problem_active === true || plan.status === 'problem';
function metadata(source: Source): Data { try { return object(JSON.parse(source.notes || '{}')); } catch { return {}; } }
function parts(collection: string, source: Source): Data {
  return collection === 'comenzi' ? object(source.planificare_resurse) : source.group_id?.startsWith('machine-task:') ? { task: object(metadata(source).plan) } : {};
}
function rawIssue(issue: WorkflowIssue): Data {
  const keys = ['title', 'description', 'category', 'severity', 'state', 'owner', 'reporter', 'watchers', 'escalate_to', 'response_due', 'taken_at', 'resolved_at', 'escalated_at', 'order_ref', 'source_collection', 'source_record', 'source_key', 'source_ref', 'resolution', 'revision', 'history'];
  return Object.fromEntries(keys.filter(key => key in issue).map(key => [key, (issue as unknown as Data)[key]]));
}

/** Uses PocketBase's ordinary batch API; no custom PocketBase routes or SQL. */
export class WorkflowIssuesService {
  constructor(private admin: PocketBase, private clock = () => Date.now()) {}
  private now() { return new Date(this.clock()).toISOString(); }
  private async syncStep<T>(step: string, operation: () => Promise<T>): Promise<T> {
    try { return await operation(); }
    catch (error) {
      const validation: string[] = [];
      const inspect = (value: unknown, path = '') => { for (const [key, child] of Object.entries(object(value))) { if (key === 'code' && typeof child === 'string') validation.push(`${path}: ${child}`); else if (child && typeof child === 'object') inspect(child, path ? `${path}.${key}` : key); } };
      inspect(object(object(error).response).data);
      console.error('Workflow sync failed', { step, status: status(error), validation });
      throw new WorkflowIssueError(`Sincronizarea s-a oprit la „${step}” (PocketBase ${status(error) || 'conexiune'}).${validation.length ? ' Câmpuri: '+validation.join('; ')+'.' : ''} Nu este cauzată de lipsa problemelor pe departamente.`, 503);
    }
  }
  async health() {
    const [settings, , commits] = await Promise.all([this.admin.settings.getAll(), this.admin.collections.getOne(ISSUES), this.admin.collections.getOne(COMMITS)]);
    const missing = ['kind', 'issue_key', 'revision', 'cursor', 'fingerprint'].filter(name => !commits.fields.some(field => field.name === name));
    if (missing.length) fail(`Colecția workflow_issue_commits este incompletă după import. Lipsesc câmpurile: ${missing.join(', ')}. Schema trebuie completată, fără ștergerea înregistrărilor existente.`, 503);
    if (!settings.batch?.enabled || Number(settings.batch.maxRequests) < 120) fail('Activează Batch API în PocketBase și setează maximum requests la cel puțin 120.', 503);
    return { version: 2, backend: 'vercel', schedulerConfigured: !!process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 32 };
  }
  private async optional<T>(collection: string, id: string): Promise<T | null> {
    try { return await this.admin.collection(collection).getOne(id) as T; }
    catch (error) { if (status(error) === 404) return null; throw error; }
  }
  private async validatePeople(values: string[]) {
    if (values.length > 99) fail('Poți informa cel mult 99 de colegi.');
    await Promise.all(values.map(id => this.admin.collection('users').getOne(id, { fields: 'id' }).catch(() => fail('Unul dintre utilizatorii aleși nu mai este disponibil.'))));
  }
  private event(issue: WorkflowIssue, actor: string, action: string, details = '') {
    issue.history = [...(Array.isArray(issue.history) ? issue.history : []), { id: identifier(), at: this.now(), actor, action, details } satisfies IssueHistory];
  }
  private notices(issue: WorkflowIssue, action: string, actor: string, extra: string[] = [], critical: string[] = []): Notice[] {
    const recipients = ids([issue.owner, issue.reporter, ...(issue.watchers || []), ...(issue.escalated_at ? [issue.escalate_to] : []), ...extra]).filter(id => id !== actor);
    return recipients.map(user => ({ id: hash(`${issue.id}:${issue.revision}:${user}`), user_id: user, text: `${issue.title} — ${action}`, citit: false, link: `/probleme?issue=${issue.id}${critical.includes(user) ? '&workflow_alert=critical&workflow_review=required' : ''}` }));
  }
  private async commit(issue: WorkflowIssue, expected: number, notices: Notice[], source?: { collection: string; id: string; data: Data }, fingerprint?: string) {
    const batch = this.admin.createBatch();
    // A unique append-only revision record is the transaction's first write.
    // Two Vercel instances cannot both commit the same old issue revision.
    const guard = hash(`revision:${issue.id}:${expected}`);
    batch.collection(COMMITS).create({ id: guard, kind: 'revision', issue_key: issue.id, revision: expected, fingerprint: fingerprint || '' });
    if (source) batch.collection(source.collection).update(source.id, source.data);
    const data = rawIssue(issue);
    if (!expected) batch.collection(ISSUES).create({ ...data, id: issue.id });
    else batch.collection(ISSUES).update(issue.id, data);
    // A notification failure rolls the ENTIRE batch back. No half-saved issue.
    for (const notice of notices) batch.collection('notificari').create(notice);
    try { await batch.send(); }
    catch (error) {
      if (await this.optional(COMMITS, guard)) fail('Problema a fost modificată de alt coleg. Reîncarcă înainte de a continua.', 409);
      if (status(error) === 403) fail('Batch API nu este activ sau nu este configurat corect în PocketBase.', 503);
      throw error;
    }
    return this.admin.collection(ISSUES).getOne<WorkflowIssue>(issue.id);
  }
  async create(actor: Actor, body: Data) {
    const id = text(body.id, 30); if (!/^[a-z0-9]{15}$/.test(id)) fail('Identificator invalid.');
    const normalized = { title: text(body.title, 180), description: text(body.description), owner: text(body.owner, 30), order_ref: text(body.order_ref, 30), watchers: ids(body.watchers).sort(), escalate_to: text(body.escalate_to, 30), response_due: body.asap === true ? '' : due(body.response_due), category: ['material', 'files', 'graphics', 'technical', 'schedule', 'other'].includes(String(body.category)) ? String(body.category) : 'other', severity: body.severity === 'critical' ? 'critical' as const : 'normal' as const };
    const fingerprint = createHash('sha256').update(JSON.stringify({ ...normalized, asap: body.asap === true })).digest('hex');
    const recover = async () => {
      const existing = await this.optional<WorkflowIssue>(ISSUES, id);
      if (!existing) return null;
      // Recovery metadata lives in the private commits collection, not in public issue records.
      const guard = await this.optional<RecordModel>(COMMITS, hash(`revision:${id}:0`));
      if (existing.reporter !== actor.id || existing.source_ref || guard?.fingerprint !== fingerprint) fail('Identificator deja folosit sau raportare deja creată cu alte date. Reîncarcă lista.', 409);
      return existing;
    };
    const recovered = await recover(); if (recovered) return recovered;
    if (!normalized.title || !normalized.owner) fail('Completează titlul și responsabilul.');
    await this.validatePeople(ids([normalized.owner, normalized.escalate_to, ...normalized.watchers]));
    if (normalized.order_ref) {
      const viewer = actor.client || fail('Accesul la comandă nu poate fi verificat.', 403);
      await viewer.collection('comenzi').getOne(normalized.order_ref, { fields: 'id' }).catch(() => fail('Nu ai acces la această comandă.', 403));
    }
    const issue = { id, ...normalized, reporter: actor.id, state: 'new', revision: 1, history: [], source_ref: '', source_collection: '', source_record: '', source_key: '', resolution: '', resolved_at: '', taken_at: '', escalated_at: '' } as WorkflowIssue;
    this.event(issue, actor.id, 'Raportată');
    issue.history.at(-1)!.deadline_mode = body.asap === true ? 'asap' : 'date';
    if (body.asap === true) issue.response_due = this.now();
    let context = '';
    if (issue.order_ref) { const order = await this.admin.collection('comenzi').getOne(issue.order_ref, { fields: 'titlu,ibee_id,numar' }); context = `A apărut o problemă la comanda ${order.ibee_id ? '#'+order.ibee_id+' · ' : ''}${order.titlu || ''}`; }
    const recipients = ids([issue.owner, ...issue.watchers]);
    try { return await this.commit(issue, 0, this.notices(issue, context || 'Problemă nouă', actor.id, [], recipients), undefined, fingerprint); }
    catch (error) { const saved = await recover(); if (saved) return saved; throw error; }
  }
  private async sourceChange(issue: WorkflowIssue, reopen: boolean) {
    if (!issue.source_collection || !['comenzi', 'calendar_entries'].includes(issue.source_collection)) return;
    // Fetch the source immediately before the batch and preserve unrelated operations/metadata.
    const source = await this.optional<Source>(issue.source_collection, issue.source_record);
    if (!source) { if (reopen) fail('Operația sursă nu mai există.'); return; }
    const plans = parts(issue.source_collection, source), old = object(plans[issue.source_key]);
    if (!Object.keys(old).length) { if (reopen) fail('Operația sursă nu mai există.'); return; }
    const next = reopen ? { ...old, problem_active: true, problem_desc: issue.description, status: old.status === 'finished' ? 'finished' : 'problem' } : { ...old, problem_active: false, problem_desc: '', pending_problem_alert: null, status: old.status === 'problem' ? 'paused' : old.status || 'idle' };
    plans[issue.source_key] = next;
    return { collection: issue.source_collection, id: source.id, data: issue.source_collection === 'comenzi' ? { planificare_resurse: plans } : { notes: JSON.stringify({ ...metadata(source), plan: next }) } };
  }
  async action(actor: Actor, id: string, body: Data) {
    const issue = await this.admin.collection(ISSUES).getOne<WorkflowIssue>(id), expected = issue.revision;
    if (!Number.isInteger(body.revision) || body.revision !== expected) fail('Problema a fost modificată de alt coleg. Reîncarcă înainte de a continua.', 409);
    const manages = [issue.owner, issue.reporter, issue.escalate_to].includes(actor.id);
    let label = '', note = '', extra: string[] = [], critical: string[] = [], source;
    if (body.action === 'claim') {
      if (issue.state === 'resolved') fail('Problema este deja rezolvată.');
      if (issue.owner && issue.owner !== actor.id) fail('Problema are deja un responsabil. Cere-i reasignarea.', 403);
      issue.owner = actor.id; issue.state = 'claimed'; issue.taken_at = this.now(); label = 'Problemă preluată';
    } else if (body.action === 'assign') {
      if (!manages && issue.owner) fail('Nu ai drept de reasignare.', 403);
      if (issue.state === 'resolved') fail('Redeschide problema înainte de reasignare.');
      const owner = text(body.owner, 30), coordinator = body.escalate_to === undefined ? issue.escalate_to : text(body.escalate_to, 30);
      if (!owner) fail('Alege un responsabil.'); await this.validatePeople(ids([owner, coordinator]));
      extra = ids([issue.owner, issue.escalated_at ? issue.escalate_to : '']);
      issue.owner = owner; issue.escalate_to = coordinator; issue.state = 'new'; issue.taken_at = ''; issue.escalated_at = ''; issue.response_due = body.asap === true ? this.now() : due(body.response_due);
      label = 'Responsabil modificat'; critical = issue.severity === 'critical' ? [owner] : [];
    } else if (body.action === 'quick_resolve') {
      if (issue.state === 'resolved') fail('Problema este deja rezolvată.', 409);
      const orderId = text(body.order_ref, 30), taskId = text(body.source_record, 30);
      if (orderId ? issue.order_ref !== orderId : !taskId || issue.source_collection !== 'calendar_entries' || issue.source_record !== taskId) fail('Problema nu este asociată acestei comenzi sau acestui task.', 403);
      const client = actor.client;
      if (!client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
      await client.collection(orderId ? 'comenzi' : 'calendar_entries').getOne(orderId || taskId, { fields: 'id' });
      if (issue.owner !== actor.id && body.confirm_other_owner !== true) fail('Nu tu erai responsabil pentru această problemă. Confirmă explicit închiderea.', 403);
      note = issue.owner === actor.id ? 'Rezolvată de responsabil din meniul contextual.' : `Închidere confirmată explicit de un alt coleg decât responsabilul. Responsabil la închidere: ${issue.owner || 'neasignat'}. Utilizator care a confirmat: ${actor.id}.`;
      issue.state = 'resolved'; issue.resolution = note; issue.resolved_at = this.now(); label = 'Problemă rezolvată';
      source = await this.sourceChange(issue, false);
    } else if (body.action === 'resolve') {
      if (!manages) fail('Nu ai drept de rezolvare.', 403);
      if (issue.state === 'resolved') fail('Problema este deja rezolvată.');
      note = text(body.resolution); if (!note) fail('Descrie cum a fost rezolvată problema.');
      issue.state = 'resolved'; issue.resolution = note; issue.resolved_at = this.now(); label = 'Problemă rezolvată';
      source = await this.sourceChange(issue, false);
    } else if (body.action === 'reopen') {
      if (!manages) fail('Nu ai drept de redeschidere.', 403);
      if (issue.state !== 'resolved') fail('Doar o problemă rezolvată poate fi redeschisă.');
      if (issue.source_ref) {
        const newer = await this.admin.collection(ISSUES).getList(1, 1, { filter: this.admin.filter('source_ref={:ref} && state!="resolved" && id!={:id}', { ref: issue.source_ref, id: issue.id }), fields: 'id' });
        if (newer.items.length) fail('Există deja o problemă activă pentru această operație. Folosește problema nouă din listă.', 409);
      }
      issue.state = 'new'; issue.resolved_at = ''; issue.resolution = ''; issue.taken_at = ''; issue.escalated_at = ''; issue.response_due = body.asap === true ? this.now() : due(body.response_due); label = 'Problemă redeschisă';
      source = await this.sourceChange(issue, true);
    } else if (body.action === 'comment') {
      note = text(body.text); if (!note) fail('Completează mesajul.'); label = 'Mesaj la problemă';
    } else if (body.action === 'escalate') {
      if (!manages && !(issue.watchers || []).includes(actor.id)) fail('Doar persoanele implicate pot escalada problema.', 403);
      if (issue.state === 'resolved' || !issue.escalate_to) fail('Problema este rezolvată sau nu are coordonator.');
      issue.escalated_at = this.now(); label = 'Problemă escaladată'; critical = [issue.escalate_to, issue.owner]; extra = [issue.escalate_to];
    } else fail('Acțiune necunoscută.');
    issue.revision++; this.event(issue, actor.id, label, note);
    if (body.action === 'assign' || body.action === 'reopen') issue.history.at(-1)!.deadline_mode = body.asap === true ? 'asap' : 'date';
    return this.commit(issue, expected, this.notices(issue, label, actor.id, extra, critical), source);
  }
  async recipientGroups(actor: Actor) {
    const record = await this.optional<RecordModel>(COMMITS, hash(`recipient-groups:${actor.id}`));
    const groupIds = ids(object(record?.cursor).ids);
    const records = await Promise.all(groupIds.map(id => this.optional<RecordModel>(COMMITS, hash(`recipient-group:${actor.id}:${id}`))));
    const groups = records.flatMap((group, index) => group ? [{ id: groupIds[index], name: String(object(group.cursor).name || ''), members: ids(object(group.cursor).members) }] : []);
    return { groups, revision: Number(record?.revision) || 0 };
  }
  private async canDeleteAny(actor: Actor) {
    const user = await this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri' });
    const roles = ids(user.roluri);
    if (user.username === 'admin' || roles.includes('admin')) return true;
    if (!roles.length) return false;
    const permissions = await this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
    return permissions.some(row => (roles.includes(row.role_id) || roles.includes(row.role_name)) && object(row.permissions).zona_admin === 'edit');
  }
  private retireNotice(notice: RecordModel) {
    return { citit: true, link: '/probleme', text: `${notice.text || 'Notificare problemă'}\n(Problema a fost ștearsă.)` };
  }
  private async retireDeletedNotices(id: string) {
    for (let page = 0; page < 10; page++) {
      const records = await this.admin.collection('notificari').getList(1, 100, { filter: this.admin.filter('link~{:link}', { link: `/probleme?issue=${id}` }), skipTotal: true });
      if (!records.items.length) break;
      const batch = this.admin.createBatch(); records.items.forEach(notice => batch.collection('notificari').update(notice.id, this.retireNotice(notice))); await batch.send();
      if (records.items.length < 100) break;
    }
  }
  async remove(actor: Actor, id: string, body: Data) {
    const issue = await this.admin.collection(ISSUES).getOne<WorkflowIssue>(id), expected = issue.revision;
    if (body.revision !== expected || !Number.isInteger(body.revision)) fail('Problema a fost modificată de alt coleg. Reîncarcă înainte de ștergere.', 409);
    if (![issue.owner, issue.reporter, issue.escalate_to].includes(actor.id) && !await this.canDeleteAny(actor)) fail('Doar autorul, responsabilul, coordonatorul sau un administrator poate șterge problema.', 403);
    const source = issue.state !== 'resolved' ? await this.sourceChange(issue, false) : undefined;
    const notices = await this.admin.collection('notificari').getList(1, 100, { filter: this.admin.filter('link~{:link}', { link: `/probleme?issue=${id}` }), skipTotal: true });
    const guard = hash(`revision:${id}:${expected}`), batch = this.admin.createBatch();
    batch.collection(COMMITS).create({ id: guard, kind: 'revision', issue_key: id, revision: expected, cursor: { deleted: true, actor: actor.id, at: this.now(), title: issue.title } });
    if (source) batch.collection(source.collection).update(source.id, source.data);
    notices.items.forEach(notice => batch.collection('notificari').update(notice.id, this.retireNotice(notice)));
    batch.collection(ISSUES).delete(id);
    try { await batch.send(); }
    catch (error) { if (await this.optional(COMMITS, guard)) fail('Problema a fost modificată de alt coleg. Reîncarcă înainte de ștergere.', 409); throw error; }
    // First notifications and source are handled atomically. Old high-volume
    // histories are retired in bounded batches; pendingReviews also repairs orphans.
    try { await this.retireDeletedNotices(id); }
    catch { console.error('Deleted workflow issue has notifications awaiting cleanup', { issue: id }); }
    return { id, deleted: true };
  }
  async saveRecipientGroup(actor: Actor, body: Data) {
    const current = await this.recipientGroups(actor);
    if (body.revision !== current.revision) fail('Grupurile au fost modificate în altă fereastră. Reîncarcă grupurile și reîncearcă.', 409);
    const groups = current.groups.map(object), id = text(body.id, 30) || identifier();
    if (body.action === 'delete') {
      if (!groups.some(group => group.id === id)) fail('Grupul nu mai există.', 404);
    } else {
      const name = text(body.name, 40), members = ids(body.members);
      if (!name || !members.length) fail('Completează numele grupului și selectează cel puțin un coleg.');
      if (groups.some(group => group.id !== id && String(group.name).toLocaleLowerCase() === name.toLocaleLowerCase())) fail('Există deja un grup cu acest nume.');
      await this.validatePeople(members);
      if (!groups.some(group => group.id === id) && groups.length >= 40) fail('Poți păstra maximum 40 de grupuri.');
      const index = groups.findIndex(group => group.id === id); const next = { id, name, members };
      if (index < 0) groups.push(next); else groups[index] = next;
    }
    const next = groups.filter(group => body.action !== 'delete' || group.id !== id), recordId = hash(`recipient-groups:${actor.id}`);
    const batch = this.admin.createBatch(), guard = hash(`recipient-groups:${actor.id}:${current.revision}`);
    batch.collection(COMMITS).create({ id: guard, kind: 'revision', issue_key: `groups:${actor.id}`, revision: current.revision });
    const data = { kind: 'cursor', issue_key: `groups:${actor.id}`, revision: current.revision + 1, cursor: { ids: next.map(group => group.id) } };
    if (current.revision) batch.collection(COMMITS).update(recordId, data); else batch.collection(COMMITS).create({ ...data, id: recordId });
    const groupId = hash(`recipient-group:${actor.id}:${id}`);
    if (body.action === 'delete') batch.collection(COMMITS).delete(groupId);
    else {
      const group = next.find(group => group.id === id)!;
      const payload = { kind: 'cursor', issue_key: `group:${actor.id}`, cursor: { name: group.name, members: group.members } };
      if (current.groups.some(group => group.id === id)) batch.collection(COMMITS).update(groupId, payload); else batch.collection(COMMITS).create({ ...payload, id: groupId });
    }
    try { await batch.send(); } catch (error) { if (await this.optional(COMMITS, guard)) fail('Grupurile au fost modificate în altă fereastră. Reîncarcă grupurile.', 409); throw error; }
    return { groups: next, revision: current.revision + 1 };
  }
  async pendingReviews(actor: Actor) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const notices = (await this.admin.collection('notificari').getList(1, 100, { filter: this.admin.filter('user_id={:user} && link~"/probleme?issue=" && link~"workflow_alert=critical" && link!~"workflow_reviewed=1" && (citit=false || link~"workflow_review=required")', { user: actor.id }), sort: 'created', fields: 'id,user_id,text,link,citit', skipTotal: true })).items;
      if (!notices.length) return [];
      const issueIds = ids(notices.map(notice => new URL(String(notice.link), 'https://local.invalid').searchParams.get('issue')));
      const issues = issueIds.length ? await this.admin.collection(ISSUES).getFullList({ filter: issueIds.map(id => this.admin.filter('id={:id}', { id })).join(' || '), fields: 'id' }) : [];
      const existing = new Set(issues.map(issue => issue.id));
      const valid = notices.filter(notice => existing.has(new URL(String(notice.link), 'https://local.invalid').searchParams.get('issue') || ''));
      const orphaned = notices.filter(notice => !valid.includes(notice));
      if (orphaned.length) { const batch = this.admin.createBatch(); orphaned.forEach(notice => batch.collection('notificari').update(notice.id, this.retireNotice(notice))); await batch.send(); }
      if (valid.length || notices.length < 100) return valid;
    }
    return [];
  }
  async review(actor: Actor, body: Data) {
    const issue = await this.admin.collection(ISSUES).getOne<WorkflowIssue>(String(body.issue));
    if (body.revision !== issue.revision) fail('Problema are o actualizare nouă. Citește detaliile actualizate înainte de verificare.', 409);
    const noticeIds = ids(body.notifications); if (!noticeIds.length || noticeIds.length > 100) fail('Alege notificările problemei.');
    const batch = this.admin.createBatch();
    for (const id of noticeIds) {
      const notice = await this.admin.collection('notificari').getOne(id);
      const link = new URL(String(notice.link), 'https://local.invalid');
      if (notice.user_id !== actor.id || link.pathname !== '/probleme' || link.searchParams.get('issue') !== issue.id) fail('Nu ai acces la această notificare.', 403);
      link.searchParams.set('workflow_reviewed', '1');
      batch.collection('notificari').update(id, { citit: true, link: link.pathname + link.search });
    }
    await batch.send(); return { ok: true };
  }
  async receipts(id: string) {
    await this.admin.collection(ISSUES).getOne(id, { fields: 'id' });
    const filter = this.admin.filter('link ~ {:link}', { link: `/probleme?issue=${id}` });
    const [all, read] = await Promise.all([this.admin.collection('notificari').getList(1, 1, { filter, fields: 'id' }), this.admin.collection('notificari').getList(1, 1, { filter: `${filter} && ((link~"workflow_alert=critical" && link~"workflow_reviewed=1") || (link!~"workflow_alert=critical" && citit=true))`, fields: 'id' })]);
    return { sent: all.totalItems, confirmed: read.totalItems };
  }
  async syncSource(collection: string, id: string, provided?: Source) {
    if (!['comenzi', 'calendar_entries'].includes(collection)) fail('Sursă invalidă.');
    const source = provided || await this.optional<Source>(collection, id); if (!source) return;
    const plans = parts(collection, source);
    const existing = await this.admin.collection(ISSUES).getFullList<WorkflowIssue>({ filter: this.admin.filter('source_collection={:c} && source_record={:id} && state!="resolved"', { c: collection, id }) });
    for (const issue of existing) {
      const plan = object(plans[issue.source_key]); if (!Object.keys(plan).length) continue;
      const description = text(plan.problem_desc) || 'Problemă semnalată pe departament.';
      const expected = issue.revision;
      if (!activeProblem(plan)) {
        issue.state = 'resolved'; issue.resolution = 'Rezolvată din interfața departamentului.'; issue.resolved_at = this.now(); issue.revision++; this.event(issue, '', 'Rezolvată pe departament');
        await this.commit(issue, expected, this.notices(issue, 'Problemă rezolvată pe departament', '')).catch(error => { if (status(error) !== 409) throw error; });
      } else if (description !== issue.description) {
        issue.description = description; issue.revision++; this.event(issue, '', 'Detalii actualizate pe departament', description);
        await this.commit(issue, expected, []).catch(error => { if (status(error) !== 409) throw error; });
      }
    }
    for (const [key, value] of Object.entries(plans)) {
      const plan = object(value); if (!activeProblem(plan) || existing.some(issue => issue.source_key === key)) continue;
      const settings = await this.admin.collection('app_settings').getList(1, 1, { fields: 'comenzi_defaults' });
      const configured = ids(object(object(settings.items[0]?.comenzi_defaults).operator_alerts).recipient_user_ids);
      const available = await this.admin.collection('users').getFullList({ fields: 'id' });
      const recipients = configured.filter(id => available.some(user => user.id === id)), reporter = text(object(plan.pending_problem_alert).senderId, 30);
      const issue = { id: identifier(), title: `Problemă departament · ${text(collection === 'comenzi' ? source.titlu : source.text, 150) || id}`, description: text(plan.problem_desc) || 'Problemă semnalată pe departament.', state: 'new', severity: 'critical', category: 'technical', owner: recipients[0] || '', reporter: available.some(user => user.id === reporter) ? reporter : '', watchers: recipients, order_ref: collection === 'comenzi' ? id : '', source_collection: collection, source_record: id, source_key: key, source_ref: `${collection}:${id}:${key}`, revision: 1, history: [], escalate_to: '', response_due: '', resolution: '', taken_at: '', resolved_at: '', escalated_at: '' } as WorkflowIssue;
      this.event(issue, issue.reporter, 'Raportată pe departament');
      try { await this.commit(issue, 0, []); }
      catch (error) { // The partial unique source index also protects two concurrent scanners.
        const found = await this.admin.collection(ISSUES).getList(1, 1, { filter: this.admin.filter('source_ref={:ref} && state!="resolved"', { ref: issue.source_ref }), fields: 'id' });
        if (!found.items.length) throw error;
      }
    }
  }
  async maintenance(force = false) {
    const lease = hash(`maintenance:${Math.floor(this.clock() / 60000)}`);
    if (!force) {
      try { await this.admin.collection(COMMITS).create({ id: lease, kind: 'maintenance', revision: Math.floor(this.clock() / 60000) }); }
      catch (error) { if (await this.optional(COMMITS, lease)) return { skipped: true, scanned: 0 }; throw error; }
    }
    const deadline = this.clock() + 15000; let scanned = 0;
    const cursorId = hash('workflow-issue-source-cursor'), saved = await this.optional<RecordModel>(COMMITS, cursorId);
    const cursor = object(saved?.cursor); let openAfter = text(cursor.openAfter, 30);
    const overdue = await this.syncStep('verificarea termenelor', () => this.admin.collection(ISSUES).getList<WorkflowIssue>(1, 30, { filter: this.admin.filter('state="new" && response_due!="" && response_due<={:at} && escalated_at="" && escalate_to!=""', { at: pbDate(this.now()) }), sort: 'response_due', skipTotal: true }));
    for (const issue of overdue.items) {
      if (this.clock() > deadline) break;
      const expected = issue.revision; issue.escalated_at = this.now(); issue.revision++; this.event(issue, '', 'Escaladată automat');
      await this.syncStep('trimiterea escaladării', () => this.commit(issue, expected, this.notices(issue, 'Termen de preluare depășit', '', [issue.escalate_to], [issue.escalate_to, issue.owner])).catch(error => { if (status(error) !== 409) throw error; }));
    }
    // First refresh sources with open issues, including completed/delivered orders.
    const open = await this.syncStep('citirea problemelor active', () => this.admin.collection(ISSUES).getList<WorkflowIssue>(1, 100, { filter: `state!="resolved" && source_ref!="" && ${this.admin.filter('id>{:id}', { id: openAfter })}`, sort: 'id', skipTotal: true }));
    const seen = new Set<string>();
    let openFinished = true;
    for (const issue of open.items) {
      if (this.clock() > deadline) { openFinished = false; break; }
      if (!seen.has(`${issue.source_collection}:${issue.source_record}`)) {
        seen.add(`${issue.source_collection}:${issue.source_record}`); await this.syncStep('actualizarea problemei departamentului', () => this.syncSource(issue.source_collection, issue.source_record)); scanned++;
      }
      openAfter = issue.id;
    }
    if (openFinished && open.items.length < 100) openAfter = '';
    // Persistent keyset cursor prevents repeatedly scanning only the first page.
    let collection = cursor.collection === 'calendar_entries' ? 'calendar_entries' : 'comenzi', after = text(cursor.after, 30);
    for (let section = 0; section < 2 && this.clock() <= deadline; section++) {
      const filter = `${collection === 'comenzi' ? 'status!="livrat" && status!="anulata"' : 'group_id~"machine-task:"'} && ${this.admin.filter('id>{:id}', { id: after })}`;
      const sources = await this.syncStep(`citirea ${collection}`, () => this.admin.collection(collection).getList<Source>(1, 100, { filter, sort: 'id', skipTotal: true, fields: collection === 'comenzi' ? 'id,titlu,planificare_resurse' : 'id,group_id,text,notes' }));
      let finished = true;
      for (const source of sources.items) {
        if (this.clock() > deadline) { finished = false; break; }
        if (!seen.has(`${collection}:${source.id}`)) {
          if (Object.values(parts(collection, source)).some(plan => activeProblem(object(plan)))) await this.syncStep(`problemele din ${collection}`, () => this.syncSource(collection, source.id, source));
          scanned++;
        }
        after = source.id;
      }
      if (finished && sources.items.length < 100) { collection = collection === 'comenzi' ? 'calendar_entries' : 'comenzi'; after = ''; }
      else break;
    }
    await this.syncStep('salvarea poziției de sincronizare', async () => {
      if (saved) await this.admin.collection(COMMITS).update(cursorId, { kind: 'cursor', cursor: { collection, after, openAfter } });
      else { try { await this.admin.collection(COMMITS).create({ id: cursorId, kind: 'cursor', cursor: { collection, after, openAfter } }); } catch (error) { if (!await this.optional(COMMITS, cursorId)) throw error; } }
    });
    // Only short-lived maintenance leases expire. Revision guards are retained.
    const old = await this.syncStep('citirea verificărilor vechi', () => this.admin.collection(COMMITS).getList(1, 50, { filter: this.admin.filter('kind="maintenance" && revision<{:cutoff}', { cutoff: Math.floor(this.clock() / 60000) - 7 * 1440 }), fields: 'id', skipTotal: true }));
    if (old.items.length) { const batch = this.admin.createBatch(); old.items.forEach(record => batch.collection(COMMITS).delete(record.id)); await this.syncStep('curățarea verificărilor vechi', () => batch.send()); }
    return { scanned, pending: !!after || !!openAfter, skipped: false };
  }
}
