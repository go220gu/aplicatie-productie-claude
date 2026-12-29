export type Piesa = { nume?: string; latime: number; inaltime: number; bucati: number; rotire: boolean };
export type Coala = { latime: number; inaltime: number; margine: number; distanta: number };
export type Loc = { p: number; x: number; y: number; l: number; h: number };
export type Incadrare = { coli: number; piese: number; utilizare: number; planuri: { locuri: Loc[]; ori: number }[] };
const MAX_PIESE = 4000, eps = 1e-6;

const grila = (w: number, h: number, L: number, H: number, g: number) => [Math.max(0, Math.floor((L + g + eps) / (w + g))), Math.max(0, Math.floor((H + g + eps) / (h + g)))];
/** Un singur fel de piesă: rânduri drepte, plus piese întoarse în fâșia rămasă pe lățime sau pe înălțime. */
function coalaUniforma(w: number, h: number, L: number, H: number, g: number, rotire: boolean) {
  let bun: Loc[] = [];
  const pune = (pw: number, ph: number, x0: number, y0: number, l: number, i: number) => { const [a, b] = grila(pw, ph, l, i, g), r: Loc[] = []; for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) r.push({ p: 0, x: x0 + x * (pw + g), y: y0 + y * (ph + g), l: pw, h: ph }); return r; };
  for (const [pw, ph] of rotire && w !== h ? [[w, h], [h, w]] : [[w, h]]) {
    const [a, b] = grila(pw, ph, L, H, g); if (!a || !b) continue;
    const pas = Math.max(1, Math.ceil(a / 60)), pasB = Math.max(1, Math.ceil(b / 60));
    const incearca = (r: Loc[]) => { if (r.length > bun.length) bun = r; };
    incearca(pune(pw, ph, 0, 0, L, H)); if (!rotire || w === h) continue;
    for (let k = a; k > 0; k -= pas) { const x = k * (pw + g); incearca([...pune(pw, ph, 0, 0, x - g + eps, H), ...pune(ph, pw, x, 0, L - x, H)]); }
    for (let k = b; k > 0; k -= pasB) { const y = k * (ph + g); incearca([...pune(pw, ph, 0, 0, L, y - g + eps), ...pune(ph, pw, 0, y, L, H - y)]); }
  }
  return bun;
}
type Liber = { x: number; y: number; l: number; h: number };
/** Piese dreptunghiulare pe coli. Un calcul prudent, nu un optim garantat: numărul de coli e realizabil, dar un program de nesting poate găsi unul mai mic. */
export function incadreaza(piese: Piesa[], c: Coala): Incadrare {
  const L = c.latime - 2 * c.margine, H = c.inaltime - 2 * c.margine, g = c.distanta, bune = piese.map((p, i) => ({ ...p, i })).filter(p => p.bucati > 0);
  if (![c.latime, c.inaltime, ...bune.flatMap(p => [p.latime, p.inaltime, p.bucati])].every(n => Number.isFinite(n) && n > 0) || !(c.margine >= 0) || !(g >= 0) || bune.some(p => !Number.isInteger(p.bucati)) || !bune.length) throw new Error('Verifică dimensiunile pieselor.');
  for (const p of bune) if (!(p.latime <= L + eps && p.inaltime <= H + eps) && !(p.rotire && p.inaltime <= L + eps && p.latime <= H + eps)) throw new Error(`Piesa ${p.latime} × ${p.inaltime} mm nu încape pe coala ${c.latime} × ${c.inaltime} mm.`);
  const total = bune.reduce((s, p) => s + p.bucati, 0), arie = bune.reduce((s, p) => s + p.bucati * p.latime * p.inaltime, 0);
  const muta = (l: Loc[], i: (n: number) => number) => l.map(x => ({ ...x, p: i(x.p), x: x.x + c.margine, y: x.y + c.margine }));
  const gata = (planuri: Incadrare['planuri'], coli: number): Incadrare => ({ coli, piese: total, utilizare: Math.round(1000 * arie / (coli * c.latime * c.inaltime)) / 10, planuri });
  if (bune.length === 1) {
    const p = bune[0], coala = muta(coalaUniforma(p.latime, p.inaltime, L, H, g, p.rotire), () => p.i), pline = Math.floor(p.bucati / coala.length), rest = p.bucati % coala.length;
    return gata([...(pline ? [{ locuri: coala, ori: pline }] : []), ...(rest ? [{ locuri: coala.slice(0, rest), ori: 1 }] : [])], pline + (rest ? 1 : 0));
  }
  if (total > MAX_PIESE) throw new Error(`Sunt ${total} de piese amestecate, prea multe pentru un calcul automat. Împarte articolul sau calculează colile separat.`);
  const rand = bune.flatMap(p => Array.from({ length: p.bucati }, () => p)).sort((a, b) => Math.max(b.latime, b.inaltime) - Math.max(a.latime, a.inaltime) || b.latime * b.inaltime - a.latime * a.inaltime), coli: { libere: Liber[]; locuri: Loc[] }[] = [];
  const potriveste = (libere: Liber[], p: typeof bune[number]) => {
    let bun: { i: number; l: number; h: number; scor: number } | null = null;
    libere.forEach((f, i) => { for (const [l, h] of p.rotire && p.latime !== p.inaltime ? [[p.latime, p.inaltime], [p.inaltime, p.latime]] : [[p.latime, p.inaltime]]) if (l <= f.l + eps && h <= f.h + eps) { const scor = Math.min(f.l - l, f.h - h); if (!bun || scor < bun.scor) bun = { i, l, h, scor }; } });
    return bun as { i: number; l: number; h: number } | null;
  };
  for (const p of rand) {
    let tinta = coli.findIndex(k => potriveste(k.libere, p)); if (tinta < 0) tinta = coli.push({ libere: [{ x: 0, y: 0, l: L, h: H }], locuri: [] }) - 1;
    const k = coli[tinta], { i, l, h } = potriveste(k.libere, p)!, f = k.libere[i], dr = f.l - l - g, jos = f.h - h - g; k.locuri.push({ p: p.i, x: f.x, y: f.y, l, h });
    // Tăietura lungă rămâne la bucata mai mare, ca să încapă piesele următoare.
    const pe = dr * f.h > jos * f.l ? [{ x: f.x + l + g, y: f.y, l: dr, h: f.h }, { x: f.x, y: f.y + h + g, l, h: jos }] : [{ x: f.x + l + g, y: f.y, l: dr, h }, { x: f.x, y: f.y + h + g, l: f.l, h: jos }];
    k.libere.splice(i, 1, ...pe.filter(x => x.l > eps && x.h > eps));
  }
  const planuri: Incadrare['planuri'] = [], vazute = new Map<string, number>();
  for (const k of coli) { const cheie = JSON.stringify(k.locuri), v = vazute.get(cheie); if (v !== undefined) planuri[v].ori++; else { vazute.set(cheie, planuri.length); planuri.push({ locuri: muta(k.locuri, n => n), ori: 1 }); } }
  return gata(planuri, coli.length);
}
