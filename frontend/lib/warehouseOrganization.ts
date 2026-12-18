import type PocketBase from 'pocketbase';
import { createWarehouseRecord, type WarehouseCreationProgress } from './warehouseSaving';

export type WarehouseCategory = { id: string; nume: string; parent_id?: string };
export function categoryPath(categories: WarehouseCategory[], id: string): string {
  const byId = new Map(categories.map(category => [category.id, category]));
  const names: string[] = [], seen = new Set<string>();
  while (byId.has(id) && !seen.has(id)) { seen.add(id); const category = byId.get(id)!; names.unshift(category.nume); id = category.parent_id || ''; }
  return names.join(' / ');
}
export function categoryBranch(categories: WarehouseCategory[], id: string): Set<string> {
  const ids = new Set([id]);
  let changed = true;
  while (changed) { changed = false; for (const category of categories) if (category.parent_id && ids.has(category.parent_id) && !ids.has(category.id)) { ids.add(category.id); changed = true; } }
  return ids;
}
export function categoryTree(categories: WarehouseCategory[]): (WarehouseCategory & { depth: number; label: string })[] {
  const result: (WarehouseCategory & { depth: number; label: string })[] = [], seen = new Set<string>();
  const sorted = [...categories].sort((a, b) => a.nume.localeCompare(b.nume, 'ro'));
  const visit = (category: WarehouseCategory, depth: number) => { if (seen.has(category.id)) return; seen.add(category.id); result.push({ ...category, depth, label: categoryPath(categories, category.id) }); for (const child of sorted) if (child.parent_id === category.id) visit(child, depth + 1); };
  for (const category of sorted) if (!category.parent_id || !categories.some(parent => parent.id === category.parent_id)) visit(category, 0);
  for (const category of sorted) visit(category, 0); // Tolerate legacy cycles without hiding data.
  return result;
}

export type WarehouseCategoryNode = WarehouseCategory & { label: string; children: WarehouseCategoryNode[] };
/** Build from the cycle-safe traversal, so every category appears exactly once. */
export function categoryForest(categories: WarehouseCategory[]): WarehouseCategoryNode[] {
  const roots: WarehouseCategoryNode[] = [], stack: WarehouseCategoryNode[] = [];
  for (const category of categoryTree(categories)) {
    const node: WarehouseCategoryNode = { ...category, children: [] };
    stack.length = category.depth;
    const parent = stack[category.depth - 1];
    if (parent) parent.children.push(node); else roots.push(node);
    stack[category.depth] = node;
  }
  return roots;
}

type CopySnapshot = { material: Record<string, unknown>; formats: Record<string, unknown>[]; target: string };
export type WarehouseCopyProgress = { snapshot?: CopySnapshot; created: WarehouseCreationProgress };
/** Retry a partial copy with the same IDs. Stock, movements, alerts and images are never duplicated. */
export async function copyWarehouseMaterial(pb: PocketBase, sourceId: string, target: string, progress: WarehouseCopyProgress) {
  if (progress.snapshot && progress.snapshot.target !== target) throw Error('Continuă copia începută în aceeași categorie înainte să schimbi destinația.');
  if (!progress.snapshot) {
    const [material, formats] = await Promise.all([pb.collection('materiale').getOne(sourceId, { requestKey: null }), pb.collection('formate').getFullList({ filter: pb.filter('material_id={:id}', { id: sourceId }), requestKey: null })]);
    progress.snapshot = { material, formats, target };
  }
  const { material, formats } = progress.snapshot;
  const supported = Array.isArray(material.formate_suportate) ? material.formate_suportate as string[] : [];
  const id = await createWarehouseRecord(pb, 'materiale', 'material', { nume: `${String(material.nume)} (copie)`, cod_produs: material.cod_produs || '', categorie_id: target, pret_unitar: material.pret_unitar || 0, moneda: material.moneda || 'EUR', unitate_masura: material.unitate_masura || 'buc', stoc_curent: 0 }, progress.created);
  const ownIds = new Map<string, string>();
  for (const format of formats) {
    const copiedId = await createWarehouseRecord(pb, 'formate', `format:${format.id}`, { nume: format.nume, material_id: id, factor_conversie: format.factor_conversie, pret_unitar: format.pret_unitar || 0, moneda: format.moneda || material.moneda || 'EUR', stoc: 0 }, progress.created);
    ownIds.set(String(format.id), copiedId);
  }
  const record = await pb.collection('materiale').update(id, { cod_produs: material.cod_produs || '', formate_suportate: supported.map(formatId => ownIds.get(formatId) || formatId) }, { requestKey: null });
  if (material.cod_produs && record.cod_produs !== material.cod_produs) throw Error('Codul nu a fost păstrat. Verifică existența câmpului cod_produs în PocketBase.');
  return id;
}

/** A failed deletion must not leave a material with half its formats removed. */
export async function deleteWarehouseMaterial(pb: PocketBase, id: string) {
  const [formats, alerts] = await Promise.all([pb.collection('formate').getFullList({ filter: pb.filter('material_id={:id}', { id }), requestKey: null }), pb.collection('material_stock_alerts').getFullList({ filter: pb.filter('material_id={:id}', { id }), requestKey: null })]);
  const batch = pb.createBatch();
  for (const format of formats) batch.collection('formate').delete(format.id);
  for (const alert of alerts) batch.collection('material_stock_alerts').delete(alert.id);
  batch.collection('materiale').delete(id);
  try { await batch.send(); }
  catch (error) {
    try { await pb.collection('materiale').getOne(id, { requestKey: null }); }
    catch (readError) { if (readError && typeof readError === 'object' && 'status' in readError && readError.status === 404) return; }
    throw error;
  }
}
