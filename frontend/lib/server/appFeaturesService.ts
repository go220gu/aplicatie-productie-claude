import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { APP_FEATURES, appFeatureEnabled, normalizeAppFeatures, type AppFeatureId, type AppFeatureSnapshot } from '../appFeatures';
import { WorkflowIssueError } from './workflowIssuesService';
const STORE = 'workflow_issue_commits';
const key = 'app-features';
const idFor = (value: string) => createHash('sha256').update(`app-features:${value}`).digest('hex').slice(0, 15);
type Actor = { id: string };
export async function readAppFeatureState(admin: PocketBase) {
  try { return await admin.collection(STORE).getOne(idFor('state'), { requestKey: null }); }
  catch (error) { if ((error as {status?: number}).status === 404) {
    // A missing state is normal. A missing collection is a configuration error.
    await admin.collections.getOne(STORE);
    return null;
  } throw error; }
}
export async function enforceAppFeature(admin: PocketBase, id: AppFeatureId) {
  const row = await readAppFeatureState(admin);
  if (!appFeatureEnabled(normalizeAppFeatures(row?.cursor?.flags), id)) throw new WorkflowIssueError('Această funcție este dezactivată de administrator.', 403);
}
export class AppFeaturesService {
  constructor(private admin: PocketBase) {}
  private async mayManage(actor: Actor) {
    const user = await this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri' });
    const roles: string[] = Array.isArray(user.roluri) ? user.roluri : [];
    if (user.username === 'admin' || roles.includes('admin')) return true;
    const mapped = await this.admin.collection('role_permissions').getFullList({ fields: 'id,role_id,role_name,permissions' });
    return mapped.some(row => (roles.includes(row.role_id) || roles.includes(row.role_name)) && row.permissions?.zona_admin === 'edit');
  }
  async read(actor: Actor): Promise<AppFeatureSnapshot> {
    const [row, canManage] = await Promise.all([readAppFeatureState(this.admin), this.mayManage(actor)]);
    return { flags: normalizeAppFeatures(row?.cursor?.flags), revision: Number(row?.revision || 0), updatedAt: row?.cursor?.updatedAt, updatedBy: row?.cursor?.updatedBy, canManage };
  }
  async save(actor: Actor, input: Record<string, unknown>) {
    if (!await this.mayManage(actor)) throw new WorkflowIssueError('Ai nevoie de drept de administrare pentru a modifica funcțiile firmei.', 403);
    if (!Number.isInteger(input.revision) || Number(input.revision) < 0) throw new WorkflowIssueError('Versiune invalidă.');
    const raw = input.flags;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).length !== APP_FEATURES.length || APP_FEATURES.some(item => typeof (raw as Record<string, unknown>)[item.id] !== 'boolean')) throw new WorkflowIssueError('Lista funcțiilor este incompletă sau invalidă.');
    const row = await readAppFeatureState(this.admin), revision = Number(row?.revision || 0);
    if (revision !== input.revision) throw new WorkflowIssueError('Alt administrator a modificat setările. Reîncarcă înainte de a salva.', 409);
    const cursor = { flags: normalizeAppFeatures(raw), updatedAt: new Date().toISOString(), updatedBy: actor.id };
    const batch = this.admin.createBatch();
    batch.collection(STORE).create({ id: idFor(`guard:${revision}`), kind: 'revision', issue_key: key, revision, fingerprint: 'app-features:guard' });
    const payload = { kind: 'revision', issue_key: key, revision: revision + 1, fingerprint: 'app-features:state', cursor };
    if (row) batch.collection(STORE).update(row.id, payload); else batch.collection(STORE).create({ id: idFor('state'), ...payload });
    try { await batch.send(); }
    catch (error) {
      const current = await readAppFeatureState(this.admin);
      if (Number(current?.revision || 0) !== revision) throw new WorkflowIssueError('Setările s-au schimbat. Reîncarcă pentru a vedea versiunea salvată.', 409);
      throw error;
    }
    return { ...cursor, revision: revision + 1, canManage: true } satisfies AppFeatureSnapshot;
  }
}
