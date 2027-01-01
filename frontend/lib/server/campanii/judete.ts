import judete from '../../campanii/judete.json' with { type: 'json' };
import { inInele, type Judet } from '@/lib/campanii/zone';

const L = (judete as unknown as Judet[]).map(j => { const p = j.contur.flat(2); return { cod: j.cod, inele: j.contur.flat(), x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), y0: Math.min(...p.map(q => q[1])), y1: Math.max(...p.map(q => q[1])) }; }), stiute = new Map<string, string>();
/** Județul unui punct. Pe graniță sau pe malul apei, unde conturul este rotunjit, cel mai apropiat, până la vreo 5 km. */
export function judetLa(lat: number, lon: number): string {
  if (!lat && !lon) return ''; const k = `${lat},${lon}`; let v = stiute.get(k); if (v !== undefined) return v; v = L.find(j => lon >= j.x0 && lon <= j.x1 && lat >= j.y0 && lat <= j.y1 && inInele(lon, lat, j.inele))?.cod;
  if (!v) { let min = .045; v = ''; for (const j of L) { if (lon < j.x0 - .1 || lon > j.x1 + .1 || lat < j.y0 - .1 || lat > j.y1 + .1) continue; for (const r of j.inele) for (const p of r) { const d = Math.hypot((p[0] - lon) * .7, p[1] - lat); if (d < min) { min = d; v = j.cod; } } } }
  if (stiute.size > 20000) stiute.clear(); stiute.set(k, v); return v;
}
export const numeJudet = (cod: string) => judete.find(j => j.cod === cod)?.nume || cod;
