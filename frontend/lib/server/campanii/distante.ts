import type { Drum } from '@/lib/campanii/trasee';
import { kmDrept } from '@/lib/campanii/tipuri';
import { distante } from '../harta';

/** Distanțele calculate se țin minte cât merge serverul: o mutare de mână nu le mai calculează. O pereche stă într-un singur număr. */
const loc = globalThis as unknown as { __campaniiDrum?: Map<string, Map<string, number>> }, memorie = loc.__campaniiDrum ??= new Map(), MAX = 1_500_000, B = 2 ** 22;
export type Punct2 = { lat: number; lon: number };
export const cheie = (p: Punct2) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
const despacheteaza = (n: number): Drum => ({ metri: n % B, secunde: Math.floor(n / B) });
/** Locurile fără drum pe hartă primesc o estimare din linia dreaptă. */
const estimare = (a: Punct2, b: Punct2): Drum => { const km = kmDrept(a, b) * 1.4; return { metri: Math.round(km * 1000), secunde: Math.round(km / 50 * 3600) }; };
function rand(a: Punct2, spre: readonly Punct2[]) {
  const k = cheie(a), r = memorie.get(k) || new Map<string, number>(), lipsa = [...new Map(spre.map(p => [cheie(p), p])).entries()].filter(([c]) => c !== k && !r.has(c)); if (lipsa.length) { const d = distante(a, lipsa.map(x => x[1])); lipsa.forEach(([c, p], i) => { const x = d[i] || estimare(a, p); r.set(c, Math.min(x.secunde, 1e6) * B + Math.min(x.metri, B - 1)); }); }
  memorie.delete(k); memorie.set(k, r); let n = 0; for (const x of memorie.values()) n += x.size; for (const q of memorie.keys()) { if (n <= MAX || q === k) break; n -= memorie.get(q)!.size; memorie.delete(q); } return lipsa.length > 0;
}
export const lipsesc = (puncte: readonly Punct2[]) => { const u = [...new Map(puncte.map(p => [cheie(p), p])).values()], k = u.map(cheie); return { toate: u, fara: u.filter((p, i) => { const r = memorie.get(k[i]); return !r || k.some((c, j) => j !== i && !r.has(c)); }) }; };
/** Calculează cât încape în timpul dat, ca cererea să rămână scurtă și serverul liber. */
export async function calculeaza(grupe: readonly (readonly Punct2[])[], ms = 1500) {
  const pana = Date.now() + ms; let total = 0, ramase = 0; for (const g of grupe) { const { toate, fara } = lipsesc(g); if (toate.length < 2) continue; total += toate.length; let i = 0; for (; i < fara.length && Date.now() < pana; i++) { rand(fara[i], toate); await new Promise(r => setImmediate(r)); } ramase += fara.length - i; } return { total, gata: total - ramase };
}
export function distanta(puncte: ReadonlyMap<string, Punct2>) {
  return (a: string, b: string): Drum => { const x = puncte.get(a)!, y = puncte.get(b)!, k = cheie(x), c = cheie(y); if (k === c) return { metri: 0, secunde: 0 }; if (!memorie.get(k)?.has(c)) rand(x, [y]); return despacheteaza(memorie.get(k)!.get(c)!); };
}
