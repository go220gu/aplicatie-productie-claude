import type { ProcurementRow, ProcurementReceiptState } from './procurementReceipts';
import { procurementSummary } from './procurementReceipts';
import type { ProcurementFlow } from './orderedMaterialFilters';
export type InvoiceRef = { id: string; created: string };
export type ExistingInvoice = InvoiceRef & { linkedCount: number; orders: string[]; materials: string[]; furnizor: string; numar: string; data: string; valoare: number; moneda: string; nota: string; verificata: boolean };
export type OrderedMaterial = { key: string; orderId: string; orderNumber: string; client: string; orderTitle: string; orderStatus?: string; procurementFlow?: ProcurementFlow; row: ProcurementRow & { cod_produs?: string; furnizor?: string }; state?: ProcurementReceiptState; invoices: InvoiceRef[] };
export const invoiceRowKey = (orderId: string, rowId: string) => `${orderId}:${rowId}`;
export const isOrderedMaterial = (item: OrderedMaterial) => { const summary = procurementSummary(item.row, item.state); return !summary.complete && !summary.legacyStock && (item.row.status === 'comandat' || summary.ordered > 0 || summary.received > 0); };
export const isReceivedMaterial = (item: OrderedMaterial) => procurementSummary(item.row, item.state).received > 0 || procurementSummary(item.row, item.state).legacyStock;
export function receivedMaterialsNewestFirst(items: OrderedMaterial[]) {
  const time = (item: OrderedMaterial) => Date.parse(item.state?.lastReceivedAt || '') || 0;
  return [...items].sort((a, b) => time(b) - time(a) || a.key.localeCompare(b.key));
}
export function receivedMaterialsByDay(items: OrderedMaterial[]) {
  const keyFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'});
  const labelFormat=new Intl.DateTimeFormat('ro-RO',{timeZone:'Europe/Bucharest',year:'numeric',month:'long',day:'2-digit'});
  const groups=new Map<string,{day:string;label:string;items:OrderedMaterial[]}>();
  for(const item of receivedMaterialsNewestFirst(items)) {
    const timestamp=Date.parse(item.state?.lastReceivedAt || ''),valid=Number.isFinite(timestamp);
    const parts=valid?keyFormat.formatToParts(new Date(timestamp)):[];
    const part=(type:string)=>parts.find(value=>value.type===type)?.value || '';
    const day=valid?`${part('year')}-${part('month')}-${part('day')}`:'unknown';
    if(!groups.has(day))groups.set(day,{day,label:valid?labelFormat.format(new Date(timestamp)):'Dată indisponibilă',items:[]});
    groups.get(day)!.items.push(item);
  }
  return [...groups.values()].sort((a,b)=>a.day==='unknown'?1:b.day==='unknown'?-1:b.day.localeCompare(a.day));
}
export const INVOICES_EVENT = 'procurement-invoices-updated';
export type InvoiceLinks = { orderId: string; rowId: string }[];
