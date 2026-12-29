import { l, o } from './propunere';

/** Piesele unui obiect, cu locul lor. Milimetri: x spre dreapta, y în sus, z spre privitor. */
export type Punct = { x: number; y: number };
export type PiesaObiect = { cod: string; nume: string; material: string; forma: 'placa' | 'cilindru'; plan: 'frontal' | 'orizontal' | 'lateral'; latime: number; inaltime: number; grosime: number; x: number; y: number; z: number; inclinare: number; bucati: number; pas: { x: number; y: number; z: number }; contur: Punct[]; gauri: { x: number; y: number; d: number }[]; culoare: string; nota: string };
export type Constructie = { raspuns: string; titlu: string; piese: PiesaObiect[]; montaj: string[]; verificari: string[] };
const s = { type: 'string' }, nr = { type: 'number' };
export const SCHEMA_CONSTRUCTIE = o({ raspuns: s, titlu: s, montaj: l(s), verificari: l(s), piese: l(o({
  cod: s, nume: s, material: s, forma: { type: 'string', enum: ['placa', 'cilindru'] }, plan: { type: 'string', enum: ['frontal', 'orizontal', 'lateral'] }, latime: nr, inaltime: nr, grosime: nr, x: nr, y: nr, z: nr, inclinare: nr, bucati: nr, pas: o({ x: nr, y: nr, z: nr }),
  contur: l(o({ x: nr, y: nr })), gauri: l(o({ x: nr, y: nr, d: nr })), culoare: s, nota: s,
})) });
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}, lista = (v: unknown) => Array.isArray(v) ? v : [], t = (v: unknown, m = 300) => typeof v === 'string' ? v.trim().slice(0, m) : '';
const n = (v: unknown, m = 1e5) => { const x = Number(v); return Number.isFinite(x) && Math.abs(x) <= m ? Math.round(x * 100) / 100 : 0; };
export function citesteConstructie(v: unknown): Constructie {
  const d = obiect(v), piese = lista(d.piese).slice(0, 200).map(obiect).flatMap((p, i): PiesaObiect[] => {
    const latime = n(p.latime), inaltime = n(p.inaltime), forma = p.forma === 'cilindru' ? 'cilindru' as const : 'placa' as const, grosime = forma === 'cilindru' ? latime : n(p.grosime); if (!(latime > 0) || !(inaltime > 0) || !(grosime > 0)) return [];
    const pas = obiect(p.pas), contur = lista(p.contur).slice(0, 400).map(obiect).map(q => ({ x: n(q.x), y: n(q.y) }));
    return [{ cod: t(p.cod, 12) || `P${i + 1}`, nume: t(p.nume, 120) || `Piesa ${i + 1}`, material: t(p.material, 160), forma, plan: p.plan === 'orizontal' || p.plan === 'lateral' ? p.plan : 'frontal', latime, inaltime, grosime, x: n(p.x), y: n(p.y), z: n(p.z), inclinare: Math.max(-90, Math.min(90, n(p.inclinare))), bucati: Math.max(1, Math.min(200, Math.round(n(p.bucati)))), pas: { x: n(pas.x), y: n(pas.y), z: n(pas.z) },
      contur: contur.length >= 3 && Math.abs(arie(contur)) > 1 ? contur : [], gauri: lista(p.gauri).slice(0, 200).map(obiect).map(g => ({ x: n(g.x), y: n(g.y), d: n(g.d) })).filter(g => g.d > 0 && g.x >= 0 && g.y >= 0 && g.x <= latime && g.y <= inaltime), culoare: /^#[0-9a-f]{6}$/i.test(t(p.culoare)) ? t(p.culoare) : '#cbd5e1', nota: t(p.nota, 400) }];
  });
  if (!piese.length) throw new Error('Asistentul nu a dat nicio piesă cu dimensiuni complete. Precizează cotele și încearcă din nou.');
  return { raspuns: t(d.raspuns, 8000), titlu: t(d.titlu, 180) || 'Produs', piese, montaj: lista(d.montaj).map(x => t(x, 600)).filter(Boolean).slice(0, 40), verificari: lista(d.verificari).map(x => t(x, 600)).filter(Boolean).slice(0, 40) };
}
const arie = (p: Punct[]) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q.x * r.y - r.x * q.y; }, 0) / 2;
export const conturul = (p: PiesaObiect): Punct[] => { const c = p.contur.length ? p.contur : [{ x: 0, y: 0 }, { x: p.latime, y: 0 }, { x: p.latime, y: p.inaltime }, { x: 0, y: p.inaltime }]; return arie(c) < 0 ? [...c].reverse() : c; };

