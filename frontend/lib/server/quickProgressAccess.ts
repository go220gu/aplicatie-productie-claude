import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import type { QuickProgressAccess } from '../calendarQuickProgress';
export const quickAccessId = (value: string) => createHash('sha256').update('calendar-quick-progress:' + value).digest('hex').slice(0, 15);
const STORE = 'workflow_issue_commits';
export async function quickOptional(admin: PocketBase, id: string) { try { return await admin.collection(STORE).getOne(id, { requestKey: null }); } catch (error) { if (Number((error as { status?: number }).status) === 404) return null; throw error; } }
export async function quickProgressAccess(admin: PocketBase, actorId: string, includeUsers = false): Promise<QuickProgressAccess> {
  const [user, rules, stored] = await Promise.all([admin.collection('users').getOne(actorId, { fields: 'id,username,roluri', requestKey: null }), admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions', requestKey: null }), quickOptional(admin, quickAccessId('access'))]);
  const adminName = (value: unknown) => ['admin', 'administrator'].includes(String(value).trim().toLowerCase());
  const isAdmin = (record: { id: string; username?: unknown; roluri?: unknown }) => {
    const roles = Array.isArray(record.roluri) ? record.roluri : [];
    return record.username === 'admin' || roles.some(adminName) || rules.some(rule => (roles.includes(rule.role_id) || roles.includes(rule.role_name)) && adminName(rule.role_name));
  };
  const roles = Array.isArray(user.roluri) ? user.roluri : [], adminUser = isAdmin(user);
  const canManage = adminUser || rules.some(rule => (roles.includes(rule.role_id) || roles.includes(rule.role_name)) && rule.permissions?.zona_admin === 'edit');
  const userIds = Array.isArray(stored?.cursor?.userIds) ? stored.cursor.userIds.filter((id: unknown): id is string => typeof id === 'string') : [];
  const result: QuickProgressAccess = { allowed: adminUser || userIds.includes(actorId), canManage, revision: Number(stored?.revision || 0) };
  if (includeUsers && canManage) {
    const users = await admin.collection('users').getFullList({ fields: 'id,name,nume_complet,email,username,roluri', requestKey: null });
    result.userIds = userIds; result.users = users.map(record => ({ id: record.id, name: String(record.nume_complet || record.name || record.email || record.username || record.id), admin: isAdmin(record) }));
  }
  return result;
}
export async function saveQuickProgressAccess(admin: PocketBase, actorId: string, input: Record<string, unknown>) {
  const access = await quickProgressAccess(admin, actorId, true);
  if (!access.canManage) throw new WorkflowIssueError('Ai nevoie de drept de administrare.', 403);
  if (input.revision !== access.revision) throw new WorkflowIssueError('Permisiunile s-au schimbat. Reîncarcă înainte de salvare.', 409);
  if (!Array.isArray(input.userIds) || input.userIds.some(id => typeof id !== 'string' || !access.users?.some(user => user.id === id))) throw new WorkflowIssueError('Lista utilizatorilor este invalidă.');
  const userIds = [...new Set(input.userIds)], batch = admin.createBatch(), old = await quickOptional(admin, quickAccessId('access'));
  batch.collection(STORE).create({ id: quickAccessId(`access-guard:${access.revision}`), kind: 'revision', issue_key: 'calendar-quick-progress', fingerprint: 'quick-progress:access-guard', revision: access.revision });
  const data = { kind: 'revision', issue_key: 'calendar-quick-progress', fingerprint: 'quick-progress:access', revision: access.revision + 1, cursor: { userIds, actorId, at: new Date().toISOString() } };
  if (old) batch.collection(STORE).update(old.id, data); else batch.collection(STORE).create({ id: quickAccessId('access'), ...data });
  try { await batch.send(); } catch (error) { if ((await quickProgressAccess(admin, actorId)).revision !== access.revision) throw new WorkflowIssueError('Un coleg a salvat permisiunile între timp. Reîncarcă.', 409); throw error; }
  return quickProgressAccess(admin, actorId, true);
}
