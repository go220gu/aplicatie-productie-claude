export type ProcurementRow = { id: string; nume: string; format?: string; cantitate: number; status?: string };
export type ReceiptStockTarget = {materialId:string;formatId:string;materialName:string;sourceName:string;baseUnit:string;rowUnit:string;sourceFactor:number;coverageFactor:number;sourceSignature:string};
export type ReceiptStockSelection = Pick<ReceiptStockTarget,'materialId'|'formatId'|'sourceSignature'>;
export type ProcurementReceiptState = { rowId: string; identity: string; ordered: number; received: number; revision: number; lastReceivedAt?: string; outdated?:boolean;transferred?:number;stockTarget?:ReceiptStockTarget };
export type ProcurementReceiptEvent = { id: string; rowId: string; kind: 'receipt' | 'ordered' | 'correction' | 'stock_in' | 'stock_out' | 'return_receipt'; quantity: number; ordered: number; received: number; reason: string; actorId: string; actorName: string; at: string;transferred?:number;stock?:{materialId:string;formatId:string;materialName:string;sourceName:string;sourceQuantity:number;rowQuantity:number;movementId:string} };
export type ProcurementReceiptView = { states: Record<string, ProcurementReceiptState>; canEdit: boolean;canTransferStock?:boolean; history?: ProcurementReceiptEvent[]; historyPage?: number; historyPages?: number };
export const PROCUREMENT_RECEIPTS_EVENT = 'procurement-receipts-updated';
export const procurementRowSignature = (row: ProcurementRow) => JSON.stringify([String(row.id),String(row.nume || '').trim(),String(row.format || '').trim(),Number(row.cantitate)||0]);
export const procurementQuantity = (n: number) => Math.round(n * 1000000) / 1000000;
export const formatProcurementQuantity = (n: number) => n.toLocaleString('ro-RO',{maximumFractionDigits:6});
export function procurementSummary(row: ProcurementRow, state?: ProcurementReceiptState) {
  const required = Math.max(0,Number(row.cantitate)||0), ordered = state?.ordered ?? (row.status === 'comandat' ? required : 0), received = state?.received ?? 0;
  const transferred=state?.transferred||0;
  return { required, ordered, received,transferred,transferable:procurementQuantity(Math.max(0,received-transferred)), pending: procurementQuantity(Math.max(0,ordered-received)), missing: procurementQuantity(Math.max(0,required-(state?.outdated?0:received))),
    complete: !state?.outdated && required>0 && received>=required, partial: !state?.outdated && received>0 && received<required, legacyStock: !state && row.status==='stoc' };
}
