// Licență verificată local, fără internet. Lipsa sau expirarea ei nu blochează niciodată accesul la date:
// oprește doar actualizările și afișează un mesaj administratorului.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const canonic = v => Array.isArray(v) ? `[${v.map(canonic).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonic(v[k])}`).join(',')}}` : JSON.stringify(v);
const cheiePublica = b64 => crypto.createPublicKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'spki' });
export const semneaza = (obiect, pem) => crypto.sign(null, Buffer.from(canonic(obiect)), crypto.createPrivateKey(pem)).toString('base64');
export function semnaturaValida(document, cheie) {
  if (!cheie || !document?.semnatura) return false;
  const { semnatura, ...rest } = document;
  try { return crypto.verify(null, Buffer.from(canonic(rest)), cheiePublica(cheie), Buffer.from(semnatura, 'base64')); } catch { return false; }
}
export function citesteLicenta(text, cheie) {
  let l; try { l = JSON.parse(text); } catch { throw Error('Fișierul de licență nu poate fi citit.'); }
  if (l?.tip !== 'licenta' || !semnaturaValida(l, cheie)) throw Error('Licența nu este emisă de producător sau a fost modificată.');
  return l;
}
export function stareLicenta(date, config, produs, acum = Date.now()) {
  const zi = 864e5;
  try {
    const l = citesteLicenta(fs.readFileSync(path.join(date, 'licenta.json'), 'utf8'), produs.cheiePublica);
    const expira = l.valabilaPana ? Date.parse(`${l.valabilaPana}T23:59:59`) : Infinity;
    return { tip: expira >= acum ? 'activa' : 'expirata', firma: l.firma, numar: l.numar, valabilaPana: l.valabilaPana || null, utilizatori: l.utilizatori || null, zileRamase: Number.isFinite(expira) ? Math.max(0, Math.ceil((expira - acum) / zi)) : null };
  } catch (e) {
    const ramase = Math.ceil((Date.parse(config.instalatLa) + produs.zileEvaluare * zi - acum) / zi);
    return { tip: ramase > 0 ? 'evaluare' : 'evaluare_incheiata', zileRamase: Math.max(0, ramase), ...(e.code === 'ENOENT' ? {} : { problema: e.message }) };
  }
}
