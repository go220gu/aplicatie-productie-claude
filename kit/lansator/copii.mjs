// Copii de siguranță: arhivă consistentă făcută de baza de date, cu versiunea notată în ea.
import fs from 'node:fs';
import path from 'node:path';
import { extrage, metadate, noteaza, citesteZip } from './zip.mjs';

export const NUME = /^(?:craftelis|vertex)-[a-z]+-\d{8}-\d{6}\.zip$/;
export const compara = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const stampila = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

export function listaCopii(date) {
  const dosar = path.join(date, 'copii');
  return fs.readdirSync(dosar).filter(n => NUME.test(n)).map(n => {
    const s = fs.statSync(path.join(dosar, n)), m = metadate(path.join(dosar, n));
    return { nume: n, marime: s.size, creata: m.creata || s.mtime.toISOString(), motiv: m.motiv || '', versiune: m.versiune || '' };
  }).sort((a, b) => b.creata.localeCompare(a.creata));
}
export async function creeazaCopie({ date, baza, versiune, config, jurnal, motiv = 'manual' }) {
  const nume = `craftelis-${motiv.replace(/[^a-z]/g, '') || 'manual'}-${stampila()}.zip`, temporar = `kit-${Date.now()}.zip`;
  await baza.cere('POST', '/api/backups', { name: temporar }, 30 * 60e3);
  const sursa = path.join(date, 'pb_data', 'backups', temporar), destinatie = path.join(date, 'copii', nume);
  fs.renameSync(sursa, destinatie);
  noteaza(destinatie, { produs: 'vertex', versiune, creata: new Date().toISOString(), motiv });
  if (!citesteZip(destinatie).intrari.some(e => e.nume === 'data.db')) { fs.rmSync(destinatie); throw Error('Copia nu conține baza de date.'); }
  let avertisment = '';
  const extra = config.copii.dosarSuplimentar;
  if (extra) {
    try { fs.mkdirSync(extra, { recursive: true }); fs.copyFileSync(destinatie, path.join(extra, nume)); }
    catch (e) { avertisment = `Copia a fost făcută, dar nu a putut fi duplicată în ${extra}.`; jurnal(`${avertisment} ${e.message}`); }
  }
  for (const dosar of [path.join(date, 'copii'), ...(extra && !avertisment ? [extra] : [])]) curata(dosar, config.copii);
  jurnal(`Copie de siguranță: ${nume}`);
  return { nume, avertisment };
}
/** Păstrează ultimele N copii și câte una pe lună; cele făcute înainte de restaurare/actualizare intră în aceeași regulă. */
export function depasite(nume, { pastreaza, pastreazaLunar }) {
  const toate = nume.filter(n => NUME.test(n)).sort((a, b) => b.slice(-19).localeCompare(a.slice(-19))), pastrate = new Set(toate.slice(0, Math.max(3, pastreaza)));
  const ultimeleLuni = [...new Set(toate.map(n => n.slice(-19, -13)))].sort().reverse().slice(0, pastreazaLunar);
  for (const l of ultimeleLuni) { const prima = [...toate].reverse().find(n => n.slice(-19, -13) === l); if (prima) pastrate.add(prima); }
  return toate.filter(n => !pastrate.has(n));
}
export function curata(dosar, reguli) { for (const n of depasite(fs.readdirSync(dosar), reguli)) fs.rmSync(path.join(dosar, n)); }
export function verificaCopie(fisier, versiune) {
  const z = citesteZip(fisier), m = metadate(fisier);
  if (!z.intrari.some(e => e.nume === 'data.db')) throw Object.assign(Error('Fișierul nu este o copie de siguranță a aplicației.'), { cod: 400 });
  if (m.versiune && compara(m.versiune, versiune) > 0) throw Object.assign(Error(`Copia a fost făcută cu versiunea ${m.versiune}, mai nouă decât cea instalată (${versiune}). Actualizează întâi aplicația.`), { cod: 400 });
  return m;
}
/** Despachetează copia alături de baza în lucru și îi verifică integritatea. */
export async function pregatesteBaza(date, fisier) {
  const nou = path.join(date, 'temporar', `restaurare-${Date.now()}`);
  try { await extrage(fisier, nou, { filtru: n => !n.startsWith('backups/') }); }
  catch (e) { fs.rmSync(nou, { recursive: true, force: true }); throw e.code && !String(e.code).startsWith('Z_') ? e : Object.assign(Error(`Copia este deteriorată și nu a fost folosită. ${e.message}`), { cod: 400 }); }
  fs.mkdirSync(path.join(nou, 'backups'), { recursive: true });
  return nou;
}
/** Baza trebuie să fie oprită. Datele vechi se păstrează până la confirmarea pornirii. */
export async function inlocuiesteBaza(date, nou) {
  const curent = path.join(date, 'pb_data'), vechi = path.join(date, 'temporar', `inainte-${Date.now()}`);
  if (fs.existsSync(curent)) await redenumeste(curent, vechi);
  try { await redenumeste(nou, curent); } catch (e) { if (fs.existsSync(vechi)) await redenumeste(vechi, curent); throw e; }
  return {
    confirma: () => fs.rmSync(vechi, { recursive: true, force: true }),
    anuleaza: async () => { fs.rmSync(curent, { recursive: true, force: true }); if (fs.existsSync(vechi)) await redenumeste(vechi, curent); },
  };
}
async function redenumeste(a, b) { for (let i = 0; ; i++) { try { return fs.renameSync(a, b); } catch (e) { if (i > 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 500)); } } }
