// Harta României de pe calculatorul-server: plăci, căutare de adrese și trasee, fără internet.
import fs from 'node:fs'; import path from 'node:path'; import { PMTiles, type Source } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { dinCoordonate, normalizeaza, type Punct, type Rezultat, type Traseu } from '../hartaText';

// Fiecare pachet stă în dosarul lui, ca harta să se poată schimba cât timp aplicația merge.
let activ = ''; const dosar = () => path.join(process.env.VERTEX_HARTA || '', activ);
export type StareHarta = { disponibila: boolean; versiune: string; numere?: boolean };
let stareCitita: { la: number; v: StareHarta } | null = null;
export function stareHarta(): StareHarta {
  if (stareCitita && Date.now() - stareCitita.la < 5000) return stareCitita.v; let nou = '', v: StareHarta = { disponibila: false, versiune: '' };
  try { const m = JSON.parse(fs.readFileSync(path.join(process.env.VERTEX_HARTA || '', 'harta.json'), 'utf8')); nou = String(m.dosar || ''); v = { disponibila: true, versiune: String(m.versiune), numere: fs.existsSync(path.join(process.env.VERTEX_HARTA || '', nou, 'numere.pmtiles')) }; } catch { /* harta nu este instalată */ }
  if (activ !== nou) { elibereaza(); activ = nou; } stareCitita = { la: Date.now(), v }; return v;
}

// ---- Plăci ----
class Fisier implements Source {
  private d: number; private f: string; constructor(f: string) { this.f = f; this.d = fs.openSync(f, 'r'); } getKey() { return this.f; } inchide() { fs.closeSync(this.d); }
  getBytes(o: number, l: number) { return new Promise<{ data: ArrayBuffer }>((ok, nu) => { const b = new Uint8Array(l); fs.read(this.d, b, 0, l, o, (e, n) => e ? nu(e) : ok({ data: b.buffer.slice(0, n) })); }); }
}
const arhive = new Map<string, { f: Fisier; p: PMTiles }>();
export async function placa(set: 'fond' | 'drumuri' | 'numere', z: number, x: number, y: number) {
  let a = arhive.get(set); if (!a) { const f = new Fisier(path.join(dosar(), `${set}.pmtiles`)); a = { f, p: new PMTiles(f) }; arhive.set(set, a); }
  return (await a.p.getZxy(z, x, y))?.data ?? null;
}
export const fisierHarta = (nume: 'locuri.json' | 'limite.json') => fs.readFileSync(path.join(dosar(), nume));

