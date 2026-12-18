import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { workflowServerAccess } from './workflowIssuesHttp';
import { procurementListSignature } from '../aprovizionareMerge';

const STORE = 'workflow_issue_commits';
const key = (s: string) => createHash('sha256').update('procurement-list:' + s).digest('hex').slice(0, 15);
const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const rows = (v: unknown): unknown[] => { if (v == null || v === '') return []; const result = typeof v === 'string' ? JSON.parse(v) : v; if (!Array.isArray(result)) throw new WorkflowIssueError('Lista de materiale este invalidă.'); return result; };
async function optional(admin: PocketBase, id: string) { try { return await admin.collection(STORE).getOne(id, { requestKey: null }); } catch (e) { if (Number((e as { status?: number }).status) === 404) return null; throw e; } }
export async function saveProcurementList(admin: PocketBase, actor: { id: string; client?: PocketBase }, input: Record<string, unknown>) {
  const orderId = String(input.comandaId || '');
  if (!/^[a-z0-9]{15}$/.test(orderId) || !actor.client) throw new WorkflowIssueError('Comandă sau sesiune invalidă.', 400);
  if (!Array.isArray(input.baseRows) || !Array.isArray(input.rows)) throw new WorkflowIssueError('Reîncarcă formularul pentru a activa salvarea protejată.');
  const desired = input.rows, base = input.baseRows;
  if ([base, desired].some(list => list.length > 2000 || new Set(list.map(row => object(row).id)).size !== list.length || list.some(row => typeof object(row).id !== 'string' || !String(object(row).id).length || String(object(row).id).length > 100))) throw new WorkflowIssueError('Lista conține rânduri fără identificator sau duplicate.');
  const user = await admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,nume_complet,name,email', requestKey: null });
  const permissions = await admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions', requestKey: null });
  const roles = Array.isArray(user.roluri) ? user.roluri : [];
  const isAdminName = (v: unknown) => ['admin', 'administrator'].includes(String(v).trim().toLowerCase());
  const canEdit = user.username === 'admin' || roles.some(isAdminName) || permissions.some(p => (roles.includes(p.role_id) || roles.includes(p.role_name)) && (isAdminName(p.role_name) || object(p.permissions).aprovizionare === 'edit' || object(p.permissions).fise_comanda === 'edit'));
  if (!canEdit) throw new WorkflowIssueError('Nu ai drept de editare a aprovizionării.', 403);
  // Read the revision first: all protected writers contend for the same unique guard.
  const headId = key('head:' + orderId), head = await optional(admin, headId), revision = Number(head?.revision || 0);
  const order = await actor.client.collection('comenzi').getOne(orderId, { fields: 'id,necesar_aprovizionare,necesar_aprovizionare_meta', requestKey: null });
  const remote = rows(order.necesar_aprovizionare);
  const conflict = () => ({ conflict: true as const, rows: remote, meta: order.necesar_aprovizionare_meta || null });
  const equalsRemote = procurementListSignature(desired) === procurementListSignature(remote);
  if (!equalsRemote && procurementListSignature(base) !== procurementListSignature(remote)) return conflict();
  if (equalsRemote) return { rows: remote, meta: order.necesar_aprovizionare_meta || null, changed: false };
  const meta = { la: new Date().toISOString(), de: actor.id, nume: String(user.nume_complet || user.name || user.email || 'Utilizator') };
  const batch = admin.createBatch();
  batch.collection(STORE).create({ id: key(`guard:${orderId}:${revision}`), kind: 'revision', issue_key: orderId, fingerprint: 'procurement-list:guard', revision });
  batch.collection(STORE).upsert({ id: headId, kind: 'revision', issue_key: orderId, fingerprint: 'procurement-list:head', revision: revision + 1, cursor: { actorId: actor.id, at: meta.la } });
  batch.collection('comenzi').update(orderId, { necesar_aprovizionare: desired, necesar_aprovizionare_meta: meta });
  try { await batch.send(); }
  catch (e) {
    if (Number((await optional(admin, headId))?.revision || 0) !== revision) {
      const fresh = await actor.client.collection('comenzi').getOne(orderId, { fields: 'id,necesar_aprovizionare,necesar_aprovizionare_meta', requestKey: null });
      return { conflict: true as const, rows: rows(fresh.necesar_aprovizionare), meta: fresh.necesar_aprovizionare_meta || null };
    }
    throw new WorkflowIssueError('Lista nu a fost salvată. Verifică Batch Web API, conexiunea și schema workflow_issue_commits, apoi reîncearcă.', 503);
  }
  return { rows: desired, meta, changed: true };
}
async function readSaveBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new WorkflowIssueError('Cerere JSON necesară.', 415);
  const reader = request.body?.getReader(); if (!reader) throw new WorkflowIssueError('Cerere goală.');
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const item = await reader.read(); if (item.done) break; size += item.value.length; if (size > 1024 * 1024) { await reader.cancel(); throw new WorkflowIssueError('Lista este prea mare pentru o singură salvare. Modificările rămân în formular.', 413); } chunks.push(item.value); }
  try { const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error(); return parsed; }
  catch { throw new WorkflowIssueError('Cerere JSON invalidă.'); }
}
export function createProcurementSaveHandler(dependencies = { ...workflowServerAccess, readBody: readSaveBody }) {
  return async (request: Request) => {
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin'); if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await dependencies.authenticate(request);
      const input = await dependencies.readBody(request), admin = await dependencies.administrator();
      const result = await saveProcurementList(admin, actor, input);
      return json(result, 'conflict' in result ? 409 : 200);
    } catch (e) { return json({ error: e instanceof WorkflowIssueError ? e.message : 'Lista nu a putut fi salvată. Modificările rămân în formular.' }, e instanceof WorkflowIssueError ? e.status : 503); }
  };
}
