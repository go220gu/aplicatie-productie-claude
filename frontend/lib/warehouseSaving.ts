import type PocketBase from 'pocketbase';
import { inferFactorFromFormatName } from './magazieFormate';

type CreatedEntry = { id: string; complete: boolean };
export type WarehouseCreationProgress = Record<string, CreatedEntry>;
export type WarehouseMaterialDraft = {
  name: string; categoryId: string; price: string; unit: string; supported: string[]; productCode?: string;
  formats: { id: string; nume: string; factor: string; stoc: string }[];
};
export function warehouseNumber(value: string, label: string, fallback = 0): number {
  const number = value.trim() ? Number(value.replace(',', '.')) : fallback;
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label}: introdu un număr valid, cel puțin zero.`);
  return number;
}
const status = (error: unknown) => error && typeof error === 'object' && 'status' in error ? error.status : undefined;

/** Retain a client-generated PocketBase ID to recover a lost create response safely. */
export async function createWarehouseRecord(pb: PocketBase, collection: string, key: string, payload: Record<string, unknown>, progress: WarehouseCreationProgress): Promise<string> {
  const entry = progress[key] ||= { id: crypto.randomUUID().replace(/-/g, '').slice(0, 15), complete: false };
  if (entry.complete) return entry.id;
  const verify = (record: Record<string, unknown>) => {
    if (record.nume !== payload.nume || payload.material_id && record.material_id !== payload.material_id) throw new Error('Înregistrarea existentă nu corespunde încercării de salvare. Verifică datele înainte de a continua.');
    entry.complete = true;
  };
  try {
    verify(await pb.collection(collection).getOne(entry.id, { requestKey: null }));
    return entry.id;
  } catch (error) { if (status(error) !== 404) throw error; }
  try {
    verify(await pb.collection(collection).create({ ...payload, id: entry.id }, { requestKey: null }));
  } catch (error) {
    try { verify(await pb.collection(collection).getOne(entry.id, { requestKey: null })); }
    catch { throw error; }
  }
  return entry.id;
}

export function validateWarehouseMaterial(draft: WarehouseMaterialDraft) {
  if (!draft.name.trim() || !draft.categoryId) throw new Error('Completează denumirea și categoria materialului.');
  const price = warehouseNumber(draft.price, 'Preț');
  const formats = draft.formats.filter(row => row.nume.trim() || row.factor.trim() || warehouseNumber(row.stoc, 'Stoc format') !== 0).map(row => {
    if (!row.nume.trim()) throw new Error('Completează denumirea fiecărui format început.');
    const factor = warehouseNumber(row.factor, 'Factor format', inferFactorFromFormatName(row.nume, draft.unit));
    if (!factor) throw new Error('Factorul formatului trebuie să fie mai mare decât zero.');
    return { ...row, nume: row.nume.trim(), factor, stoc: warehouseNumber(row.stoc, 'Stoc format') };
  });
  return { price, formats };
}
export async function saveWarehouseMaterialDraft(pb: PocketBase, draft: WarehouseMaterialDraft, progress: WarehouseCreationProgress) {
  const { price, formats } = validateWarehouseMaterial(draft);
  const id = await createWarehouseRecord(pb, 'materiale', 'material', {
    nume: draft.name.trim(), categorie_id: draft.categoryId, pret_unitar: price, unitate_masura: draft.unit, ...(draft.productCode?.trim() ? { cod_produs: draft.productCode.trim() } : {}),
    moneda: 'EUR', stoc_curent: 0, ...(draft.supported.length ? { formate_suportate: draft.supported } : {}),
  }, progress);
  if (draft.productCode?.trim()) {
    const record = await pb.collection('materiale').update(id, { cod_produs: draft.productCode.trim() }, { requestKey: null });
    if (record.cod_produs !== draft.productCode.trim()) throw Error('Adaugă câmpul text cod_produs în colecția materiale din PocketBase, apoi reîncearcă salvarea.');
  }
  for (const format of formats) await createWarehouseRecord(pb, 'formate', `format:${format.id}`, { nume: format.nume, material_id: id, factor_conversie: format.factor, stoc: format.stoc }, progress);
  return id;
}
