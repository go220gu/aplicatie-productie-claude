import type PocketBase from 'pocketbase';
import { createWarehouseRecord, warehouseNumber, type WarehouseCreationProgress } from './warehouseSaving';
import { cleanExplorerPath } from './serverFolderPath';

export const QUICK_FLUX = [
  { key: 'aprobare_grafica', label: 'Aprobare grafică' }, { key: 'proiectare', label: 'Proiectare' },
  { key: 'dtp', label: 'DTP' }, { key: 'aprovizionare', label: 'Aprovizionare' },
];
export const FLUX_STATES = [{ key: 'nepornit', label: 'Nepornit' }, { key: 'in_curs', label: 'În curs' }, { key: 'terminat', label: 'Terminat' }, { key: 'oprit', label: 'Oprit' }];
export type QuickSection = 'status' | 'deadline' | 'flux' | 'files' | 'price' | 'unit' | 'formats';
export type QuickRecord = { id: string; status?: string; termen_limita?: string; tip_deadline?: string; status_flux?: Record<string, string>; manual_path?: string; path_nas_print?: string; pret_unitar?: number; moneda?: string; unitate_masura?: string; titlu?: string; client?: string };
export function quickDraft(section: QuickSection, record: QuickRecord): Record<string, string> {
  if (section === 'status') return { status: record.status || '' };
  if (section === 'deadline') return { date: record.termen_limita?.slice(0, 10) || '', type: record.tip_deadline || 'fix' };
  if (section === 'flux') return Object.fromEntries(QUICK_FLUX.map(item => [item.key, record.status_flux?.[item.key] || 'nepornit']));
  if (section === 'files') return { production: record.manual_path || '', print: record.path_nas_print || '' };
  if (section === 'price') return { price: record.pret_unitar == null ? '' : String(record.pret_unitar), currency: record.moneda || 'EUR' };
  return { unit: record.unitate_masura || '' };
}
export async function saveQuickFields(pb: PocketBase, id: string, section: QuickSection, draft: Record<string, string>, baseline: Record<string, string>, editable: boolean): Promise<QuickRecord> {
  if (!editable) throw Error('Nu ai drept de editare.');
  const material = section === 'price' || section === 'unit';
  const current = await pb.collection(material ? 'materiale' : 'comenzi').getOne(id, { requestKey: null });
  const payload: Record<string, unknown> = {};
  if (section === 'status') {
    if (!draft.status) throw Error('Alege un status.');
    payload.status = draft.status;
    if (['livrat', 'livrat_partial'].includes(draft.status)) payload.in_productie = false;
  } else if (section === 'deadline') {
    if (draft.date && (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(Date.parse(draft.date)) || new Date(draft.date).toISOString().slice(0, 10) !== draft.date)) throw Error('Introdu o dată validă.');
    if (!['fix', 'estimat', 'in_transe', 'tbd'].includes(draft.type)) throw Error('Tip de deadline invalid.');
    if (draft.date !== baseline.date) payload.termen_limita = draft.date ? `${draft.date}T00:00:00.000Z` : '';
    if (draft.type !== baseline.type) payload.tip_deadline = draft.type;
  } else if (section === 'flux') {
    const flux = { ...current.status_flux };
    for (const item of QUICK_FLUX) if (draft[item.key] !== baseline[item.key]) {
      if (!FLUX_STATES.some(state => state.key === draft[item.key])) throw Error('Status de flux invalid.');
      flux[item.key] = draft[item.key];
    }
    payload.status_flux = flux;
  } else if (section === 'files') {
    if (draft.production !== baseline.production) payload.manual_path = cleanExplorerPath(draft.production);
    if (draft.print !== baseline.print) payload.path_nas_print = cleanExplorerPath(draft.print);
  } else if (section === 'price') {
    if (!draft.price.trim()) throw Error('Completează prețul; pentru gratuit introdu 0.');
    payload.pret_unitar = warehouseNumber(draft.price, 'Preț');
    if (!['RON', 'EUR'].includes(draft.currency)) throw Error('Alege RON sau EUR.');
    payload.moneda = draft.currency;
  } else if (section === 'unit') {
    if (!draft.unit.trim()) throw Error('Alege unitatea de bază.');
    payload.unitate_masura = draft.unit;
  } else throw Error('Acțiune necunoscută.');
  if (!Object.keys(payload).length) return current;
  return pb.collection(material ? 'materiale' : 'comenzi').update(id, payload, { requestKey: null });
}
export type QuickFormat = { id: string; nume: string; factor: string; existing: boolean; removed: boolean };
export async function saveQuickFormats(pb: PocketBase, materialId: string, rows: QuickFormat[], progress: WarehouseCreationProgress, editable: boolean) {
  if (!editable) throw Error('Nu ai drept de editare.');
  const additions = rows.filter(row => !row.existing && !row.removed).map(row => {
    if (!row.nume.trim()) throw Error('Completează denumirea formatului nou.');
    const factor = warehouseNumber(row.factor, 'Factor conversie');
    if (!factor) throw Error('Factorul formatului trebuie să fie mai mare decât zero.');
    return { ...row, factor };
  });
  for (const row of additions) {
    const id = await createWarehouseRecord(pb, 'formate', row.id, { nume: row.nume.trim(), factor_conversie: row.factor, material_id: materialId, stoc: 0 }, progress);
    const fresh = await pb.collection('formate').getOne(id, { requestKey: null });
    if (fresh.material_id !== materialId) throw Error('Formatul nu aparține materialului.');
    if (fresh.nume !== row.nume.trim() || Number(fresh.factor_conversie) !== row.factor) await pb.collection('formate').update(id, { nume: row.nume.trim(), factor_conversie: row.factor }, { requestKey: null });
  }
  // A retry also removes a new format that was created before a partial failure, then discarded by the user.
  for (const row of rows.filter(row => row.removed && (row.existing || progress[row.id]))) {
    const id = row.existing ? row.id : progress[row.id].id;
    try {
      const fresh = await pb.collection('formate').getOne(id, { requestKey: null });
      if (fresh.material_id !== materialId) throw Error('Un format de catalog sau al altui material nu poate fi șters aici.');
      await pb.collection('formate').delete(id, { requestKey: null });
    } catch (error) { if (!(error && typeof error === 'object' && 'status' in error && error.status === 404)) throw error; }
  }
}
