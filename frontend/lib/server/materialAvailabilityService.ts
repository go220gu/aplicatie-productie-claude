import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { loadProductionTargets } from './productionTaskTargets';
import { productionTargetValid, productionTaskId } from '../productionTaskTargets';
import { operatorOwnsProductionOrder } from '../operatorProductionAccess';
import { normalizedStockUnit, type StockAllocation } from '../stockReservations';
import type { ProcurementRow, ProcurementReceiptState } from '../procurementReceipts';
import { summarizeMaterialAvailability, unknownMaterialAvailability, type MaterialAvailability } from '../materialAvailability';
type Data = Record<string, unknown>;
type Actor = { id: string; client?: PocketBase };
const STORE = 'workflow_issue_commits';
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const hash = (prefix: string, value: unknown) => createHash('sha256').update(prefix + JSON.stringify(value)).digest('hex');
const rowIdentity = (prefix: string, row: ProcurementRow) => hash(prefix, [String(row.nume || '').trim().toLowerCase(), String(row.format || '').trim().toLowerCase()]);
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
async function inBatches<T>(ids: string[], load: (ids: string[]) => Promise<T[]>): Promise<T[]> {
  const result: T[] = [];
  for (let i = 0; i < ids.length; i += 50) result.push(...await load(ids.slice(i, i + 50)));
  return result;
}
export class MaterialAvailabilityService {
  constructor(private admin: PocketBase) {}
  async read(actor: Actor, body: Data): Promise<MaterialAvailability[]> {
    if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
    if (!Array.isArray(body.orderIds) || body.orderIds.length > 50 || body.orderIds.some(id => typeof id !== 'string' || !productionTargetValid(id)) || body.detail !== undefined && typeof body.detail !== 'boolean' || body.detail === true && body.orderIds.length !== 1) throw new WorkflowIssueError('Selectează maximum 50 de lucrări valide; detaliile se cer pentru o singură lucrare.');
    const requested: string[] = [...new Set(body.orderIds)];
    if (!requested.length) return [];
    const user = await this.admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,assigned_machines' });
    const roles: string[] = Array.isArray(user.roluri) ? user.roluri : [];
    const isAdmin = user.username === 'admin' || roles.includes('admin');
    const permissions = isAdmin ? [] : await this.admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
    const generalAccess = isAdmin || permissions.some(row => (roles.includes(row.role_id) || roles.includes(row.role_name)) && ['calendar', 'fise_comanda', 'aprovizionare'].some(zone => ['view', 'edit'].includes(String(object(row.permissions)[zone]))));
    let orders = await loadProductionTargets(actor.client, requested);
    if (!generalAccess) {
      const tags = await this.admin.collection('global_tags').getFullList({ expand: 'linked_operators' });
      orders = orders.filter(order => operatorOwnsProductionOrder(order, actor.id, user.assigned_machines, tags));
      if (!orders.length) throw new WorkflowIssueError('Nu ai acces la lucrările solicitate.', 403);
    }
    // No financial or unrelated order/stock data is returned to calendar-only users.
    const plainIds = orders.filter(order => !productionTaskId(String(order.id))).map(order => String(order.id));
    const filter = (field: string, ids: string[]) => ids.map(id => this.admin.filter(`${field}={:id}`, { id })).join(' || ');
    const records = plainIds.length ? await this.admin.collection(STORE).getFullList({ filter: `(${filter('issue_key', plainIds)}) && (fingerprint="procurement:state" || fingerprint~"stock-reservation:state:")`, requestKey: null }) : [];
    const ownAllocations = records.filter(row => String(row.fingerprint).startsWith('stock-reservation:state:')).map(row => ({ ...object(row.cursor), id: row.id }) as StockAllocation);
    const materialIds = [...new Set(ownAllocations.filter(row => row.quantity > 0 && validId(row.materialId)).map(row => row.materialId))];
    const [materials, formats, allAllocationRecords] = await Promise.all([
      inBatches(materialIds, ids => this.admin.collection('materiale').getFullList({ filter: filter('id', ids), fields: 'id,unitate_masura,stoc_curent', requestKey: null })),
      inBatches(materialIds, ids => this.admin.collection('formate').getFullList({ filter: filter('material_id', ids), fields: 'id,material_id,nume,factor_conversie,stoc', requestKey: null })),
      inBatches(materialIds, ids => this.admin.collection(STORE).getFullList({ filter: `(${ids.map(id => this.admin.filter('fingerprint={:f}', { f: 'stock-reservation:state:' + id })).join(' || ')}) && cursor.quantity>0`, requestKey: null })),
    ]);
    const allHeld = allAllocationRecords.map(row => object(row.cursor) as unknown as StockAllocation);
    const source = (allocation: StockAllocation) => {
      const material = materials.find(row => row.id === allocation.materialId);
      const format = allocation.formatId ? formats.find(row => row.id === allocation.formatId && row.material_id === allocation.materialId) : null;
      if (!material || allocation.formatId && !format) return null;
      const unit = String(material.unitate_masura || 'buc'), factor = format ? Number(format.factor_conversie) : 1;
      const physical = Number(format ? format.stoc : material.stoc_curent);
      if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(physical)) return null;
      return { physical, identity: hash('stock-reservation:', [normalizedStockUnit(unit), allocation.formatId, factor, format ? String(format.nume || '') : `Vrac (${unit})`]) };
    };
    const results = orders.map((order): MaterialAvailability => {
      const id = String(order.id);
      // Standalone operation descriptions are not an authoritative structured requirement.
      if (productionTaskId(id)) return summarizeMaterialAvailability(id, [], [], []);
      try {
        const parsed = typeof order.necesar_aprovizionare === 'string' ? JSON.parse(order.necesar_aprovizionare || '[]') : order.necesar_aprovizionare;
        if (parsed != null && !Array.isArray(parsed) || Array.isArray(parsed) && (parsed.length > 500 || parsed.some(row => !row || typeof row !== 'object' || Array.isArray(row)))) return unknownMaterialAvailability(id);
        const rows: ProcurementRow[] = parsed || [];
        const allocations = ownAllocations.filter(row => row.orderId === id).map(allocation => {
          const row = rows.find(row => row.id === allocation.rowId), current = source(allocation);
          const shared = allHeld.filter(item => item.materialId === allocation.materialId && item.formatId === allocation.formatId);
          const validNumbers = [allocation.quantity, allocation.coverageFactor, allocation.sourceFactor].every(value => Number.isFinite(value) && value > 0);
          const unsafe = !current || shared.some(item => !Number.isFinite(item.quantity) || item.sourceIdentity !== current.identity) || !!current && current.physical + 1e-6 < shared.reduce((sum, item) => sum + item.quantity, 0);
          return { ...allocation, outdated: !validNumbers || !row || allocation.rowIdentity !== rowIdentity('stock-reservation:', row) || unsafe || allocation.sourceIdentity !== current?.identity };
        });
        const receipts = records.filter(row => row.issue_key === id && row.fingerprint === 'procurement:state').map(record => {
          const state = object(record.cursor) as unknown as ProcurementReceiptState, row = rows.find(row => row.id === state.rowId);
          return { ...state, outdated: !row || state.identity !== rowIdentity('procurement:', row) || !Number.isFinite(state.received) || state.received < 0 };
        });
        return summarizeMaterialAvailability(id, rows, allocations, receipts);
      } catch { return unknownMaterialAvailability(id); }
    });
    return results.map(view => body.detail ? view : { ...view, rows: undefined });
  }
}
