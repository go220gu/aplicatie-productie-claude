import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { ensureProcurementInvoiceSchema } from './procurementInvoiceSchema';
import type { OrderedMaterial, InvoiceRef } from '../mobileProcurement';
import { invoiceRowKey } from '../mobileProcurement';
import type { ProcurementRow, ProcurementReceiptState } from '../procurementReceipts';
export type WarehouseActor = { id: string; client?: PocketBase };
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
export const procurementRows = (value: unknown): ProcurementRow[] => { try { const rows = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(rows) ? rows : []; } catch { return []; } };
export async function mobileProcurementAccess(admin: PocketBase, actor: WarehouseActor) {
  if (!actor.client) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
  const user = await admin.collection('users').getOne(actor.id, { fields: 'id,username,roluri,nume_complet,name' });
  const roles = Array.isArray(user.roluri) ? user.roluri : [], isAdmin = user.username === 'admin' || roles.includes('admin');
  const rules = isAdmin ? [] : await admin.collection('role_permissions').getFullList({ fields: 'role_id,role_name,permissions' });
  const levels = rules.filter(rule => roles.includes(rule.role_id) || roles.includes(rule.role_name)).map(rule => object(rule.permissions));
  const permit = (area: string, edit = false) => isAdmin || levels.some(level => level[area] === 'edit' || !edit && level[area] === 'view');
  return { user, provisionView: permit('aprovizionare'), provisionEdit: permit('aprovizionare', true), warehouseView: permit('magazie'), warehouseEdit: permit('magazie', true) };
}
export async function listOrderedMaterials(admin: PocketBase, actor: WarehouseActor, page: number, options: { flows?: string[]; ignoreDelivered?: boolean } = {}) {
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.provisionView) throw new WorkflowIssueError('Nu ai acces la aprovizionare.', 403);
  const flows = options.flows ?? ['oprit', 'in_curs', 'terminat'];
  if (flows.some(flow => !['oprit', 'in_curs', 'terminat'].includes(flow))) throw new WorkflowIssueError('Filtru de aprovizionare invalid.', 400);
  const result = { items: [] as OrderedMaterial[], page, pages: 1, canReceive: access.provisionEdit && access.warehouseEdit, canInvoice: access.provisionEdit, invoiceError: '' };
  if (!flows.length) return result;
  const orderFilter = `(${flows.map(flow => admin.filter('status_flux.aprovizionare={:flow}', { flow })).join(' || ')})${options.ignoreDelivered ? ' && status!="livrata" && status!="livrat"' : ''}`;
  const orders = await actor.client!.collection('comenzi').getList(page, 100, { filter: orderFilter, fields: 'id,ibee_id,numar,client,titlu,status,status_flux,necesar_aprovizionare', sort: '-updated,-id', requestKey: null });
  const ids = orders.items.map(order => order.id), filter = ids.map(id => admin.filter('issue_key={:id}', { id })).join(' || ');
  if (!ids.length) return { ...result, page: orders.page, pages: orders.totalPages };
  // Only read ledger records and invoice metadata for the already filtered page.
  const [records, files] = await Promise.all([
    admin.collection('workflow_issue_commits').getFullList({ filter: `(${filter}) && (fingerprint="procurement:state" || fingerprint="procurement:stock-state")`, fields: 'issue_key,fingerprint,cursor', requestKey: null }),
    admin.collection('procurement_invoices').getFullList({ filter: ids.map(id => admin.filter('links~{:id}', { id })).join(' || '), fields: 'id,links,created', requestKey: null }).catch(() => null),
  ]);
  let invoiceError = '';
  if (!files) { try { await ensureProcurementInvoiceSchema(admin); invoiceError = 'Facturile nu au putut fi încărcate. Reîncearcă.'; } catch (error) { invoiceError = (error as Error).message; } }
  const invoices: Record<string, InvoiceRef[]> = {}, visible = new Set(ids);
  for (const file of files || []) if (Array.isArray(file.links)) for (const link of file.links) if (visible.has(link.orderId)) (invoices[invoiceRowKey(link.orderId, link.rowId)] ||= []).push({ id: file.id, created: String(file.created) });
  const recordIndex = new Map(records.map(record => [JSON.stringify([record.issue_key, record.fingerprint, object(record.cursor).rowId]), record]));
  const undated = records.filter(record => record.fingerprint === 'procurement:state' && Number(object(record.cursor).received) > 0 && !object(record.cursor).lastReceivedAt);
  const historicDates = new Map<string, string>();
  if (undated.length) {
    const historicOrders = [...new Set(undated.map(record => record.issue_key))].map(id => admin.filter('issue_key={:id}', { id })).join(' || ');
    const history = await admin.collection('workflow_issue_commits').getFullList({ filter: `fingerprint~"procurement:event:" && cursor.kind="receipt" && cursor.quantity>0 && (${historicOrders})`, fields: 'issue_key,cursor', requestKey: null });
    for (const event of history) { const data = object(event.cursor), key = invoiceRowKey(event.issue_key, String(data.rowId)), date = String(data.at || ''); if (Date.parse(date) > (Date.parse(historicDates.get(key) || '') || 0)) historicDates.set(key, date); }
  }
  const items: OrderedMaterial[] = [];
  for (const order of orders.items) {
    if (!['oprit', 'in_curs', 'terminat'].includes(String(object(order.status_flux).aprovizionare || ''))) continue;
    for (const row of procurementRows(order.necesar_aprovizionare)) {
      if (!row.id || !row.nume?.trim()) continue;
      const raw = recordIndex.get(JSON.stringify([order.id, 'procurement:state', row.id]));
      const stock = recordIndex.get(JSON.stringify([order.id, 'procurement:stock-state', row.id]));
      let state = raw ? object(raw.cursor) as unknown as ProcurementReceiptState : undefined;
      if (state && !state.lastReceivedAt) state = { ...state, lastReceivedAt: historicDates.get(invoiceRowKey(order.id, row.id)) };
      if (state && stock) state = { ...state, transferred: Number(object(stock.cursor).transferred) || 0, stockTarget: object(stock.cursor).stockTarget as ProcurementReceiptState['stockTarget'] };
      if (state) { const identity = createHash('sha256').update('procurement:' + JSON.stringify([row.nume.trim().toLowerCase(), String(row.format || '').trim().toLowerCase()])).digest('hex'); state = { ...state, outdated: state.identity !== identity || !!stock && Number(object(stock.cursor).transferred) > 0 && object(stock.cursor).identity !== identity }; }
      if (row.status !== 'comandat' && row.status !== 'stoc' && !(state?.ordered || state?.received)) continue;
      const key = invoiceRowKey(order.id, row.id);
      items.push({ key, orderId: order.id, orderNumber: String(order.ibee_id || order.numar || ''), client: String(order.client || ''), orderTitle: String(order.titlu || ''), orderStatus: String(order.status || ''), procurementFlow: object(order.status_flux).aprovizionare as OrderedMaterial['procurementFlow'], row, state, invoices: invoices[key] || [] });
    }
  }
  return { items, page: orders.page, pages: orders.totalPages, canReceive: access.provisionEdit && access.warehouseEdit, canInvoice: access.provisionEdit, invoiceError };
}
