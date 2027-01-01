import { catalogName } from '../catalogMateriale';
import { cuvinte, potrivire } from './cautare';

/** Un rând de deviz, al omului sau al modelului, cu aceleași câmpuri. */
export type RandDeviz = { zona: 'material' | 'proces'; nume: string; format: string; cantitate: number | null; um: string; valoare: number | null; moneda: string };
export type Comparatie = { materiale: { gasite: number; din: number }; procese: { gasite: number; din: number }; cantitati: { bune: number; din: number }; inPlus: number; cost: number | null; scor: number; lipsa: string[] };
/** Cantitățile se compară numai când se socotesc la fel; o coală și un metru pătrat nu sunt același lucru. */
const TOLERANTA = .2;
const apropiat = (a: RandDeviz, b: RandDeviz) => { if (a.zona !== b.zona) return 0; if (catalogName(a.nume) === catalogName(b.nume)) return 100; const x = cuvinte(a.nume), y = cuvinte(b.nume), gros = (c: string[]) => c.filter(z => Number(z) < 100).join(); if (a.zona === 'material' && gros(x.cifre) !== gros(y.cifre)) return 0; const s = Math.min(potrivire(x, b.nume), potrivire(y, a.nume)); return s >= 2.5 && x.cuvinte.filter(c => y.cuvinte.includes(c)).length * 2 >= Math.max(x.cuvinte.length, y.cuvinte.length) ? s : 0; };
/** Cât de aproape a ajuns modelul de devizul făcut de om: jumătate din notă ține de materiale, restul de cantități și procese. */
export function compara(om: RandDeviz[], ai: RandDeviz[], curs: number): Comparatie {
  const luate = new Set<number>(), perechi = om.map(r => { let bun = -1, s = 0; ai.forEach((x, i) => { const p = luate.has(i) ? 0 : apropiat(r, x); if (p > s) { s = p; bun = i; } }); if (bun >= 0) luate.add(bun); return { r, x: bun >= 0 ? ai[bun] : null }; });
  const zona = (z: RandDeviz['zona']) => { const p = perechi.filter(y => y.r.zona === z); return { gasite: p.filter(y => y.x).length, din: p.length }; }, um = (r: RandDeviz) => `${r.um.toLowerCase().replace(/\.$/, '')}|${catalogName(r.format)}`;
  const masurate = perechi.filter(p => p.x && p.r.cantitate && um(p.r) === um(p.x)), bune = masurate.filter(p => p.x!.cantitate && Math.abs(p.x!.cantitate / p.r.cantitate! - 1) <= TOLERANTA).length;
  const lei = (l: RandDeviz[]) => l.reduce((s, r) => s + (r.valoare || 0) * (r.moneda === 'RON' ? 1 : curs), 0), totalOm = lei(om), totalAi = lei(ai), m = zona('material'), p = zona('proces'), parti: [number, number][] = [[.5, m.din ? m.gasite / m.din : -1], [.25, masurate.length ? bune / masurate.length : -1], [.25, p.din ? p.gasite / p.din : -1]], valabile = parti.filter(x => x[1] >= 0), greutate = valabile.reduce((s, x) => s + x[0], 0);
  return { materiale: m, procese: p, cantitati: { bune, din: masurate.length }, inPlus: ai.length - luate.size, cost: totalOm > 0 && ai.length ? Math.round(100 * (totalAi / totalOm - 1)) : null, scor: greutate ? Math.round(100 * valabile.reduce((s, x) => s + x[0] * x[1], 0) / greutate) : 0, lipsa: perechi.filter(x => !x.x).map(x => x.r.nume).slice(0, 12) };
}
