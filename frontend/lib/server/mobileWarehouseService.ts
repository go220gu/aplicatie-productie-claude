import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { mobileProcurementAccess, type WarehouseActor } from './mobileProcurementService';
import { optionalStockRecord, prepareReceiptStockTransfer } from './procurementStockTransfer';
import { stockSourceSignature, type StockMaterial, type StockSource } from '../stockReservations';
import type { ProcurementReceiptState, ReceiptStockTarget } from '../procurementReceipts';
const idValid = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
export async function readWarehouseQr(admin: PocketBase, actor: WarehouseActor, materialId: string) {
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.warehouseView) throw new WorkflowIssueError('Nu ai acces la magazie.', 403);
  if (!idValid(materialId)) throw new WorkflowIssueError('Material invalid.');
  const material = await actor.client!.collection('materiale').getOne(materialId, { expand: 'formate_via_material_id', requestKey: null });
  const history = await actor.client!.collection('stoc_miscari').getList(1, 5, { filter: actor.client!.filter('material_id={:id}', { id: materialId }), expand: 'comanda_id,format_id,user_id', sort: '-created,-id', requestKey: null });
  return { material, history: history.items, canEdit: access.warehouseEdit };
}
export async function changeWarehouseQr(admin: PocketBase, actor: WarehouseActor, body: Record<string, unknown>) {
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.warehouseEdit) throw new WorkflowIssueError('Ai nevoie de drept de editare în magazie.', 403);
  const materialId = String(body.materialId || ''), formatId = String(body.formatId || ''), orderId = String(body.orderId || ''), label = String(body.label || '').trim(), value = Number(body.quantity), reverse = body.direction === 'out';
  if (!idValid(materialId) || formatId && !idValid(formatId) || orderId && !idValid(orderId) || !idValid(body.operationId) || !['in', 'out'].includes(String(body.direction)) || !Number.isFinite(value) || value <= 0 || value > 1e9 || Math.round(value * 1e6) / 1e6 !== value || label.length > 300) throw new WorkflowIssueError('Mișcare de stoc invalidă.');
  if (reverse && !orderId && !label) throw new WorkflowIssueError('Alege comanda sau completează lucrarea pentru care scoți materialul.');
  if (orderId) await actor.client!.collection('comenzi').getOne(orderId, { fields: 'id', requestKey: null });
  if (label) { const schema = await admin.collections.getOne('stoc_miscari'); if (!(schema.fields as { name: string }[]).some(field => field.name === 'lucrare')) throw new WorkflowIssueError('Adaugă în stoc_miscari câmpul Text opțional lucrare (maxim 300). Stocul nu a fost modificat.', 503); }
  const eventId = createHash('sha256').update(`warehouse-qr:${actor.id}:${body.operationId}`).digest('hex').slice(0, 15), payload = JSON.stringify([materialId, formatId, orderId, label, value, body.direction]);
  const previous = await optionalStockRecord(admin, eventId);
  if (previous) { if (previous.cursor?.payload !== payload) throw new WorkflowIssueError('Operațiunea a fost deja salvată cu alte date.', 409); return readWarehouseQr(admin, actor, materialId); }
  const material = await actor.client!.collection('materiale').getOne(materialId, { requestKey: null }), format = formatId ? await actor.client!.collection('formate').getOne(formatId, { requestKey: null }) : null;
  if (format && format.material_id !== materialId) throw new WorkflowIssueError('Formatul nu aparține acestui material.');
  const source: StockSource = { id: formatId, label: format ? String(format.nume) : `Vrac (${material.unitate_masura})`, factor: format ? Number(format.factor_conversie) : 1, physical: Number(format ? format.stoc : material.stoc_curent) || 0, reserved: 0, available: 0, valid: true };
  const stock: StockMaterial = { id: materialId, nume: material.nume, unit: material.unitate_masura, sources: [source], physical: source.physical, reserved: 0, available: source.physical, incomplete: false };
  const sourceSignature = stockSourceSignature(stock, source), mapping = { materialId, formatId, sourceSignature };
  const target = { ...mapping, rowUnit: format ? format.nume : material.unitate_masura, coverageFactor: 1 } as ReceiptStockTarget;
  const state = reverse ? { rowId: 'qr', ordered: value, received: value, transferred: value, revision: 0, identity: 'qr', stockTarget: target } as ProcurementReceiptState : undefined;
  const transfer = await prepareReceiptStockTransfer(admin, actor.client!, { id: 'qr', nume: material.nume, format: format ? format.nume : material.unitate_masura, cantitate: value }, state, mapping, value, reverse, eventId, label || undefined);
  const batch = admin.createBatch();
  batch.collection('workflow_issue_commits').create({ id: eventId, kind: 'cursor', issue_key: materialId, fingerprint: 'warehouse-qr:event', cursor: { payload, at: new Date().toISOString() } });
  transfer.append(batch, orderId, actor.id);
  try { await batch.send(); } catch (error) { const saved = await optionalStockRecord(admin, eventId); if (!saved) throw error; if (saved.cursor?.payload !== payload) throw new WorkflowIssueError('Conflict de operațiuni.', 409); }
  return readWarehouseQr(admin, actor, materialId);
}