// ---- Căutare: datele stau în memorie numai cât sunt folosite ----
type Intrare = { rand: number; tip: string; nume: string; loc: string; com: string; jud: string; lat: number; lon: number; g: number; text: string; miez: string; forma: string; rang: number };
let intrari: Intrare[] | null = null, numere: { b: Buffer; loc: Map<number, number> } | null = null, retea: Retea | null = null, ceas: ReturnType<typeof setTimeout> | undefined; const memorie = new Map<string, Punct | null>();
function elibereaza() { intrari = null; numere = null; retea = null; memorie.clear(); for (const a of arhive.values()) a.f.inchide(); arhive.clear(); }
const foloseste = () => { clearTimeout(ceas); ceas = setTimeout(() => { intrari = null; numere = null; retea = null; }, 20 * 60e3); ceas.unref?.(); };
// Cuvintele care nu deosebesc o adresă de alta.
const COMUNE = new Set('strada str st bulevardul bulevard bd bdul blvd calea cal soseaua sos aleea al intrarea intr piata pta drumul dr splaiul spl prelungirea prel fundatura fdt nr numar numarul bloc bl scara sc etaj et apartament ap judet judetul jud municipiul mun orasul oras or comuna com sat satul romania ro cod postal cp de din la si'.split(' '));
const STRAZI = new Set('strada str bulevardul bulevard bd bdul blvd calea soseaua sos aleea intrarea intr piata splaiul prelungirea fundatura'.split(' '));
const are2 = (loc: string, m: string[]) => { const l = normalizeaza(loc).split(' '); return m.every(x => l.includes(x)); };
// „Viteazu” și „Viteazul” sunt aceeași stradă.
const forma = (t: string) => t.replace(/ul(?= |$)/g, 'u'), cheieLoc = (n: string, com: string, jud: string) => `${n}|${com}|${jud}`;
const miez = (t: string) => { const c = normalizeaza(t).split(' ').filter(Boolean), m = c.filter(x => !COMUNE.has(x)); return m.length ? m : c; };
function citesteIntrari() {
  foloseste(); if (intrari) return intrari; const r: Intrare[] = []; let rand = -1;
  for (const l of fs.readFileSync(path.join(dosar(), 'cautare.tsv'), 'utf8').split('\n')) { rand++; const [tip, nume, loc, com, jud, lat, lon, g] = l.split('\t'); if (g) r.push({ rand, tip, nume, loc, com, jud, lat: +lat, lon: +lon, g: +g, text: ` ${normalizeaza(`${nume} ${loc} ${com} ${jud}`)}`, miez: '', forma: '', rang: 0 }); }
  const rang = new Map<string, number>(); for (const i of r) { i.miez = miez(i.nume).join(' '); i.forma = forma(i.miez); if (i.tip === 'L') { const k = cheieLoc(i.nume, i.com, i.jud); rang.set(k, Math.max(rang.get(k) || 0, i.g)); } }
  for (const i of r) if (i.tip === 'S') i.rang = rang.get(cheieLoc(i.loc, i.com, i.jud)) || rang.get(cheieLoc(i.loc, '', i.jud)) || 0;
  return intrari = r;
}
// ---- Numere de casă: „rândul străzii din cautare.tsv, tab, 12A,lon,lat;…”. Pachetele vechi nu le au. ----
function numereleStrazii(i: Intrare): [string, number, number][] {
  if (!numere) { const loc = new Map<number, number>(); let b = Buffer.alloc(0); try { b = fs.readFileSync(path.join(dosar(), 'numere.tsv')); } catch { /* pachet fără numere */ } for (let p = 0; p < b.length;) { const t = b.indexOf(9, p); if (t < 0) break; loc.set(+b.toString('latin1', p, t), t + 1); const n = b.indexOf(10, t); p = n < 0 ? b.length : n + 1; } numere = { b, loc }; }
  const o = numere.loc.get(i.rand); if (o === undefined) return []; const e = numere.b.indexOf(10, o); return numere.b.toString('utf8', o, e < 0 ? undefined : e).split(';').map(x => { const [n, lon, lat] = x.split(','); return [n, +lat / 1e5, +lon / 1e5]; });
}
/** Casa cu numărul cerut sau, dacă lipsește, vecina cea mai apropiată de pe aceeași parte a străzii. */
function casa(i: Intrare, numar: string): { lat: number; lon: number; exact: boolean } | null {
  if (!numar) return null; const n = parseInt(numar), aceeasi = citesteIntrari().filter(x => x.tip === i.tip && x.miez === i.miez && x.jud === i.jud && (x === i || (x.loc === i.loc && x.com === i.com && i.tip === 'S'))), toate = aceeasi.flatMap(numereleStrazii), cap = (x: string) => x.match(/\d+/g)?.map(Number) || [];
  const e = toate.find(x => x[0] === numar) || toate.find(x => x[0].split(/[-\/ ]/).includes(numar)) || toate.find(x => parseInt(x[0]) === n); if (e) return { lat: e[1], lon: e[2], exact: true };
  const v = toate.map(x => ({ x, d: Math.min(...cap(x[0]).map(c => Math.abs(c - n) + (c % 2 === n % 2 ? 0 : 4))) })).sort((a, b) => a.d - b.d)[0]; return v && v.d <= 12 ? { lat: v.x[1], lon: v.x[2], exact: false } : null;
}
/** Numărul casei dintr-o adresă scrisă liber: „nr. 12A” sau primul număr de după stradă, înainte de bloc, scară ori cod poștal. */
function numarulDin(n: string, i: Intrare): string {
  const m = /\b(?:nr|numar|numarul|no)\s+(\d{1,4})(?:\s?([a-z]))?(?=\s|$)/.exec(n); if (m) return (m[1] + (m[2] || '')).toUpperCase();
  const c = forma(n).split(' '), ale = i.forma.split(' '), start = Math.max(...ale.map(x => c.indexOf(x))) + 1; if (!start) return '';
  for (const x of c.slice(start)) { if (/^(bl|bloc|sc|scara|et|etaj|ap|apartament|sector|cod|km|judet|jud)$/.test(x)) return ''; if (/^\d{1,4}[a-z]?$/.test(x)) return x.toUpperCase(); } return '';
}
const judet = (i: Intrare) => i.jud && i.jud !== i.loc && i.jud !== i.nume && i.loc !== 'București' ? `jud. ${i.jud}` : '';
const eticheta = (i: Intrare, numar = '') => {
  if (i.tip === 'P') return [i.com || i.nume, i.loc !== i.com && !normalizeaza(i.com).includes(normalizeaza(i.loc)) ? i.loc : '', judet(i)].filter(Boolean).join(', '); const capitala = i.jud === 'București', nume = i.nume + (numar ? ` nr. ${numar}` : '');
  if (capitala) return i.tip === 'L' ? nume : [nume, i.com, 'București'].filter(Boolean).join(', '); return [nume, i.tip === 'L' ? '' : i.loc, i.com && i.com !== i.jud ? i.com : '', judet(i)].filter(Boolean).join(', ');
};
const RANG: Record<string, number> = { L: 40, S: 30, C: 20, P: 10 };
export function cauta(q: string, limita = 7): Rezultat[] {
  const c = dinCoordonate(q); if (c) return [{ tip: 'punct', titlu: 'Punct pe hartă', adresa: q.trim(), ...c }];
  const toate = normalizeaza(q).split(' ').filter(Boolean); if (!toate.length) return [];
  // Una sau două litere: localitățile care încep așa, cele mari întâi. Străzile intră în căutare de la a treia literă.
  if (toate.join('').length < 3) { const t = toate.join(' '), vazut = new Set<string>(); return citesteIntrari().filter(i => i.tip === 'L' && normalizeaza(i.nume).startsWith(t)).sort((a, b) => (MARI[normalizeaza(b.nume)] || 0) - (MARI[normalizeaza(a.nume)] || 0) || b.g - a.g || a.nume.localeCompare(b.nume, 'ro')).map((i): Rezultat => ({ tip: 'localitate', titlu: eticheta(i), adresa: eticheta(i), lat: i.lat, lon: i.lon })).filter(x => !vazut.has(x.adresa) && !!vazut.add(x.adresa)).slice(0, limita); }
  const lista = citesteIntrari(), orase = (n: string) => MARI[normalizeaza(n)] || 0;
  const pentru = (cuv: string[], numar = '') => {
    const util = cuv.filter(x => !COMUNE.has(x)), cer = (util.length ? util : cuv).map(x => ` ${x}`), fraza = ` ${(util.length ? util : cuv).join(' ')}`, r: [number, Intrare][] = [];
    for (const i of lista) { if (!cer.every(x => i.text.includes(x))) continue; const n = ` ${normalizeaza(i.nume)}`, m = ` ${i.miez}`; r.push([(RANG[i.tip] || 0) + i.g * 4 + (n.startsWith(` ${cuv.join(' ')}`) ? (cuv.some(x => STRAZI.has(x)) ? 30 : 6) : 0) - (i.tip === 'L' && cuv.some(x => STRAZI.has(x)) ? 30 : 0) + (m === fraza ? 45 : m.startsWith(fraza) ? 25 : cer.every(x => n.includes(x)) ? 8 : m.startsWith(cer[0]) ? 14 : 0) + orase(i.tip === 'L' ? i.nume : i.loc) - i.nume.length / 40, i]); }
    r.sort((a, b) => b[0] - a[0]); const vazut = new Set<string>(), iesire: Rezultat[] = [], exacte = new Set<string>();
    for (const [, i] of r) { const adresa = eticheta(i, i.tip === 'S' ? numar : ''); if (vazut.has(adresa + i.nume)) continue; vazut.add(adresa + i.nume); const nr = i.tip === 'S' ? casa(i, numar) : null, fel = `${i.miez}|${i.loc}|${i.jud}`; if (numar && !nr?.exact && exacte.has(fel)) continue; if (nr?.exact) exacte.add(fel); iesire.push({ tip: i.tip === 'S' ? 'strada' : i.tip === 'P' ? 'firma' : 'localitate', titlu: i.tip === 'P' ? i.nume : adresa, adresa: i.tip === 'P' ? `${i.nume}, ${adresa}` : adresa, lat: nr?.lat ?? i.lat, lon: nr?.lon ?? i.lon }); if (iesire.length === limita) break; }
    return iesire;
  };
  // Strada se caută fără număr; numărul rămâne scris în adresă, iar punctul este casa, dacă harta o are.
  const direct = pentru(toate), numar = toate.findIndex((x, i) => i > 0 && /^\d{1,4}[a-z]?$/.test(x)); if (numar < 0 || direct.some(x => x.tip === 'strada')) return direct;
  return [...pentru(toate.filter((_, i) => i !== numar), toate[numar].toUpperCase()).filter(x => x.tip === 'strada'), ...direct].slice(0, limita);
}
// Când adresa nu spune localitatea, orașele mari sunt mai probabile.
const MARI: Record<string, number> = { bucuresti: 12, 'cluj napoca': 9, timisoara: 9, iasi: 9, constanta: 9, craiova: 8, brasov: 9, galati: 8, ploiesti: 8, oradea: 8, braila: 7, arad: 7, pitesti: 7, sibiu: 8, bacau: 7, 'targu mures': 7, 'baia mare': 6, buzau: 6, botosani: 6, 'satu mare': 6, suceava: 6 };
/** Locul unei adrese scrise liber. `precizie` spune cât de aproape este: strada nu înseamnă și numărul. */
export function gaseste(adresa: string): Punct | null {
  const q = adresa.trim().slice(0, 400), c = dinCoordonate(q); if (c) return { ...c, precizie: 'punct' }; const n = normalizeaza(q); if (n.length < 3) return null;
  if (memorie.has(n)) return memorie.get(n)!; const lista = forma(n).split(' '), cuv = new Set(lista), prima = lista.findIndex(x => STRAZI.has(x)), cuStrada = prima >= 0, dupa = cuStrada ? lista.slice(prima + 1).find(x => !STRAZI.has(x)) || '' : '', are = (t: string) => !!t && forma(normalizeaza(t)).split(' ').every(x => cuv.has(x)); const numit = (i: Intrare) => !!i.com && i.com !== i.loc && ` ${n} `.includes(` ${normalizeaza(i.com)} `); let bun: Intrare | null = null, scor = 0, oras: Intrare | null = null, scorOras = 0;
  for (const i of citesteIntrari()) {
    if (!i.miez || (i.tip === 'P' && cuStrada)) continue; const mz = i.forma.split(' '); if (!mz.every(x => cuv.has(x)) || mz.every(x => STRAZI.has(x))) continue;
    if (i.tip === 'S' && mz.every(x => /^\d+$/.test(x)) && !lista.some((x, k) => x === mz[0] && k > 0 && STRAZI.has(lista[k - 1]))) continue;
    // „Strada Lungă 12” nu este satul Lunga.
    if (i.tip === 'L' && dupa && mz.includes(dupa) && lista.filter(x => x === dupa).length < 2) continue;
    // „Strada Mihai Viteazu, București” nu este strada București din satul Mihai Viteazu.
    if (i.tip === 'S' && dupa && !mz.includes(dupa) && forma(normalizeaza(i.loc)).split(' ').includes(dupa)) continue; const lungime = i.miez.length, l = i.tip === 'L' ? true : are(i.loc), j = are(i.jud); let s: number;
    if (i.tip === 'S' && l && are2(i.loc, mz) && lista.filter(x => x === mz[0]).length < 2) continue;
    if (i.tip === 'L') s = 10 + i.g * 2 + (j ? 6 : 0) + (i.com && are(i.com) ? 5 : 0) + lungime / 10; else if (i.tip === 'C') s = l ? 26 + lungime / 10 : 0;
    else { const loc = l ? 30 : i.com && are(i.com) ? 22 : 0; if (i.tip === 'P' && (!loc || lungime < 4 || are2(i.loc, mz))) continue; s = (i.tip === 'S' ? 20 : 12) + loc + (j ? 4 : 0) + lungime / 2 + (loc ? i.rang * 2 : MARI[normalizeaza(i.loc)] || 0) + (are(i.nume) ? 3 : 0) + (i.tip === 'S' && numit(i) ? 8 : 0); if (!loc && lungime < 4) continue; }
    if (i.tip === 'L' && s > scorOras) { scorOras = s; oras = i; } if (s > scor) { scor = s; bun = i; }
  }
  // Dacă adresa numește o localitate, o stradă cu același nume din alt oraș nu este răspunsul.
  if (oras && bun && bun.tip === 'S' && !are(bun.loc) && !(bun.com && are(bun.com))) bun = oras;
  // O localitate necunoscută nu se ghicește: mai bine negăsită decât pusă în alt oraș.
  if (bun && (bun.tip === 'S' || bun.tip === 'C') && !are(bun.loc) && !(bun.com && are(bun.com)) && !are(bun.jud)) { const ale = new Set(bun.forma.split(' ')); if (lista.some(x => x.length > 2 && !/\d/.test(x) && !COMUNE.has(x) && !STRAZI.has(x) && !ale.has(x))) bun = null; }
  const r: Punct | null = bun && { lat: bun.lat, lon: bun.lon, precizie: bun.tip === 'S' ? 'strada' : bun.tip === 'P' ? 'punct' : 'localitate' };
  let nr = r && bun && (bun.tip === 'S' || (bun.tip === 'L' && !cuStrada)) ? casa(bun, numarulDin(n, bun)) : null;
  // O stradă lungă din București trece prin mai multe sectoare: casa se caută în toate, dacă adresa nu spune sectorul.
  const b = bun; if (b && b.tip === 'S' && b.jud === 'București' && !nr?.exact && !numit(b)) for (const x of citesteIntrari()) { if (x.tip !== 'S' || x.miez !== b.miez || x.jud !== b.jud || x.com === b.com) continue; const c = casa(x, numarulDin(n, x)); if (c?.exact) { nr = c; break; } }
  if (r && nr) { r.lat = nr.lat; r.lon = nr.lon; if (nr.exact) r.precizie = 'punct'; }
  if (memorie.size > 2000) memorie.clear(); memorie.set(n, r); return r;
}

