import { conturul, type Corp, type PiesaObiect, type V3 } from './constructie';

/** Desenare proprie, cu adâncime pe pixel: modelele au câteva mii de fețe, iar aplicația nu mai cară o bibliotecă 3D întreagă. */
export type Raster = { data: Uint8ClampedArray<ArrayBuffer>; latime: number; inaltime: number; scara: number; x0: number; y0: number };
export type Privire = { yaw: number; pitch: number; zoom?: number; margine?: number };
export function randeaza(c: Corp, w: number, h: number, { yaw, pitch, zoom = 1, margine = .06 }: Privire): Raster {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), m = [0, 1, 2].map(i => (c.min[i] + c.max[i]) / 2);
  const rot = (v: V3): V3 => { const x = v[0] * cy + v[2] * sy, z = v[2] * cy - v[0] * sy; return [x, v[1] * cp - z * sp, v[1] * sp + z * cp]; }, roteste = (v: V3) => rot([v[0] - m[0], v[1] - m[1], v[2] - m[2]]);
  let mx = 1e-6, my = 1e-6; for (const x of [c.min[0], c.max[0]]) for (const y of [c.min[1], c.max[1]]) for (const z of [c.min[2], c.max[2]]) { const p = roteste([x, y, z]); mx = Math.max(mx, Math.abs(p[0])); my = Math.max(my, Math.abs(p[1])); }
  const s = Math.min(w * (1 - 2 * margine) / (2 * mx), h * (1 - 2 * margine) / (2 * my)) * zoom, data = new Uint8ClampedArray(w * h * 4).fill(255), adanc = new Float32Array(w * h).fill(-Infinity), ec = (v: V3): V3 => { const p = roteste(v); return [w / 2 + p[0] * s, h / 2 - p[1] * s, p[2]]; };
  const lumina: V3 = [.35, .55, .76];
  for (const f of c.fete) {
    const n = rot(f.n); if (n[2] <= 1e-6) continue; const [a, b, d] = f.v.map(ec), aria = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(aria) < 1e-9) continue;
    const k = .62 + .38 * Math.max(0, n[0] * lumina[0] + n[1] * lumina[1] + n[2] * lumina[2]), q = parseInt(f.culoare.slice(1), 16), R = (q >> 16) * k, G = (q >> 8 & 255) * k, B = (q & 255) * k;
    const xa = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), xb = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], d[0]))), ya = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), yb = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const px = x + .5, py = y + .5, u = ((b[0] - px) * (d[1] - py) - (b[1] - py) * (d[0] - px)) / aria, v = ((d[0] - px) * (a[1] - py) - (d[1] - py) * (a[0] - px)) / aria, t = 1 - u - v; if (u < -1e-6 || v < -1e-6 || t < -1e-6) continue;
      const z = u * a[2] + v * b[2] + t * d[2], i = y * w + x; if (z <= adanc[i]) continue; adanc[i] = z; data[i * 4] = R; data[i * 4 + 1] = G; data[i * 4 + 2] = B;
    }
  }
  // O muchie se vede dacă nu stă nimic în fața ei; toleranța acoperă fețele pe care se sprijină.
  const eps = Math.hypot(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]) * .002 + 1.5 / s;
  for (const [p, q] of c.muchii) { const a = ec(p), b = ec(q), pasi = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))); if (pasi > 20000) continue;
    for (let i = 0; i <= pasi; i++) { const t = i / pasi, x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t); if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (a[2] + (b[2] - a[2]) * t < adanc[j] - eps) continue; data[j * 4] = 30; data[j * 4 + 1] = 41; data[j * 4 + 2] = 59; } }
  return { data, latime: w, inaltime: h, scara: s, x0: w / 2, y0: h / 2 };
}
export type Vedere = 'fata' | 'lateral' | 'sus';
export const VEDERI: { id: Vedere; nume: string; yaw: number; pitch: number; o: 0 | 1 | 2; v: 0 | 1 | 2; so: 1 | -1; sv: 1 | -1 }[] = [
  { id: 'fata', nume: 'Din față', yaw: 0, pitch: 0, o: 0, v: 1, so: 1, sv: 1 }, { id: 'lateral', nume: 'Din dreapta', yaw: -Math.PI / 2, pitch: 0, o: 2, v: 1, so: -1, sv: 1 }, { id: 'sus', nume: 'De sus', yaw: 0, pitch: Math.PI / 2, o: 0, v: 2, so: 1, sv: -1 },
];
export type Desen = { imagine?: Raster; caseta: { x: number; y: number; l: number; h: number }; linii: [number, number, number, number][]; cercuri: [number, number, number][]; texte: { x: number; y: number; t: string; rotit?: boolean }[] };
export const cota = (n: number) => (Math.round(n * 10) / 10).toLocaleString('ro-RO', { maximumFractionDigits: 1 });
/** Pozițiile de cotat pe o axă: marginile pieselor, fără cele prea apropiate ca să se poată citi. */
export function repere(valori: number[], min: number, max: number, spatiu: number): number[] {
  const v = [...new Set(valori.map(x => Math.round(x * 10) / 10))].filter(x => x > min + spatiu && x < max - spatiu).sort((a, b) => a - b), r = [min]; for (const x of v) if (x - r[r.length - 1] >= spatiu) r.push(x); r.push(max); return r.length > 2 && r.length <= 14 ? r : [min, max];
}
function cote(d: Desen, x: number, y: number, l: number, h: number, ro: number[], rv: number[], s: number, u: number) {
  const bate = (x: number, y: number) => d.linii.push([x - u * .3, y + u * .3, x + u * .3, y - u * .3]);
  const oriz = (r: number[], yy: number) => { d.linii.push([x, yy, x + l, yy]); r.forEach((p, i) => { const px = x + (p - r[0]) * s; d.linii.push([px, y + h + u * .3, px, yy + u * .4]); bate(px, yy); if (i) d.texte.push({ x: px - (p - r[i - 1]) * s / 2, y: yy - u * .35, t: cota(p - r[i - 1]) }); }); };
  const vert = (r: number[], xx: number) => { d.linii.push([xx, y, xx, y + h]); r.forEach((p, i) => { const py = y + h - (p - r[0]) * s; d.linii.push([x - u * .3, py, xx - u * .4, py]); bate(xx, py); if (i) d.texte.push({ x: xx - u * .35, y: py + (p - r[i - 1]) * s / 2, t: cota(p - r[i - 1]), rotit: true }); }); };
  const lo = ro.length > 2, lv = rv.length > 2; if (lo) oriz(ro, y + h + u * 1.7); oriz([ro[0], ro[ro.length - 1]], y + h + u * (lo ? 3.4 : 1.7)); if (lv) vert(rv, x - u * 1.7); vert([rv[0], rv[rv.length - 1]], x - u * (lv ? 3.4 : 1.7));
}
/** O vedere cotată, în unitățile paginii. `u` este înălțimea textului; `puncte` spune câți pixeli are o unitate. */
export function vedereCotata(c: Corp, fel: Vedere, w: number, h: number, u: number, puncte: number): Desen {
  const v = VEDERI.find(x => x.id === fel)!, L = c.max[v.o] - c.min[v.o] || 1, H = c.max[v.v] - c.min[v.v] || 1, stanga = u * 4.6, jos = u * 4.6, s = Math.min((w - stanga - u) / L, (h - jos - u) / H), l = L * s, i = H * s, x = stanga + (w - stanga - u - l) / 2, y = u + (h - jos - u - i) / 2;
  const ia = (axa: 0 | 1 | 2, semn: 1 | -1) => { const a = semn > 0 ? c.min[axa] : -c.max[axa], b = semn > 0 ? c.max[axa] : -c.min[axa]; return repere(c.cutii.flatMap(k => semn > 0 ? [k.min[axa], k.max[axa]] : [-k.max[axa], -k.min[axa]]), a, b, u * 2.4 / s); };
  const pl = Math.max(2, Math.round(l * puncte)), ph = Math.max(2, Math.round(i * puncte)), d: Desen = { imagine: randeaza(c, pl, ph, { yaw: v.yaw, pitch: v.pitch, margine: 0 }), caseta: { x, y, l, h: i }, linii: [], cercuri: [], texte: [] };
  cote(d, x, y, l, i, ia(v.o, v.so), ia(v.v, v.sv), s, u); return d;
}
/** Desenul de tăiere al unei piese plane: contur, găuri și cotele de gabarit. */
export function desenPiesa(p: PiesaObiect, w: number, h: number, u: number): Desen {
  const cilindru = p.forma === 'cilindru', c = cilindru ? [{ x: 0, y: 0 }, { x: p.latime, y: 0 }, { x: p.latime, y: p.inaltime }, { x: 0, y: p.inaltime }] : conturul(p), x0 = Math.min(...c.map(q => q.x)), x1 = Math.max(...c.map(q => q.x)), y0 = Math.min(...c.map(q => q.y)), y1 = Math.max(...c.map(q => q.y));
  const s = Math.min((w - u * 5.6) / (x1 - x0), (h - u * 5.6) / (y1 - y0)), l = (x1 - x0) * s, i = (y1 - y0) * s, x = u * 4.6 + (w - u * 5.6 - l) / 2, y = u + (h - u * 5.6 - i) / 2, d: Desen = { caseta: { x, y, l, h: i }, linii: [], cercuri: [], texte: [] };
  c.forEach((q, k) => { const r = c[(k + 1) % c.length]; d.linii.push([x + (q.x - x0) * s, y + i - (q.y - y0) * s, x + (r.x - x0) * s, y + i - (r.y - y0) * s]); });
  for (const g of p.gauri) d.cercuri.push([x + (g.x - x0) * s, y + i - (g.y - y0) * s, Math.max(g.d * s / 2, u * .08)]);
  cote(d, x, y, l, i, repere(p.gauri.length <= 8 ? p.gauri.map(g => g.x) : [], x0, x1, u * 2.4 / s), repere(p.gauri.length <= 8 ? p.gauri.map(g => g.y) : [], y0, y1, u * 2.4 / s), s, u); return d;
}
