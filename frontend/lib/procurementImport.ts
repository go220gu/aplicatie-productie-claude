import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';
import type { MaterialEstimare } from './estimateTypes';

/** Mutates only the caller's isolated import draft. */
export function mergeEstimateMaterials(
  draft: AprovRow[], materials: MaterialEstimare[], calculationQty: number, orderQty: number, source: string
) {
  for (const mat of materials) {
    const quantity = ((mat.cantitate_necesara || 0) / calculationQty) * orderQty;
    const format = mat.format || mat.um || 'buc';
    const existing = draft.find(row =>
      row.nume.toLowerCase() === mat.nume.toLowerCase() &&
      ((row.format || '').toLowerCase() === format.toLowerCase() || (!row.format && !mat.format && !mat.um))
    );
    if (existing) {
      existing.cantitate += quantity;
    } else {
      draft.push({
        id: Math.random().toString(), nume: mat.nume, format,
        cantitate: Number(quantity.toFixed(2)), status: 'necomandat',
        eta: '', furnizor: '', sursa_articol: source
      });
    }
  }
  return materials.length;
}

export const MAX_PROCUREMENT_ROWS = 2000;
export type ProcurementImportCurrency = 'EUR' | 'RON';
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function procurementImportSource(raw: unknown): Record<string, unknown>[] {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { throw Error('Necesarul comenzii sursă are un format nevalid.'); }
  }
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw) || raw.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw Error('Necesarul comenzii sursă are un format nevalid.');
  if (raw.length > MAX_PROCUREMENT_ROWS) throw Error(`Se pot importa maximum ${MAX_PROCUREMENT_ROWS} de materiale.`);
  return raw as Record<string, unknown>[];
}
export function procurementImportCurrency(raw: unknown): ProcurementImportCurrency {
  return object(raw).moneda_preturi === 'RON' ? 'RON' : 'EUR';
}
function amount(raw: unknown, fallback: number, label: string) {
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'string' && !raw.trim()) return fallback;
  if (typeof raw !== 'number' && typeof raw !== 'string') throw Error(`${label} nu este validă în comanda sursă.`);
  const value = typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : raw;
  if (!Number.isFinite(value) || value < 0) throw Error(`${label} nu este validă în comanda sursă.`);
  return value;
}

/** Copy requirements only. Receipt/invoice/reservation identities and stock state
 * belong to the old order and must never cross this boundary. */
export function cloneProcurementImport(raw: unknown, options: { current: AprovRow[]; sourceCurrency: ProcurementImportCurrency; targetCurrency: ProcurementImportCurrency; copyPrices?: boolean; newId?: () => string }): AprovRow[] {
  const source = procurementImportSource(raw);
  if (options.current.length + source.length > MAX_PROCUREMENT_ROWS) throw Error(`Lista rezultată ar depăși limita de ${MAX_PROCUREMENT_ROWS} de materiale. Nu s-a importat nimic.`);
  if (options.copyPrices && options.sourceCurrency !== options.targetCurrency) throw Error('Prețurile pot fi copiate numai când monedele celor două comenzi coincid.');
  const used = new Set([...options.current.map(row => row.id), ...source.flatMap(row => typeof row.id === 'string' ? [row.id] : [])]);
  const createId = options.newId || (() => crypto.randomUUID());
  return source.map((row, index) => {
    let id = '';
    for (let attempt = 0; attempt < 20; attempt++) { const next = createId(); if (next && next.length <= 100 && !used.has(next)) { id = next; used.add(id); break; } }
    if (!id) throw Error('Nu am putut genera identificatori noi. Reîncearcă importul.');
    const result: AprovRow = { id, nume: typeof row.nume === 'string' ? row.nume : '', format: typeof row.format === 'string' ? row.format : '', cantitate: amount(row.cantitate, 1, `Cantitatea rândului ${index + 1}`), status: 'necomandat', furnizor: typeof row.furnizor === 'string' ? row.furnizor : '' };
    for (const field of ['cod_produs', 'observatii', 'sursa_articol'] as const) if (typeof row[field] === 'string') result[field] = row[field];
    if (Array.isArray(row.link_achizitie)) result.link_achizitie = row.link_achizitie.filter((value): value is string => typeof value === 'string');
    if (options.copyPrices && row.pret_unitate !== undefined && row.pret_unitate !== null && row.pret_unitate !== '' && !(typeof row.pret_unitate === 'string' && !row.pret_unitate.trim())) result.pret_unitate = amount(row.pret_unitate, 0, `Valoarea prețului rândului ${index + 1}`);
    return result;
  });
}

/** Run inside setRows(current => ...) so edits made while the popup is open survive. */
export function appendProcurementImport(current: AprovRow[], imported: AprovRow[]): AprovRow[] {
  if (current.length + imported.length > MAX_PROCUREMENT_ROWS) throw Error(`Lista rezultată ar depăși limita de ${MAX_PROCUREMENT_ROWS} de materiale. Nu s-a importat nimic.`);
  const used = new Set(current.map(row => row.id));
  if (imported.some(row => { if (!row.id || used.has(row.id)) return true; used.add(row.id); return false; })) throw Error('Importul conține identificatori deja folosiți. Reîncearcă importul.');
  return [...current, ...imported];
}
