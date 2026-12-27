import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { WorkflowsService } from './workflowsService';
import { quickProgressAccess, quickOptional } from './quickProgressAccess';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';
import { defaultMilestones, type ProgressMilestone, type MilestoneCatalog, type MilestoneOperation } from '../progressMilestones';
type Actor = { id: string; client?: PocketBase };
type Data = Record<string, unknown>;
const STORE = 'workflow_issue_commits', PROFILE = 'progress-milestones:profile', OPERATION = 'progress-milestones:operation';
const idFor = (key: string) => createHash('sha256').update(`progress-milestones:${key}`).digest('hex').slice(0, 15);
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
export class ProgressMilestonesService {
  constructor(private admin: PocketBase) {}
  private points(raw: unknown): ProgressMilestone[] {
    if (!Array.isArray(raw) || raw.length > 12) throw new WorkflowIssueError('Definește maximum 12 repere.');
    const points = raw.map(value => {
      const point = object(value);
      if (typeof point.id !== 'string' || !/^[a-z0-9]{1,20}$/.test(point.id) || !Number.isInteger(point.percent) || Number(point.percent) < 0 || Number(point.percent) > 100 || typeof point.label !== 'string' || !point.label.trim() || point.label.length > 64) throw new WorkflowIssueError('Fiecare reper are nevoie de procent 0–100 și text de maximum 64 de caractere.');
      return { id: point.id, percent: Number(point.percent), label: point.label.trim() };
    }).sort((a, b) => a.percent - b.percent);
    if (new Set(points.map(point => point.id)).size !== points.length || new Set(points.map(point => point.percent)).size !== points.length) throw new WorkflowIssueError('Procentele și identificatorii reperelor trebuie să fie distincte.');
    if (Buffer.byteLength(JSON.stringify(points)) > 1400) throw new WorkflowIssueError('Scurtează textele reperelor pentru a putea fi salvate.');
    return points;
  }
  async catalog(actor: Actor): Promise<MilestoneCatalog> {
    const [access, tags, records] = await Promise.all([
      quickProgressAccess(this.admin, actor.id), this.admin.collection('global_tags').getFullList({ filter: 'tip="utilaj"', requestKey: null }),
      this.admin.collection(STORE).getFullList({ filter: `fingerprint="${PROFILE}"`, requestKey: null }),
    ]);
    return { canManage: access.canManage, profiles: tags.filter(tag => tag.activ !== false).map(tag => {
      const row = records.find(record => record.id === idFor(`profile:${tag.id}`));
      return { machineId: tag.id, name: String(tag.nume), points: row ? this.points(object(row.cursor).points) : defaultMilestones(String(tag.nume)), revision: Number(row?.revision || 0) };
    }) };
  }
  async saveProfile(actor: Actor, body: Data) {
    if (!(await quickProgressAccess(this.admin, actor.id)).canManage) throw new WorkflowIssueError('Ai nevoie de drept de administrare.', 403);
    if (!validId(body.machineId) || !Number.isInteger(body.revision) || Number(body.revision) < 0) throw new WorkflowIssueError('Departament sau versiune invalidă.');
    const machine = await this.admin.collection('global_tags').getOne(body.machineId);
    if (machine.tip !== 'utilaj' || machine.activ === false) throw new WorkflowIssueError('Alege un departament activ.');
    const points = this.points(body.points), key = idFor(`profile:${body.machineId}`), old = await quickOptional(this.admin, key);
    if (Number(old?.revision || 0) !== body.revision) throw new WorkflowIssueError('Reperele au fost modificate de alt coleg. Reîncarcă înainte de salvare.', 409);
    const batch = this.admin.createBatch();
    batch.collection(STORE).create({ id: idFor(`profile-guard:${body.machineId}:${body.revision}`), kind: 'revision', issue_key: `milestones:${body.machineId}`, fingerprint: 'progress-milestones:guard', revision: body.revision });
    batch.collection(STORE).upsert({ id: key, kind: 'revision', issue_key: `milestones:${body.machineId}`, fingerprint: PROFILE, revision: Number(body.revision) + 1, cursor: { points } });
    try { await batch.send(); } catch (error) { if (Number((await quickOptional(this.admin, key))?.revision || 0) !== body.revision) throw new WorkflowIssueError('Reperele s-au schimbat. Reîncarcă înainte de salvare.', 409); throw error; }
    return this.catalog(actor);
  }
  async read(actor: Actor, target: string) {
    const view = await new WorkflowsService(this.admin).read(actor, target);
    const [catalog, stored, access, user, tags] = await Promise.all([
      this.catalog(actor), this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:root} && fingerprint={:kind}', { root: idFor(`scope:${view.root}`), kind: OPERATION }), requestKey: null }),
      quickProgressAccess(this.admin, actor.id), this.admin.collection('users').getOne(actor.id, { fields: 'id,assigned_machines' }), this.admin.collection('global_tags').getFullList({ expand: 'linked_operators', requestKey: null }),
    ]);
    const nodes = view.nodes.filter(node => node.kind !== 'dummy' && !node.missing);
    const missing = nodes.filter(node => !stored.some(row => row.id === idFor(`operation:${view.root}:${node.id}:${node.machineId}`)));
    if (missing.length) {
      // Freeze labels the first time this operation's milestones are used. This
      // never changes plans or percentages. Unique IDs handle concurrent readers.
      const batch = this.admin.createBatch();
      for (const node of missing) batch.collection(STORE).create({ id: idFor(`operation:${view.root}:${node.id}:${node.machineId}`), kind: 'revision', issue_key: idFor(`scope:${view.root}`), fingerprint: OPERATION, revision: 1, cursor: { points: catalog.profiles.find(profile => profile.machineId === node.machineId)?.points || defaultMilestones(node.machineName), skipped: [], machineId: node.machineId } });
      try { await batch.send(); } catch (error) {
        const rows = await Promise.all(missing.map(node => quickOptional(this.admin, idFor(`operation:${view.root}:${node.id}:${node.machineId}`))));
        if (rows.some(row => !row)) throw error;
      }
    }
    const rows = missing.length ? await this.admin.collection(STORE).getFullList({ filter: this.admin.filter('issue_key={:root} && fingerprint={:kind}', { root: idFor(`scope:${view.root}`), kind: OPERATION }), requestKey: null }) : stored;
    const operations: MilestoneOperation[] = nodes.map(node => {
      const row = rows.find(record => record.id === idFor(`operation:${view.root}:${node.id}:${node.machineId}`)), data = object(row?.cursor);
      const ownsMachine = operatorOwnsProductionOrder({ tags_utilaje: [node.machineId] }, actor.id, user.assigned_machines, tags);
      return { nodeId: node.id, machineId: node.machineId, ...(node.binding?.type === 'order' ? { operationKey: node.binding.key } : node.binding?.type === 'task' ? { taskId: node.binding.taskId } : {}), points: this.points(data.points), skipped: Array.isArray(data.skipped) ? data.skipped as string[] : [], revision: Number(row?.revision || 1), canEdit: !view.closed && (access.allowed || ownsMachine), canRefresh: !view.closed && access.allowed };
    });
    return { root: view.root, operations };
  }
  async skip(actor: Actor, body: Data) {
    const result = await this.read(actor, String(body.target)), operation = result.operations.find(item => item.nodeId === body.nodeId);
    if (!operation?.canEdit) throw new WorkflowIssueError('Nu ai drept să modifici reperele acestei operații.', 403);
    if (body.revision !== operation.revision) throw new WorkflowIssueError('Reperele operației s-au schimbat. Reîncarcă înainte de modificare.', 409);
    if (typeof body.pointId !== 'string' || !operation.points.some(point => point.id === body.pointId) || typeof body.skipped !== 'boolean') throw new WorkflowIssueError('Reper invalid.');
    const skipped = body.skipped ? [...new Set([...operation.skipped, body.pointId])] : operation.skipped.filter(id => id !== body.pointId);
    return this.writeOperation(actor, result.root, operation, operation.points, skipped);
  }
  async refresh(actor: Actor, body: Data) {
    const result = await this.read(actor, String(body.target)), operation = result.operations.find(item => item.nodeId === body.nodeId);
    if (!operation?.canRefresh) throw new WorkflowIssueError('Nu ai drept să actualizezi definiția reperelor.', 403);
    if (body.revision !== operation.revision) throw new WorkflowIssueError('Reperele s-au schimbat. Reîncarcă înainte de modificare.', 409);
    const profile = (await this.catalog(actor)).profiles.find(profile => profile.machineId === operation.machineId);
    if (!profile) throw new WorkflowIssueError('Departamentul nu mai este activ.', 409);
    return this.writeOperation(actor, result.root, operation, profile.points, operation.skipped.filter(id => profile.points.some(point => point.id === id)));
  }
  private async writeOperation(actor: Actor, root: string, operation: MilestoneOperation, points: ProgressMilestone[], skipped: string[]) {
    const key = idFor(`operation:${root}:${operation.nodeId}:${operation.machineId}`), batch = this.admin.createBatch();
    batch.collection(STORE).create({ id: idFor(`operation-guard:${key}:${operation.revision}`), kind: 'revision', issue_key: idFor(`scope:${root}`), fingerprint: 'progress-milestones:guard', revision: operation.revision });
    batch.collection(STORE).update(key, { revision: operation.revision + 1, cursor: { points, skipped, machineId: operation.machineId, updatedBy: actor.id, updatedAt: new Date().toISOString() } });
    try { await batch.send(); } catch (error) { if (Number((await quickOptional(this.admin, key))?.revision) !== operation.revision) throw new WorkflowIssueError('Un coleg a modificat reperele. Reîncarcă înainte de modificare.', 409); throw error; }
    return { ...operation, points, skipped, revision: operation.revision + 1 };
  }
}
