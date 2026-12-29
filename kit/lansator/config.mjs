// Dosarul de date și configurarea locală. Secretele se generează la prima pornire și nu părăsesc calculatorul.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const WINDOWS = process.platform === 'win32';
const secret = (n = 32) => `k${crypto.randomBytes(n).toString('base64url')}`; // litera din față: o valoare care începe cu „-” ar fi luată drept opțiune

/** După o mutare, dosarul vechi conține numai trimiterea către cel nou; urmată și de reinstalare. */
export function dosarDate(radacina) {
  let d = dosarInitial(radacina);
  for (let i = 0; i < 5; i++) { const f = path.join(d, 'mutat.txt'); if (!fs.existsSync(f)) break; const nou = fs.readFileSync(f, 'utf8').trim(); if (!fs.existsSync(path.join(nou, 'config.json'))) throw Error(`Datele au fost mutate în ${nou}, dar dosarul nu este disponibil. Conectează discul și pornește din nou.`); d = nou; }
  return d;
}
function dosarInitial(radacina) {
  if (process.env.VERTEX_DATE) return path.resolve(process.env.VERTEX_DATE);
  const indicat = path.join(radacina, 'dosar-date.txt');
  if (fs.existsSync(indicat)) return path.resolve(radacina, fs.readFileSync(indicat, 'utf8').trim());
  if (WINDOWS) {
    // Până la 1.1 produsul s-a numit „Vertex”; o instalare veche își păstrează dosarul.
    const p = process.env.ProgramData || 'C:\\ProgramData', vechi = path.join(p, 'Vertex'), nou = path.join(p, 'Craftelis');
    return !['config.json', 'mutat.txt'].some(f => fs.existsSync(path.join(nou, f))) && ['config.json', 'mutat.txt'].some(f => fs.existsSync(path.join(vechi, f))) ? vechi : nou;
  }
  return path.join(radacina, 'date');
}

export function scrieAtomic(fisier, continut, mode = 0o600) {
  const temporar = `${fisier}.${process.pid}.tmp`;
  const fd = fs.openSync(temporar, 'w', mode);
  try { fs.writeFileSync(fd, continut); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temporar, fisier);
}

/** Perechea cu care serverul își semnează notificările către telefoane. Rămâne aceeași la actualizare: alta ar deconecta dispozitivele. */
function cheiTelefon() { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const p = e.getPrivateKey(); return { publica: e.getPublicKey().toString('base64url'), privata: Buffer.concat([Buffer.alloc(32 - p.length), p]).toString('base64url') }; }

export function incarcaConfig(date, produs) {
  fs.mkdirSync(date, { recursive: true, mode: 0o700 });
  for (const sub of ['copii', 'jurnale', 'temporar']) fs.mkdirSync(path.join(date, sub), { recursive: true });
  const fisier = path.join(date, 'config.json');
  let config = {};
  if (fs.existsSync(fisier)) {
    try { config = JSON.parse(fs.readFileSync(fisier, 'utf8')); }
    catch { throw Error(`Fișierul de configurare este deteriorat: ${fisier}. Restaurează-l sau redenumește-l pentru a genera unul nou.`); }
  }
  const implicit = {
    port: produs.portImplicit, portSigur: produs.portImplicit + 363, instalatLa: new Date().toISOString(), idInstalare: crypto.randomUUID(),
    codInstalare: String(crypto.randomInt(0, 1e8)).padStart(8, '0'),
    administratorBaza: { email: 'server@vertex.invalid', parola: secret(24) }, secretProgramator: secret(32),
    copii: { ora: '02:30', pastreaza: 14, pastreazaLunar: 6, dosarSuplimentar: '' }, fusOrar: '', mediu: {}, ...(config.cheiTelefon ? {} : { cheiTelefon: cheiTelefon() }),
  };
  const complet = { ...implicit, ...config, copii: { ...implicit.copii, ...config.copii } };
  if (JSON.stringify(complet) !== JSON.stringify(config)) scrieAtomic(fisier, JSON.stringify(complet, null, 2));
  return complet;
}
export const salveazaConfig = (date, config) => scrieAtomic(path.join(date, 'config.json'), JSON.stringify(config, null, 2));
