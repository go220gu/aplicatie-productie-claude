import { catalogName, formatsFor, parseSheetSize, type CatalogMaterial } from '../catalogMateriale';
import { incadreaza, type Piesa } from './incadrare';
import type { Nomenclator } from './propunere';

/** Cum spun clienții și cum scrie în Magazie. Fiecare grup se caută ca un singur cuvânt. */
const SINONIME = [['forex', 'pvc expandat', 'komatex', 'foamex', 'komacel'], ['dibond', 'aluminiu compozit', 'alucobond', 'acm', 'bond'], ['plexi', 'plexiglas', 'plexiglass', 'pmma', 'acril', 'acrilic', 'acrylic'], ['policarbonat', 'pc'], ['autocolant', 'folie adeziva', 'sticker', 'vinil', 'vinyl'], ['banner', 'mesh', 'prelata'], ['polistiren', 'eps', 'xps', 'styrodur'], ['pal', 'pal melaminat'], ['otel', 'tabla', 'metal'], ['teava', 'profil', 'bara'], ['print', 'tiparire', 'imprimare', 'printare', 'tipar'], ['debitare', 'taiere', 'cnc', 'frezare', 'decupare', 'cutter', 'laser'], ['montaj', 'instalare', 'montare'], ['asamblare', 'lipire', 'confectionare'], ['led', 'leduri', 'module led', 'iluminare'], ['sursa', 'alimentator', 'transformator', 'driver'], ['vopsire', 'vopsea', 'vopsit'], ['cutie', 'carton', 'ambalaj', 'ambalare'], ['grafica', 'dtp', 'pregatire fisier', 'design'], ['caseta', 'casete', 'lightbox'], ['litere', 'litera', 'volumetrice']];
const simplu = (t: string) => catalogName(t.replace(/(\d)\s*[x×]\s*(?=\d)/gi, '$1 x ')), FARA = new Set(['de', 'din', 'cu', 'la', 'si', 'pe', 'in', 'un', 'o', 'pentru', 'sau', 'mm', 'x', 'buc', 'bucati', 'cm', 'm', 'mp', 'al', 'ale', 'cate', 'fara', 'the', 'of', 'and']);
const radacina = (c: string) => /^\d/.test(c) ? c : c.length > 5 ? c.replace(/(uri|urile|ilor|elor|ului|ele|ile|ul|ii|ei|le|ea|e|i|a)$/, '') : c.length > 4 ? c.replace(/[aei]$/, '') : c;
const grupe = SINONIME.map(g => g.map(simplu));
/** Cuvintele care contează, cu sinonimele strânse sub un nume comun (#nr). Cifrele rămân separate: 3 mm nu este 5 mm. */
export function cuvinte(text: string): { cuvinte: string[]; cifre: string[] } {
  let t = ` ${simplu(text)} `; const gasite: string[] = [];
  grupe.forEach((g, i) => { if (g.some(x => t.includes(` ${x} `))) { gasite.push(`#${i}`); for (const x of g) t = t.replaceAll(` ${x} `, ' '); } });
  const w = t.split(' ').filter(x => x && !FARA.has(x)); return { cuvinte: [...new Set([...gasite, ...w.filter(x => !/^\d/.test(x)).map(radacina).filter(x => x.length > 1)])], cifre: [...new Set(w.filter(x => /^\d/.test(x)))] };
}
/** Cât de bine se potrivește o denumire: întâi felul materialului, apoi grosimile și dimensiunile. */
export function potrivire(cerut: ReturnType<typeof cuvinte>, denumire: string): number {
  const d = cuvinte(denumire); let s = 0;
  for (const c of cerut.cuvinte) { if (d.cuvinte.includes(c)) s += c[0] === '#' ? 5 : 3; else if (c.length > 3 && d.cuvinte.some(x => x.length > 3 && (x.startsWith(c) || c.startsWith(x)))) s += 2; }
  return s ? s + cerut.cifre.filter(c => d.cifre.includes(c)).length * 1.5 - d.cuvinte.length * .05 : 0;
}
export function cauta<T>(text: string, din: T[], nume: (x: T) => string, cate = 12): { x: T; i: number; scor: number }[] {
  const c = cuvinte(text); return din.map((x, i) => ({ x, i, scor: potrivire(c, nume(x)) })).filter(r => r.scor > 1.5).sort((a, b) => b.scor - a.scor).slice(0, cate);
}
/** Formatele unui material pe care intră piesele, de la cel mai ieftin sau cu cele mai puține pierderi. */
export function comparaFormate(m: CatalogMaterial, n: Pick<Nomenclator, 'formats'>, piese: Piesa[], margine = 0, distanta = 0) {
  const r = formatsFor(m, n.formats).flatMap(f => {
    const c = parseSheetSize(f.nume); if (!c) return [];
    try { const x = incadreaza(piese, { latime: c.sheetWidth, inaltime: c.sheetHeight, margine, distanta }), pret = Number(f.pret_unitar) > 0 ? Number(f.pret_unitar) : Number(f.factor_conversie) > 0 && Number(m.pret_unitar) > 0 ? Number(f.factor_conversie) * Number(m.pret_unitar) : 0; return [{ format: f, cod: `f${n.formats.indexOf(f) + 1}`, coli: x.coli, utilizare: x.utilizare, arie: x.coli * c.sheetWidth * c.sheetHeight / 1e6, cost: pret * x.coli }]; } catch { return []; }
  }); const cuPret = r.length > 0 && r.every(x => x.cost > 0); return r.sort((a, b) => cuPret ? a.cost - b.cost || a.arie - b.arie : a.arie - b.arie || a.coli - b.coli);
}
/** Calculator fără eval: + - * / ( ) și funcțiile de rotunjire. */
export function calculeaza(expresie: string): number {
  const t = expresie.replace(/,/g, '.').replace(/[×x]/gi, '*').replace(/[:÷]/g, '/').match(/\d+(?:\.\d+)?|ceil|floor|round|sqrt|pi|[-+*/()]/g) || []; let i = 0;
  if (t.join('').length !== expresie.replace(/,/g, '.').replace(/\s/g, '').length || t.length > 200) throw new Error('Calculatorul știe numai numere, + - * / ( ), ceil, floor, round, sqrt și pi.');
  const atom = (): number => { const x = t[i++]; if (x === '-') return -atom(); if (x === '(') { const v = suma(); if (t[i++] !== ')') throw new Error('Lipsește o paranteză.'); return v; } if (x === 'pi') return Math.PI; if (x === 'ceil' || x === 'floor' || x === 'round' || x === 'sqrt') return Math[x](atom()); const n = Number(x); if (!x || !Number.isFinite(n)) throw new Error('Calculul nu este scris corect.'); return n; };
  const produs = (): number => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; }, suma = (): number => { let v = produs(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + produs() : v - produs(); return v; };
  const v = suma(); if (i < t.length || !Number.isFinite(v)) throw new Error('Calculul nu este scris corect.'); return Math.round(v * 1e4) / 1e4;
}
export type Cutie = { latime: number; inaltime: number; adancime: number; grosime: number; capac: boolean; fund: boolean; fata: boolean; spate: boolean; polite: number };
/** Piesele unei cutii sau ale unui corp, cu grosimea scăzută la îmbinări și cu locul fiecăreia. Lateralele stau pe toată înălțimea. */
export function pieseCutie(c: Cutie) {
  const { latime: L, inaltime: H, adancime: A, grosime: g } = c; if (![L, H, A, g].every(x => Number.isFinite(x) && x > 0) || L <= 2 * g || H <= 2 * g || A <= 2 * g) throw new Error('Dă lățimea, înălțimea, adâncimea și grosimea plăcii, în milimetri.');
  const z0 = c.spate ? g : 0, a = A - z0 - (c.fata ? g : 0), jos = c.fund ? g : 0, sus = c.capac ? g : 0, n = Math.max(0, Math.min(30, Math.round(c.polite) || 0)), liber = H - jos - sus, r: { nume: string; plan: 'frontal' | 'orizontal' | 'lateral'; latime: number; inaltime: number; grosime: number; x: number; y: number; z: number; bucati: number; pas: { x: number; y: number; z: number } }[] = [], zero = { x: 0, y: 0, z: 0 }, k = (v: number) => Math.round(v * 100) / 100;
  if (c.spate) r.push({ nume: 'Spate', plan: 'frontal', latime: L, inaltime: H, grosime: g, x: 0, y: 0, z: 0, bucati: 1, pas: zero });
  if (c.fata) r.push({ nume: 'Față', plan: 'frontal', latime: L, inaltime: H, grosime: g, x: 0, y: 0, z: k(A - g), bucati: 1, pas: zero });
  r.push({ nume: 'Laterală', plan: 'lateral', latime: k(a), inaltime: H, grosime: g, x: 0, y: 0, z: z0, bucati: 2, pas: { x: k(L - g), y: 0, z: 0 } });
  if (c.fund) r.push({ nume: 'Fund', plan: 'orizontal', latime: k(L - 2 * g), inaltime: k(a), grosime: g, x: g, y: 0, z: z0, bucati: 1, pas: zero });
  if (c.capac) r.push({ nume: 'Capac', plan: 'orizontal', latime: k(L - 2 * g), inaltime: k(a), grosime: g, x: g, y: k(H - g), z: z0, bucati: 1, pas: zero });
  if (n) { const gol = (liber - n * g) / (n + 1); if (gol <= 0) throw new Error('Polițele nu încap pe înălțime.'); r.push({ nume: 'Poliță', plan: 'orizontal', latime: k(L - 2 * g), inaltime: k(a), grosime: g, x: g, y: k(jos + gol), z: z0, bucati: n, pas: { x: 0, y: n > 1 ? k(gol + g) : 0, z: 0 } }); }
  return r;
}