/** Triunghiuri pentru un contur simplu, prin tăierea urechilor. */
export function triunghiuri(c: Punct[]): [number, number, number][] {
  const i = c.map((_, k) => k), r: [number, number, number][] = [], cr = (a: Punct, b: Punct, d: Punct) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x); let paza = 0;
  while (i.length > 3 && paza++ < 20000) {
    let taiat = false;
    for (let k = 0; k < i.length; k++) { const a = i[(k + i.length - 1) % i.length], b = i[k], d = i[(k + 1) % i.length]; const q = cr(c[a], c[b], c[d]); if (q < 1e-9) { if (Math.abs(q) < 1e-9) { i.splice(k, 1); taiat = true; break; } continue; }
      if (i.some(e => e !== a && e !== b && e !== d && cr(c[a], c[b], c[e]) >= 0 && cr(c[b], c[d], c[e]) >= 0 && cr(c[d], c[a], c[e]) >= 0)) continue; r.push([a, b, d]); i.splice(k, 1); taiat = true; break; }
    if (!taiat) break;
  }
  if (i.length === 3) r.push([i[0], i[1], i[2]]); return r;
}
export type V3 = [number, number, number];
export type Fata = { v: [V3, V3, V3]; n: V3; culoare: string };
export type Corp = { fete: Fata[]; muchii: [V3, V3][]; min: V3; max: V3; cutii: { min: V3; max: V3 }[] };
const scade = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const normala = (a: V3, b: V3, c: V3): V3 => { const u = scade(b, a), v = scade(c, a), x: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = Math.hypot(...x) || 1; return [x[0] / m, x[1] / m, x[2] / m]; };
/** Găurile apar pe desenele de tăiere; în model piesele se văd pline. */
export function corp(piese: PiesaObiect[]): Corp {
  const fete: Fata[] = [], muchii: [V3, V3][] = [], min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity], cutii: Corp['cutii'] = [];
  for (const p of piese) for (let k = 0; k < p.bucati; k++) {
    const cutie = { min: [Infinity, Infinity, Infinity] as V3, max: [-Infinity, -Infinity, -Infinity] as V3 }; cutii.push(cutie); const rotund = p.forma === 'cilindru', c = rotund ? Array.from({ length: 28 }, (_, i) => ({ x: p.latime / 2 * (1 + Math.cos(i * Math.PI / 14)), y: p.latime / 2 * (1 + Math.sin(i * Math.PI / 14)) })) : conturul(p), g = rotund ? p.inaltime : p.grosime;
    // Conturul se așază în planul piesei; grosimea urmează a treia axă. Cilindrul are axa perpendiculară pe plan.
    const pune = (u: number, v: number, w: number): V3 => p.plan === 'frontal' ? [u, v, w] : p.plan === 'orizontal' ? [u, w, v] : [w, v, u], mijloc = pune(p.latime / 2, (rotund ? p.latime : p.inaltime) / 2, g / 2), a = p.inclinare * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    const loc = (u: number, v: number, w: number): V3 => { let [x, y, z] = pune(u, v, w); if (a) { const dy = y - mijloc[1], dz = z - mijloc[2], dx = x - mijloc[0]; if (p.plan === 'lateral') { x = mijloc[0] + dx * cs - dy * sn; y = mijloc[1] + dx * sn + dy * cs; } else { y = mijloc[1] + dy * cs - dz * sn; z = mijloc[2] + dy * sn + dz * cs; } } const r: V3 = [x + p.x + k * p.pas.x, y + p.y + k * p.pas.y, z + p.z + k * p.pas.z]; for (let i = 0; i < 3; i++) { cutie.min[i] = Math.min(cutie.min[i], r[i]); cutie.max[i] = Math.max(cutie.max[i], r[i]); min[i] = Math.min(min[i], r[i]); max[i] = Math.max(max[i], r[i]); } return r; };
    const jos = c.map(q => loc(q.x, q.y, 0)), sus = c.map(q => loc(q.x, q.y, g)), invers = p.plan !== 'frontal', f = (x: V3, y: V3, z: V3) => { const v: [V3, V3, V3] = invers ? [x, z, y] : [x, y, z]; fete.push({ v, n: normala(...v), culoare: p.culoare }); };
    for (const [x, y, z] of triunghiuri(c)) { f(sus[x], sus[y], sus[z]); f(jos[x], jos[z], jos[y]); }
    c.forEach((_, i) => { const j = (i + 1) % c.length; f(jos[i], jos[j], sus[j]); f(jos[i], sus[j], sus[i]); muchii.push([jos[i], jos[j]], [sus[i], sus[j]]); if (!rotund) muchii.push([jos[i], sus[i]]); });
  }
  return { fete, muchii, min, max, cutii };
}
export const gabarit = (c: Corp) => ({ latime: Math.round((c.max[0] - c.min[0]) * 10) / 10, inaltime: Math.round((c.max[1] - c.min[1]) * 10) / 10, adancime: Math.round((c.max[2] - c.min[2]) * 10) / 10 });
/** STL binar, în milimetri, cu Z în sus, cum îl așteaptă programele de printare și CAD. */
export function stl(c: Corp): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(84 + 50 * c.fete.length), d = new DataView(b.buffer), z = (v: V3): V3 => [v[0], -v[2], v[1]]; d.setUint32(80, c.fete.length, true);
  c.fete.forEach((f, i) => { let q = 84 + 50 * i; for (const v of [f.n, ...f.v]) for (const x of z(v)) { d.setFloat32(q, x, true); q += 4; } }); return b;
}
/** Contururile de tăiat, una lângă alta, câte una pentru fiecare piesă plană diferită. */
export function dxf(piese: PiesaObiect[]): string {
  const r: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 2, 0, 'LAYER', 2, 'TAIERE', 70, 0, 62, 1, 6, 'CONTINUOUS', 0, 'LAYER', 2, 'TEXT', 70, 0, 62, 3, 6, 'CONTINUOUS', 0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES'];
  let x = 0; const ascii = (v: string) => v.normalize('NFD').replace(/[^\x20-\x7e]/g, '');
  for (const p of piese.filter(p => p.forma === 'placa')) {
    const c = conturul(p), x0 = Math.min(...c.map(q => q.x)), l = Math.max(...c.map(q => q.x)) - x0;
    c.forEach((q, i) => { const s = c[(i + 1) % c.length]; r.push(0, 'LINE', 8, 'TAIERE', 10, x + q.x - x0, 20, q.y, 30, 0, 11, x + s.x - x0, 21, s.y, 31, 0); });
    for (const g of p.gauri) r.push(0, 'CIRCLE', 8, 'TAIERE', 10, x + g.x - x0, 20, g.y, 30, 0, 40, g.d / 2);
    r.push(0, 'TEXT', 8, 'TEXT', 10, x, 20, -25, 30, 0, 40, 12, 1, ascii(`${p.cod} ${p.nume} ${p.grosime}mm x${p.bucati}`)); x += l + 50;
  }
  return [...r, 0, 'ENDSEC', 0, 'EOF', ''].join('\r\n');
}
