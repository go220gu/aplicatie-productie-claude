import { bani, numar } from './comercial';

/** O comandă este din iBee numai dacă a venit prin extensie: atunci are legătura paginii de unde a fost citită. */
export const legaturaIbee = (v: unknown) => { const t = typeof v === 'string' ? v.trim() : ''; return /^https:\/\/([\w-]+\.)*ibee\.ro\//i.test(t) ? t : ''; };
export type ValoareIbee = { net: number; brut: number; moneda: 'RON' | 'EUR' };
type Import = { valoareFaraTva?: unknown; valoareCuTva?: unknown; valoareTotala?: unknown; moneda?: unknown };
const suma = (v: unknown) => numar(typeof v === 'string' ? v.replace(/[^\d.,-]/g, '') : v) ?? 0;
/** Extensiile vechi trimit numai totalul cu TVA, cu moneda în același text; partea fără TVA se calculează cu cota firmei. */
export function valoareDinImport(d: Import, tva = 21): ValoareIbee | null {
  const moneda = /EUR/i.test(`${d.moneda || ''} ${d.valoareTotala || ''}`) ? 'EUR' : 'RON', brut = suma(d.valoareCuTva) || suma(d.valoareTotala), net = suma(d.valoareFaraTva) || bani(brut / (1 + tva / 100));
  return net > 0 ? { net: bani(net), brut: bani(brut || net), moneda } : null;
}
type Linie = { denumire?: unknown; descriere?: unknown; cantitate?: unknown; um?: unknown; valoare?: unknown; pret?: unknown };
export const liniiDinImport = (linii: unknown) => (Array.isArray(linii) ? linii as Linie[] : []).map((l, k) => {
  const cantitate = numar(l.cantitate) || 1, valoare = suma(l.valoare);
  return { id: k + 1, denumire: String(l.denumire || ''), descriere: String(l.descriere || ''), cantitate, um: String(l.um || 'buc').toLowerCase(), pret: valoare > 0 ? valoare / cantitate : suma(l.pret) };
});
