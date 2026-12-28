import type PocketBase from 'pocketbase';

export type StockAdjustment = {
  operationId: string; materialId: string; formatId?: string; expected: number; value: number; label?: string;
  patch?: { pret_unitar?: number; unitate_masura?: string; cod_produs?: string; categorie_id?: string };
};
const quantity = (value: number) => Math.round(value * 1e6) / 1e6;
const status = (error: unknown) => error && typeof error === 'object' && 'status' in error ? Number(error.status) : 0;
const validId = (id: string) => /^[a-z0-9]{15}$/.test(id);
export function parseWarehouseStock(value: string): number {
  const number = Number(value.trim().replace(',', '.'));
  if (!value.trim() || !Number.isFinite(number) || number < 0 || number > 1e12) throw Error('Introdu un stoc valid, cel puțin zero. Pentru golire, scrie explicit 0.');
  return quantity(number);
}

/** Stock delta and movement share one transaction; the movement ID makes a retry idempotent. */
export async function adjustWarehouseStock(pb: PocketBase, input: StockAdjustment) {
  if (![input.operationId, input.materialId, ...(input.formatId ? [input.formatId] : [])].every(validId)) throw Error('Identificarea materialului sau a ajustării este invalidă.');
  if (![input.expected, input.value].every(number => Number.isFinite(number) && number >= 0 && number <= 1e12)) throw Error('Stoc invalid.');
  const actorId = pb.authStore.record?.id || pb.authStore.model?.id;
  if (!actorId) throw Error('Autentifică-te înainte de modificarea stocului.');
  const collection = input.formatId ? 'formate' : 'materiale', id = input.formatId || input.materialId, field = input.formatId ? 'stoc' : 'stoc_curent';
  const delta = quantity(input.value - input.expected);
  if (!delta) {
    const current = await pb.collection(collection).getOne(id, { requestKey: null });
    if (input.formatId && current.material_id !== input.materialId) throw Error('Formatul nu aparține acestui material.');
    return input.patch && Object.keys(input.patch).length ? pb.collection(collection).update(id, input.patch, { requestKey: null }) : current;
  }
  const optionalMovement = async () => {
    try { return await pb.collection('stoc_miscari').getOne(input.operationId, { requestKey: null }); }
    catch (error) { if (status(error) === 404) return null; throw error; }
  };
  const verifyMovement = (movement: Record<string, unknown>) => {
    if (movement.material_id !== input.materialId || String(movement.format_id || '') !== (input.formatId || '') || movement.user_id !== actorId || movement.tip !== (delta > 0 ? 'intrare' : 'iesire') || quantity(Number(movement.cantitate)) !== Math.abs(delta)) throw Error('Ajustarea existentă nu corespunde acestei modificări. Reîncarcă magazia.');
  };
  const previous = await optionalMovement();
  if (previous) { verifyMovement(previous); return input.patch && Object.keys(input.patch).length ? pb.collection(collection).update(id, input.patch, { requestKey: null }) : pb.collection(collection).getOne(id, { requestKey: null }); }
  const current = await pb.collection(collection).getOne(id, { requestKey: null });
  if (input.formatId && current.material_id !== input.materialId) throw Error('Formatul nu aparține acestui material. Activează un format propriu înainte de a-i schimba stocul.');
  if (quantity(Number(current[field]) || 0) !== quantity(input.expected)) throw Error('Stocul a fost schimbat între timp. Reîncarcă magazia și verifică noua cantitate înainte de ajustare.');
  const batch = pb.createBatch();
  batch.collection(collection).update(id, { ...input.patch, [`${field}+`]: delta });
  batch.collection('stoc_miscari').create({ id: input.operationId, material_id: input.materialId, ...(input.formatId ? { format_id: input.formatId } : {}), tip: delta > 0 ? 'intrare' : 'iesire', cantitate: Math.abs(delta), user_id: actorId, ...(input.label ? { lucrare: input.label } : {}) });
  try { await batch.send(); }
  catch (error) { const committed = await optionalMovement(); if (!committed) throw error; verifyMovement(committed); }
  return pb.collection(collection).getOne(id, { requestKey: null });
}
