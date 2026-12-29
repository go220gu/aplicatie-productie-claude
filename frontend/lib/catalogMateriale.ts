import type { Currency } from './standardProducts';

export type CatalogMaterial = { id: string; nume: string; unitate_masura?: string; pret_unitar?: number; moneda?: Currency; formate_suportate?: string[] };
export type CatalogFormat = { id: string; nume: string; material_id?: string; factor_conversie?: number; pret_unitar?: number; moneda?: Currency };
export type CatalogProcess = { id: string; nume: string; um?: string; pret_implicit?: number; moneda?: Currency };
export type QuoteCatalog = { materials: CatalogMaterial[]; formats: CatalogFormat[]; processes: CatalogProcess[]; processCurrency?: Currency };

/** Keep numbers and units when comparing: PVC 3 mm must never become PVC 5 mm. */
export function catalogName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2').replace(/\bforex\b/g, 'pvc expandat').replace(/\bdibond\b/g, 'aluminiu compozit')
    .replace(/\bmilimetri\b/g, 'mm').replace(/(\d)\s*mm\b/g, '$1 mm').replace(/[^a-z0-9.]+/g, ' ').trim().replace(/\s+/g, ' ');
}
export function materialCandidates(name: string, materials: CatalogMaterial[]): CatalogMaterial[] {
  const key = catalogName(name), words = key.split(' ').filter(Boolean);
  if (!key) return [];
  const score = (other: string) => {
    const normalized = catalogName(other), tokens = normalized.split(' ');
    if (normalized === key) return 100;
    const overlap = words.filter(word => tokens.includes(word)).length;
    return overlap && (overlap / Math.min(words.length, tokens.length) >= 0.6 || key.includes(normalized) || normalized.includes(key)) ? overlap : 0;
  };
  return materials.map(material => ({ material, score: score(material.nume) })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.material);
}
export function formatsFor(material: CatalogMaterial, formats: CatalogFormat[]): CatalogFormat[] {
  return formats.filter(format => format.material_id === material.id || material.formate_suportate?.includes(format.id));
}
export function parseSheetSize(name: string): { sheetWidth: number; sheetHeight: number } | null {
  const found = name.replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/i);
  if (!found) return null;
  const a = Number(found[1]), b = Number(found[2]), unit = found[3]?.toLowerCase();
  // Without explicit units only ordinary millimetre sheet dimensions are accepted.
  if (!unit && (a < 100 || b < 100)) return null;
  const factor = unit === 'cm' ? 10 : unit === 'm' ? 1000 : 1;
  return a > 0 && b > 0 ? { sheetWidth: a * factor, sheetHeight: b * factor } : null;
}