// ---- Trasee: A* pe rețeaua rutieră ----
const CEL = 1000; // 0,01 grade
type Retea = { n: number; m: number; lon: Int32Array; lat: Int32Array; a: Uint32Array; b: Uint32Array; dm: Uint32Array; off: Uint32Array; v: Uint8Array; sens: Uint8Array; geom: Uint8Array; cap: Uint32Array; vec: Uint32Array; celCap: Uint32Array; celule: Uint32Array };
// Caroiajul acoperă România: 1000 × 500 de celule.
const LAT = 500, cel = (x: number, y: number) => { const i = Math.floor(x / CEL) - 2015, j = Math.floor(y / CEL) - 4355; return i < 0 || j < 0 || i >= 1000 || j >= LAT ? -1 : i * LAT + j; };
function linie(r: Retea, e: number) {
  const g = r.geom; let p = r.off[e]; const u = () => { let v = 0, s = 0, o; do { o = g[p++]; v += (o & 127) * 2 ** s; s += 7; } while (o > 127); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const n = u(), c: [number, number][] = []; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += u(); y += u(); c.push([x, y]); } return c;
}
function citesteRetea() {
  foloseste(); if (retea) return retea; const f = fs.readFileSync(path.join(dosar(), 'drumuri.bin')), b = f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, h = new DataView(b); if (f.toString('latin1', 0, 4) !== 'CDR1') throw Error('Datele de drum nu pot fi citite.');
  const n = h.getUint32(4, true), m = h.getUint32(8, true), G = h.getUint32(12, true); let o = 16; const i32 = (k: number) => { const x = new Int32Array(b, o, k); o += 4 * k; return x; }, u32 = (k: number) => { const x = new Uint32Array(b, o, k); o += 4 * k; return x; }, u8 = (k: number) => { const x = new Uint8Array(b, o, k); o += k; return x; };
  const lon = i32(n), lat = i32(n), a = u32(m), bb = u32(m), dm = u32(m), off = u32(m + 1), v = u8(m), sens = u8(m), geom = u8(G), cap = new Uint32Array(n + 1), vec = new Uint32Array(2 * m), celCap = new Uint32Array(1000 * LAT + 1);
  for (let e = 0; e < m; e++) { cap[a[e] + 1]++; cap[bb[e] + 1]++; } for (let i = 0; i < n; i++) cap[i + 1] += cap[i]; const poz = cap.slice(); for (let e = 0; e < m; e++) { vec[poz[a[e]]++] = e; vec[poz[bb[e]]++] = e; }
  const r: Retea = { n, m, lon, lat, a, b: bb, dm, off, v, sens, geom, cap, vec, celCap, celule: new Uint32Array(0) };
  const parcurge = (f: (celula: number, e: number) => void) => { const vazuta = new Int32Array(1000 * LAT).fill(-1); for (let e = 0; e < m; e++) { const c = linie(r, e); for (let i = 0; i < c.length; i++) { const [x, y] = c[i], [px, py] = c[Math.max(0, i - 1)], pasi = Math.max(1, Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) / (CEL / 2))); for (let k = 1; k <= pasi; k++) { const q = cel(px + (x - px) * k / pasi, py + (y - py) * k / pasi); if (q >= 0 && vazuta[q] !== e) { vazuta[q] = e; f(q, e); } } } } };
  parcurge(q => { celCap[q + 1]++; }); for (let i = 0; i < 1000 * LAT; i++) celCap[i + 1] += celCap[i]; const pc = celCap.slice(); r.celule = new Uint32Array(celCap[1000 * LAT]); parcurge((q, e) => { r.celule[pc[q]++] = e; });
  return retea = r;
}
type Prins = { e: number; t: number; x: number; y: number };
/** Cel mai apropiat loc de pe un drum. */
function prinde(r: Retea, p: { lat: number; lon: number }): Prins | null {
  const X = p.lon * 1e5, Y = p.lat * 1e5, k = Math.cos(p.lat * Math.PI / 180); let bun: Prins | null = null, d = Infinity;
  for (let raza = 1; raza <= 12 && (!bun || raza <= 2); raza++) for (let i = -raza; i <= raza; i++) for (let j = -raza; j <= raza; j++) {
    if (raza > 1 && Math.max(Math.abs(i), Math.abs(j)) !== raza) continue;
    const q0 = cel(X + i * CEL, Y + j * CEL); if (q0 < 0) continue; for (const e of r.celule.subarray(r.celCap[q0], r.celCap[q0 + 1])) { const c = linie(r, e); let s = 0, L = 0, la = 0, dl = Infinity, bx = 0, by = 0; for (let q = 1; q < c.length; q++) { const ax = c[q - 1][0], ay = c[q - 1][1], ux = c[q][0] - ax, uy = c[q][1] - ay, u2 = (ux * k) ** 2 + uy ** 2, t = u2 ? Math.max(0, Math.min(1, ((X - ax) * ux * k * k + (Y - ay) * uy) / u2)) : 0, x = ax + t * ux, y = ay + t * uy, dd = ((X - x) * k) ** 2 + (Y - y) ** 2, l = Math.sqrt(u2); if (dd < dl) { dl = dd; la = s + t * l; bx = x; by = y; } s += l; } L = s; if (dl < d) { d = dl; bun = { e, t: L ? la / L : 0, x: bx, y: by }; } }
  }
  return bun;
}
/** Bucata unei muchii între două fracțiuni din lungimea ei. */
function bucata(c: [number, number][], t1: number, t2: number): [number, number][] {
  if (t1 > t2) return bucata(c, t2, t1).reverse(); const s = [0]; for (let i = 1; i < c.length; i++) s.push(s[i - 1] + Math.hypot((c[i][0] - c[i - 1][0]) * .7, c[i][1] - c[i - 1][1])); const L = s[s.length - 1] || 1, la = (t: number): [number, number] => { const d = t * L; let i = 1; while (i < s.length - 1 && s[i] < d) i++; const f = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [c[i - 1][0] + f * (c[i][0] - c[i - 1][0]), c[i - 1][1] + f * (c[i][1] - c[i - 1][1])]; };
  return [la(t1), ...c.filter((_, i) => s[i] > t1 * L && s[i] < t2 * L), la(t2)];
}
function drum(r: Retea, A: Prins, B: Prins) {
  const { n, a, b, dm, v, sens, cap, vec, lon, lat } = r, timp = (e: number) => dm[e] / 10 / (v[e] / 3.6), g = new Float64Array(n).fill(Infinity), prin = new Int32Array(n).fill(-1), gata = new Uint8Array(n), kx = Math.cos(B.y * 1e-5 * Math.PI / 180) * 1.1132, h = (i: number) => Math.hypot((lon[i] - B.x) * kx, (lat[i] - B.y) * 1.1132) / (120 / 3.6);
  const hk: number[] = [], hv: number[] = [], pune = (k: number, x: number) => { let i = hk.length; hk.push(k); hv.push(x); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = x; }, scoate = () => { const x = hv[0], k = hk.pop()!, y = hv.pop()!; if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = y; } return x; };
  let bun = Infinity, capat = -1; const start = (i: number, t: number) => { if (t < g[i]) { g[i] = t; prin[i] = -1; pune(t + h(i), i); } }, tA = timp(A.e), tB = timp(B.e);
  const aceeasi = A.e === B.e && (B.t >= A.t ? sens[A.e] & 1 : sens[A.e] & 2) ? Math.abs(B.t - A.t) : null; if (aceeasi !== null) bun = aceeasi * tA;
  if (sens[A.e] & 1) start(b[A.e], (1 - A.t) * tA); if (sens[A.e] & 2) start(a[A.e], A.t * tA);
  while (hk.length) {
    if (hk[0] >= bun) break; const i = scoate(); if (gata[i]) continue; gata[i] = 1;
    if (i === a[B.e] && sens[B.e] & 1 && g[i] + B.t * tB < bun) { bun = g[i] + B.t * tB; capat = i; } if (i === b[B.e] && sens[B.e] & 2 && g[i] + (1 - B.t) * tB < bun) { bun = g[i] + (1 - B.t) * tB; capat = i; }
    for (let q = cap[i]; q < cap[i + 1]; q++) { const e = vec[q], j = a[e] === i && sens[e] & 1 ? b[e] : b[e] === i && sens[e] & 2 ? a[e] : -1; if (j < 0 || gata[j]) continue; const t = g[i] + timp(e); if (t < g[j]) { g[j] = t; prin[j] = e; pune(t + h(j), j); } }
  }
  if (bun === Infinity) return null; if (capat < 0) return { s: bun, m: aceeasi! * dm[A.e] / 10, c: bucata(linie(r, A.e), A.t, B.t) };
  const lant: [number, number][] = []; let i = capat; while (prin[i] >= 0) { const e = prin[i], j = a[e] === i ? b[e] : a[e]; lant.push([e, j]); i = j; } lant.reverse();
  // Pornirea este din capătul `i`, sosirea prin capătul `capat`.
  const spreB = b[A.e] === i && !!(sens[A.e] & 1) && (a[A.e] !== i || (1 - A.t) * tA <= A.t * tA), dinA = a[B.e] === capat && !!(sens[B.e] & 1); let m = ((spreB ? 1 - A.t : A.t) * dm[A.e] + (dinA ? B.t : 1 - B.t) * dm[B.e]) / 10; const c: [number, number][] = [...bucata(linie(r, A.e), A.t, spreB ? 1 : 0)];
  for (const [e, j] of lant) { m += dm[e] / 10; const l = linie(r, e); if (a[e] !== j) l.reverse(); for (const q of l) c.push(q); } c.push(...bucata(linie(r, B.e), dinA ? 0 : 1, B.t)); return { s: bun, m, c };
}
export function traseu(puncte: { lat: number; lon: number }[]): Traseu | null {
  const r = citesteRetea(), p = puncte.map(x => prinde(r, x)); if (p.some(x => !x)) return null; const etape: Traseu['etape'] = [], linii: [number, number][] = [];
  for (let i = 1; i < p.length; i++) { const d = drum(r, p[i - 1]!, p[i]!); if (!d) return null; etape.push({ metri: Math.round(d.m), secunde: Math.round(d.s) }); for (const [x, y] of d.c) linii.push([+(x / 1e5).toFixed(5), +(y / 1e5).toFixed(5)]); }
  return { etape, linie: linii };
}
/** Timpii și distanțele de la un loc la mai multe, dintr-o singură căutare. */
export function distante(de: { lat: number; lon: number }, spre: { lat: number; lon: number }[]): ({ metri: number; secunde: number } | null)[] {
  const r = citesteRetea(), { n, a, b, dm, v, sens, cap, vec } = r, A = prinde(r, de), tinte = spre.map(x => prinde(r, x)), rez: ({ metri: number; secunde: number } | null)[] = tinte.map(() => null); if (!A) return rez;
  const timp = (e: number) => dm[e] / 10 / (v[e] / 3.6), g = new Float64Array(n).fill(Infinity), met = new Float64Array(n), gata = new Uint8Array(n), hk: number[] = [], hv: number[] = [];
  const pune = (k: number, x: number) => { let i = hk.length; hk.push(k); hv.push(x); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = x; }, scoate = () => { const x = hv[0], k = hk.pop()!, y = hv.pop()!; if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = y; } return x; };
  const bun = (i: number, s: number, m: number) => { const x = rez[i]; if (!x || s < x.secunde) rez[i] = { secunde: s, metri: m }; }, start = (i: number, t: number, m: number) => { if (t < g[i]) { g[i] = t; met[i] = m; pune(t, i); } };
  const capete = new Map<number, number[]>(); tinte.forEach((B, i) => { if (!B) return; if (A.e === B.e && (B.t >= A.t ? sens[A.e] & 1 : sens[A.e] & 2)) bun(i, Math.abs(B.t - A.t) * timp(A.e), Math.abs(B.t - A.t) * dm[A.e] / 10); for (const c of new Set([a[B.e], b[B.e]])) capete.set(c, [...(capete.get(c) || []), i]); });
  let deschise = tinte.filter(Boolean).length; const inchisa = new Uint8Array(tinte.length), tA = timp(A.e), mA = dm[A.e] / 10; if (sens[A.e] & 1) start(b[A.e], (1 - A.t) * tA, (1 - A.t) * mA); if (sens[A.e] & 2) start(a[A.e], A.t * tA, A.t * mA);
  // O țintă este gata când nimic din coadă nu mai poate ajunge la ea mai repede.
  const astept: number[] = []; while (hk.length && deschise) {
    const k = hk[0]; for (let q = astept.length - 1; q >= 0; q--) { const i = astept[q]; if (rez[i]!.secunde <= k) { astept.splice(q, 1); if (!inchisa[i]) { inchisa[i] = 1; deschise--; } } } if (!deschise) break;
    const i = scoate(); if (gata[i]) continue; gata[i] = 1;
    for (const t of capete.get(i) || []) { const B = tinte[t]!, tB = timp(B.e), mB = dm[B.e] / 10; if (i === a[B.e] && sens[B.e] & 1) bun(t, g[i] + B.t * tB, met[i] + B.t * mB); if (i === b[B.e] && sens[B.e] & 2) bun(t, g[i] + (1 - B.t) * tB, met[i] + (1 - B.t) * mB); if (rez[t] && !inchisa[t] && !astept.includes(t)) astept.push(t); }
    for (let q = cap[i]; q < cap[i + 1]; q++) { const e = vec[q], j = a[e] === i && sens[e] & 1 ? b[e] : b[e] === i && sens[e] & 2 ? a[e] : -1; if (j < 0 || gata[j]) continue; const t = g[i] + timp(e); if (t < g[j]) { g[j] = t; met[j] = met[i] + dm[e] / 10; pune(t, j); } }
  }
  return rez.map(x => x && { metri: Math.round(x.metri), secunde: Math.round(x.secunde) });
}
/** Localitatea de sub un punct pus cu mâna pe hartă. */
export function localitatea(p: { lat: number; lon: number }): string {
  let bun: Intrare | null = null, d = Infinity; const k = Math.cos(p.lat * Math.PI / 180); for (const i of citesteIntrari()) { if (i.tip !== 'L') continue; const x = Math.hypot((i.lon - p.lon) * k, i.lat - p.lat) - i.g * .012; if (x < d) { d = x; bun = i; } } return bun ? eticheta(bun) : '';
}
// ---- Adresa unui loc: numărul de casă de lângă el sau, unde harta nu are numere, strada pe care cade ----
const metri = (k: number, a: { lat: number; lon: number }, lat: number, lon: number) => Math.hypot((lon - a.lon) * k, lat - a.lat) * 111320;
/** Cea mai apropiată stradă cu nume, din plăcile hărții. */
async function stradaLanga(p: { lat: number; lon: number }, max: number) {
  const z = 14, n = 2 ** z, fx = (p.lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(p.lat * Math.PI / 180)) / Math.PI) / 2 * n, pas = 40075016 * Math.cos(p.lat * Math.PI / 180) / n; let bun = '', d = max;
  for (let tx = Math.floor(fx - max / pas); tx <= Math.floor(fx + max / pas); tx++) for (let ty = Math.floor(fy - max / pas); ty <= Math.floor(fy + max / pas); ty++) {
    const t = await placa('drumuri', z, tx, ty).catch(() => null), l = t && new VectorTile(new PbfReader(new Uint8Array(t))).layers.drum; if (!l) continue; const s = pas / l.extent, X = (fx - tx) * l.extent, Y = (fy - ty) * l.extent;
    for (let i = 0; i < l.length; i++) { const f = l.feature(i), nume = String(f.properties.n || ''); if (!nume) continue; for (const g of f.loadGeometry()) for (let q = 1; q < g.length; q++) { const a = g[q - 1], b = g[q], ux = b.x - a.x, uy = b.y - a.y, u2 = ux * ux + uy * uy, r = u2 ? Math.max(0, Math.min(1, ((X - a.x) * ux + (Y - a.y) * uy) / u2)) : 0, m = Math.hypot(X - a.x - r * ux, Y - a.y - r * uy) * s; if (m < d) { d = m; bun = nume; } } }
  }
  return bun ? { nume: bun, d } : null;
}
export async function adresaLa(p: { lat: number; lon: number }): Promise<string> {
  const k = Math.cos(p.lat * Math.PI / 180), lista = citesteIntrari(); let oras: Intrare | null = null, dO = Infinity, casaB: { i: Intrare; n: string } | null = null, dC = 60; const strazi: Intrare[] = [];
  for (const i of lista) { const m = metri(k, p, i.lat, i.lon); if (i.tip === 'L') { const x = m - i.g * 1336; if (x < dO) { dO = x; oras = i; } } else if (i.tip === 'S' && m < 6000) strazi.push(i); }
  for (const i of strazi) for (const [n, lat, lon] of numereleStrazii(i)) { const m = metri(k, p, lat, lon); if (m < dC) { dC = m; casaB = { i, n }; } }
  const s = await stradaLanga(p, 150); if (casaB && (dC <= 35 || !s || forma(miez(s.nume).join(' ')) === casaB.i.forma)) return eticheta(casaB.i, casaB.n); if (!s) return oras && dO < 15000 ? eticheta(oras) : '';
  // Strada din plăci are numai numele; localitatea ei este a străzii cu același nume din apropiere.
  const f = forma(miez(s.nume).join(' ')), a = strazi.filter(i => i.forma === f).sort((x, y) => metri(k, p, x.lat, x.lon) - metri(k, p, y.lat, y.lon))[0]; return a ? eticheta(a) : [s.nume, oras ? eticheta(oras) : ''].filter(Boolean).join(', ');
}
/** Adresa cerută din telefon, cu `lat` și `lon` în adresa cererii; gol dacă harta nu este instalată sau locul nu este în România. */
export async function adresaPunctului(url: string): Promise<string> {
  const q = new URL(url).searchParams, lat = Number(q.get('lat')), lon = Number(q.get('lon')); if (!q.get('lat') || !(lat > 43.5 && lat < 48.4 && lon > 20 && lon < 30) || !stareHarta().disponibila) return ''; return adresaLa({ lat, lon }).catch(() => '');
}
