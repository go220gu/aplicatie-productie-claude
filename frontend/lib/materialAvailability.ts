import { stockQuantity, reservedForRow, type StockAllocation } from './stockReservations';
import { procurementSummary, type ProcurementReceiptState, type ProcurementRow } from './procurementReceipts';
export type MaterialAvailabilityState = 'secured' | 'partial' | 'uncovered' | 'review' | 'untracked' | 'unknown';
export type MaterialAvailabilityRow = { id: string; name: string; unit: string; required: number; received: number; reserved: number; missing: number; state: MaterialAvailabilityState; note?: string };
export type MaterialAvailability = { orderId: string; state: MaterialAvailabilityState; total: number; secured: number; partial: number; review: number; rows?: MaterialAvailabilityRow[] };
export const MATERIAL_AVAILABILITY_LABELS: Record<MaterialAvailabilityState, string> = { secured: 'Materiale asigurate', partial: 'Materiale parțial asigurate', uncovered: 'Necesar neacoperit', review: 'Materiale de verificat', untracked: 'Fără necesar structurat', unknown: 'Materiale neverificate' };
export const unknownMaterialAvailability = (orderId: string): MaterialAvailability => ({ orderId, state: 'unknown', total: 0, secured: 0, partial: 0, review: 0 });
/** Inputs are saved requirements and server-validated allocations; never infer a reservation from receipt or legacy status. */
export function summarizeMaterialAvailability(orderId: string, requirements: ProcurementRow[], allocations: StockAllocation[], receipts: ProcurementReceiptState[]): MaterialAvailability {
  const count = new Map<string, number>();
  requirements.forEach(row => count.set(String(row?.id), (count.get(String(row?.id)) || 0) + 1));
  const rows: MaterialAvailabilityRow[] = requirements.map((row, index) => {
    const id = String(row?.id || ''), name = String(row?.nume || '').trim(), unit = String(row?.format || '').trim(), amount = Number(row?.cantitate);
    const valid = !!id && id.length <= 100 && count.get(id) === 1 && !!name && !!unit && Number.isFinite(amount) && amount > 0 && amount <= 1e9 && stockQuantity(amount) > 0;
    const held = allocations.filter(item => item.rowId === id && item.quantity > 0), allocation = held[0];
    const receipt = receipts.find(item => item.rowId === id);
    const required = Number.isFinite(amount) && amount > 0 ? stockQuantity(amount) : 0;
    const needsReview = !valid || held.length > 1 || !!allocation?.outdated || !!receipt?.outdated;
    const reserved = needsReview ? 0 : reservedForRow(allocation);
    const received = receipt?.outdated ? 0 : procurementSummary(row || {} as ProcurementRow, receipt).received;
    const missing = stockQuantity(Math.max(0, required - reserved));
    const state: MaterialAvailabilityState = needsReview ? 'review' : missing === 0 ? 'secured' : reserved > 0 ? 'partial' : 'uncovered';
    return { id: id || `invalid-${index}`, name: name || 'Material fără denumire', unit, required, received, reserved, missing, state,
      ...(needsReview ? { note: !valid ? 'Necesar incomplet sau identificator duplicat.' : receipt?.outdated && !allocation?.outdated ? 'Recepție cu identificare modificată; verifică materialul.' : 'Rezervare, format sau stoc fizic de verificat. Cantitatea nu este considerată asigurată.' } : {}) };
  });
  // An orphaned active reservation also needs attention, even after its requirement was deleted.
  const orphaned = allocations.filter(item => item.quantity > 0 && !requirements.some(row => row?.id === item.rowId));
  for (const item of orphaned) rows.push({ id: `orphan-${item.id}`, name: item.rowName || item.materialName, unit: item.rowUnit, required: 0, received: 0, reserved: 0, missing: 0, state: 'review', note: 'Rândul de necesar a fost șters; rezervarea încă există și trebuie verificată/eliberată.' });
  const secured = rows.filter(row => row.state === 'secured').length, partial = rows.filter(row => row.state === 'partial').length, review = rows.filter(row => row.state === 'review').length;
  return { orderId, total: rows.length, secured, partial, review, state: review ? 'review' : !rows.length ? 'untracked' : secured === rows.length ? 'secured' : secured > 0 || partial > 0 ? 'partial' : 'uncovered', rows };
}
