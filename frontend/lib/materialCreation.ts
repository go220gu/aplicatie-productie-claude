import type PocketBase from 'pocketbase';
import { catalogName, materialCandidates, parseSheetSize, type CatalogMaterial, type CatalogFormat } from './catalogMateriale';

export type MaterialCreationValues = {
  name: string; categoryId: string; unit: string; price: number | null; currency: 'EUR' | 'RON'; productCode?: string;
  formats: { key: string; name: string; factor: number | null }[];
};
export type CreatedWarehouseMaterial = CatalogMaterial & { categorie_id?: string; cod_produs?: string };
export type MaterialCreationResult = { material: CreatedWarehouseMaterial; formats: CatalogFormat[] };
/** Retained by the dialog until it closes, so retry never creates the material twice. */
export type MaterialCreationProgress = { material?: CreatedWarehouseMaterial; formats: Record<string, CatalogFormat>; complete?: boolean };
export class MaterialDuplicateError extends Error {
  constructor(readonly candidates: CatalogMaterial[], readonly exact: boolean) {
    super(exact ? 'Există deja un material cu această denumire. Selectează materialul existent.' : 'Există materiale cu denumiri apropiate. Verifică lista și confirmă numai dacă materialul este diferit.');
  }
}
export const MATERIAL_UNITS = ['buc', 'mp', 'ml', 'kg', 'l', 'm²', 'cutie', 'rol', 'set'];
export function inferMaterialFormatFactor(name: string, unit: string): number | null {
  const size = parseSheetSize(name);
  if (size && /^(mp|m²|m2)$/i.test(unit)) return size.sheetWidth * size.sheetHeight / 1e6;
  return unit === 'buc' ? 1 : null;
}
export function validateMaterialCreation(input: MaterialCreationValues) {
  const name = input.name.trim(), unit = input.unit.trim();
  if (name.length < 2 || name.length > 200 || !MATERIAL_UNITS.includes(unit)) throw new Error('Completează denumirea și unitatea de măsură de bază.');
  if (!['EUR', 'RON'].includes(input.currency) || input.price !== null && (!Number.isFinite(input.price) || input.price < 0 || input.price > 1e9)) throw new Error('Prețul trebuie să fie pozitiv sau lăsat gol.');
  const keys = new Set<string>(), names = new Set<string>();
  const formats = input.formats.map(format => {
    const name = format.name.trim(), factor = format.factor ?? inferMaterialFormatFactor(name, unit), size = parseSheetSize(name);
    const identity = size ? [size.sheetWidth, size.sheetHeight].sort((a, b) => a - b).join('x') : catalogName(name);
    if (!format.key || keys.has(format.key) || names.has(identity)) throw new Error('Elimină formatele duplicate din listă.');
    if (!name || name.length > 200 || factor === null || !Number.isFinite(factor) || factor <= 0 || factor > 1e9) throw new Error('Fiecare format trebuie să aibă o denumire și un factor de conversie pozitiv.');
    const inferred = inferMaterialFormatFactor(name, unit);
    if (size && /^(mp|m²|m2)$/i.test(unit) && inferred !== null && Math.abs(factor - inferred) > Math.max(1e-6, inferred * 1e-6)) throw new Error(`Factorul pentru „${name}” trebuie să fie ${inferred} ${unit} / format.`);
    keys.add(format.key); names.add(identity);
    return { ...format, name, factor };
  });
  return { ...input, name, unit, formats };
}
export async function createWarehouseMaterial(pb: PocketBase, input: MaterialCreationValues, progress: MaterialCreationProgress, allowSimilar = false): Promise<MaterialCreationResult> {
  const values = validateMaterialCreation(input);
  if (!progress.material) {
    const current = await pb.collection('materiale').getFullList<CatalogMaterial>({ fields: 'id,nume,unitate_masura', requestKey: null });
    const candidates = materialCandidates(values.name, current), exact = candidates.some(candidate => catalogName(candidate.nume) === catalogName(values.name));
    if (exact || candidates.length && !allowSimilar) throw new MaterialDuplicateError(candidates, exact);
    const record = await pb.collection('materiale').create({ nume: values.name, categorie_id: values.categoryId || '', unitate_masura: values.unit, pret_unitar: values.price ?? 0, moneda: values.currency, stoc_curent: 0, ...(values.productCode?.trim() ? { cod_produs: values.productCode.trim() } : {}) });
    progress.material = { id: record.id, nume: record.nume, categorie_id: record.categorie_id, unitate_masura: record.unitate_masura, pret_unitar: record.pret_unitar, moneda: record.moneda };
  }
  if (values.productCode?.trim()) {
    const record = await pb.collection('materiale').update(progress.material.id, { cod_produs: values.productCode.trim() });
    if (record.cod_produs !== values.productCode.trim()) throw Error('Adaugă câmpul text cod_produs în colecția materiale din PocketBase, apoi reîncearcă.');
    progress.material.cod_produs = record.cod_produs;
  }
  for (const format of values.formats) {
    if (progress.formats[format.key]) continue;
    const record = await pb.collection('formate').create({ nume: format.name, factor_conversie: format.factor, material_id: progress.material.id, stoc: 0 });
    progress.formats[format.key] = { id: record.id, nume: record.nume, factor_conversie: record.factor_conversie, material_id: progress.material.id };
  }
  const formats = values.formats.map(format => progress.formats[format.key]);
  if (!progress.complete && formats.length) await pb.collection('materiale').update(progress.material.id, { formate_suportate: formats.map(format => format.id) });
  progress.complete = true;
  return { material: progress.material, formats };
}
