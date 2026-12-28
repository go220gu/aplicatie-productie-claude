// Pachetul „harta României”: fișier separat, pus de instalator sau încărcat din aplicație.
import fs from 'node:fs'; import path from 'node:path'; import { scrieAtomic } from './config.mjs'; import { citesteZip, extrage } from './zip.mjs';
const FISIERE = ['fond.pmtiles', 'drumuri.pmtiles', 'cautare.tsv', 'drumuri.bin', 'locuri.json', 'limite.json', 'pachet.json'], OPTIONALE = ['numere.tsv', 'numere.pmtiles'], TOATE = [...FISIERE, ...OPTIONALE];
export const dosarHarta = date => path.join(date, 'harta');
const citeste = date => { try { return JSON.parse(fs.readFileSync(path.join(dosarHarta(date), 'harta.json'), 'utf8')); } catch { return null; } };
export function stareHarta(date) {
  const m = citeste(date); if (!m) return { instalata: false, versiune: '', marime: 0 };
  const d = path.join(dosarHarta(date), m.dosar); return { instalata: true, versiune: m.versiune, marime: TOATE.reduce((s, f) => s + (fs.statSync(path.join(d, f), { throwIfNoEntry: false })?.size || 0), 0) };
}
// Dosarul vechi poate fi încă deschis de aplicație; ce nu se poate șterge acum se șterge la pornirea următoare.
const curata = (date, pastreaza) => { const d = dosarHarta(date); for (const n of fs.existsSync(d) ? fs.readdirSync(d) : []) if (/^v-/.test(n) && n !== pastreaza) try { fs.rmSync(path.join(d, n), { recursive: true, force: true }); } catch { /* încă folosit */ } };
export async function instaleazaHarta(date, fisier) {
  let intrari; try { intrari = citesteZip(fisier).intrari.map(e => e.nume); } catch { throw Error('Fișierul nu este un pachet de hartă complet. Descarcă-l din nou.'); }
  if (!FISIERE.every(f => intrari.includes(f))) throw Error('Fișierul nu este un pachet cu harta României.');
  const nume = `v-${Date.now().toString(36)}`, d = path.join(dosarHarta(date), nume);
  try {
    await extrage(fisier, d, { filtru: n => TOATE.includes(n), limita: 3e9 }); const p = JSON.parse(fs.readFileSync(path.join(d, 'pachet.json'), 'utf8')); if (p.tip !== 'harta' || p.format !== 1 || !/^[\w.-]{1,30}$/.test(p.versiune)) throw Error('Pachetul de hartă cere o versiune mai nouă a aplicației.');
    scrieAtomic(path.join(dosarHarta(date), 'harta.json'), JSON.stringify({ versiune: p.versiune, dosar: nume })); curata(date, nume); return p;
  } catch (e) { fs.rmSync(d, { recursive: true, force: true }); throw e.code === 'ENOSPC' ? Error('Nu este loc pe disc pentru hartă.') : e; }
}
export function stergeHarta(date) { fs.rmSync(path.join(dosarHarta(date), 'harta.json'), { force: true }); curata(date, ''); }
/** Pachetul lăsat de instalator în dosarul de date se instalează la pornire. O hartă greșită nu oprește aplicația. */
export async function preiaHartaNoua(date, jurnal) {
  const f = path.join(date, 'noua.harta'); try { curata(date, citeste(date)?.dosar || ''); if (!fs.existsSync(f)) return; const p = await instaleazaHarta(date, f); jurnal(`Harta României ${p.versiune} a fost instalată.`); } catch (e) { jurnal(`Harta nu a putut fi instalată: ${e.message}`); } finally { try { fs.rmSync(f, { force: true }); } catch { /* se reîncearcă la pornirea următoare */ } }
}
