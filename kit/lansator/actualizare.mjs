// Actualizare din fișier: semnătură, integritate, copie de siguranță, probă și revenire automată.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { extrage } from './zip.mjs';
import { compara } from './copii.mjs';
import { semnaturaValida, stareLicenta } from './licenta.mjs';
import { scrieAtomic } from './config.mjs';

export const REPORNESTE = 75;
const eroare = mesaj => Object.assign(Error(mesaj), { cod: 400 });
export const fisierCurent = radacina => path.join(radacina, 'versiuni', 'curent.json');
export const citesteCurent = radacina => JSON.parse(fs.readFileSync(fisierCurent(radacina), 'utf8'));
export const scrieCurent = (radacina, v) => scrieAtomic(fisierCurent(radacina), JSON.stringify(v, null, 2), 0o644);
const amprenta = f => new Promise((ok, nu) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', d => h.update(d)).on('error', nu).on('end', () => ok(h.digest('hex'))); });
export function toateFisierele(dosar, baza = dosar) { return fs.readdirSync(dosar, { withFileTypes: true }).flatMap(d => { const p = path.join(dosar, d.name); return d.isDirectory() ? toateFisierele(p, baza) : [path.relative(baza, p).replaceAll('\\', '/')]; }); }
export async function verificaDosar(dosar, manifest) {
  const gasite = toateFisierele(dosar).filter(n => n !== 'pachet.json').sort(), asteptate = Object.keys(manifest.fisiere).sort();
  if (gasite.length !== asteptate.length || gasite.some((n, i) => n !== asteptate[i])) throw eroare('Pachetul este incomplet sau conține fișiere străine.');
  for (let i = 0; i < gasite.length; i += 32) await Promise.all(gasite.slice(i, i + 32).map(async n => { if (await amprenta(path.join(dosar, n)) !== manifest.fisiere[n]) throw eroare(`Fișier modificat în pachet: ${n}`); }));
}
export async function pregatesteActualizarea(server, fisier) {
  const { radacina, produs, versiune, date, config } = server, proba = path.join(radacina, 'versiuni', `.nou-${Date.now()}`);
  try {
    try { await extrage(fisier, proba, { filtru: n => n === 'pachet.json' }); } catch { throw eroare('Fișierul ales nu este un pachet de actualizare.'); }
    let m; try { m = JSON.parse(fs.readFileSync(path.join(proba, 'pachet.json'), 'utf8')); } catch { throw eroare('Fișierul ales nu este un pachet de actualizare.'); }
    if (m.tip !== 'actualizare' || !semnaturaValida(m, produs.cheiePublica)) throw eroare('Pachetul nu este semnat de producător. Nu a fost instalat.');
    if (m.platforma !== `${process.platform}-${process.arch}`) throw eroare(`Pachetul este pentru alt sistem (${m.platforma}).`);
    if (!/^\d+\.\d+\.\d+$/.test(m.versiune) || compara(m.versiune, versiune) <= 0) throw eroare(`Versiunea din pachet (${m.versiune}) nu este mai nouă decât cea instalată (${versiune}).`);
    const l = stareLicenta(date, config, produs);
    if (l.tip === 'evaluare_incheiata' || (l.tip === 'expirata' && m.publicataLa > l.valabilaPana)) throw eroare('Actualizarea cere o licență valabilă la data publicării ei. Datele și funcțiile actuale rămân disponibile.');
    try { await extrage(fisier, proba, { limita: 3e9 }); } catch (e) { throw e.code && !String(e.code).startsWith('Z_') ? e : eroare(`Pachetul este deteriorat: ${e.message} Descarcă-l din nou.`); }
    await verificaDosar(proba, m);
    const tinta = path.join(radacina, 'versiuni', m.versiune);
    fs.rmSync(tinta, { recursive: true, force: true }); fs.renameSync(proba, tinta);
    return { versiune: m.versiune, aplica: async () => {
      const copie = await server.copie('actualizare');
      scrieCurent(radacina, { versiune: m.versiune, precedenta: versiune, copie: copie.nume, proba: true });
      await server.inchide(); process.exit(REPORNESTE);
    } };
  } catch (e) { fs.rmSync(proba, { recursive: true, force: true }); throw e; }
}
