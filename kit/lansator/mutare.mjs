// Mută datele aplicației pe alt disc al serverului. Datele vechi se păstrează; în locul lor rămâne o trimitere către noul dosar.
import fs from 'node:fs';
import path from 'node:path';
import { WINDOWS } from './config.mjs';
import { toateFisierele } from './actualizare.mjs';
import { spawnSync } from 'node:child_process';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod });
const RETEA = /^(cifs|smb3?|smbfs|nfs4?|sshfs|davfs|9p|ceph|glusterfs|fuse\..*)$/;
export function inRetea(cale) {
  if (WINDOWS) return /^(\\\\|\/\/)/.test(cale);
  try { const m = fs.readFileSync('/proc/mounts', 'utf8').split('\n').map(l => l.split(' ')).filter(m => m[1] && (cale === m[1] || cale.startsWith(m[1] === '/' ? '/' : `${m[1]}/`))).sort((a, b) => b[1].length - a[1].length)[0]; return !!m && RETEA.test(m[2]); } catch { return false; }
}
export function verificaTinta(server, dosar) {
  if (typeof dosar !== 'string' || !path.isAbsolute(dosar.trim())) throw eroare('Scrie calea completă a dosarului.'); const t = path.resolve(dosar.trim());
  if (/^(\\\\|\/\/)/.test(dosar.trim()) || inRetea(t)) throw eroare('Baza de date trebuie să stea pe un disc al serverului: pe un NAS se poate deteriora. Pe NAS pune dosarele comenzilor și copiile de siguranță.');
  for (const [a, b] of [[server.date, t], [t, server.date], [server.radacina, t]]) { const r = path.relative(a, b); if (!r || (!r.startsWith('..') && !path.isAbsolute(r))) throw eroare('Alege un dosar separat de cel actual și de cel al aplicației.'); }
  if (fs.existsSync(t) && (!fs.statSync(t).isDirectory() || fs.readdirSync(t).length)) throw eroare('Alege un dosar gol sau unul nou.');
  return t;
}
export async function mutaDatele(server, dosar) {
  const vechi = server.date, nou = verificaTinta(server, dosar), sarite = new Set(['temporar', 'procese.json', 'mutat.txt']), exista = fs.existsSync(nou);
  try { fs.mkdirSync(nou, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(nou, '.proba'), ''); fs.rmSync(path.join(nou, '.proba')); } catch { throw eroare('Aplicația nu poate scrie în dosarul ales. Verifică drepturile lui.'); }
  const marime = toateFisierele(vechi).reduce((s, f) => s + fs.statSync(path.join(vechi, f)).size, 0), s = fs.statfsSync(nou); if (s.bavail * s.bsize < marime * 1.2 + 5e8) { if (!exista) fs.rmSync(nou, { recursive: true }); throw eroare('Nu este destul spațiu liber pe discul ales.'); }
  if (WINDOWS) spawnSync('icacls', [nou, '/inheritance:r', '/grant:r', '*S-1-5-19:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', '/Q'], { windowsHide: true });
  await server.opresteServicii();
  try {
    for (const n of fs.readdirSync(vechi)) if (!sarite.has(n)) await fs.promises.cp(path.join(vechi, n), path.join(nou, n), { recursive: true, preserveTimestamps: true });
    fs.mkdirSync(path.join(nou, 'temporar'), { recursive: true });
    for (const f of toateFisierele(vechi)) if (!sarite.has(f.split('/')[0]) && f !== 'jurnale/craftelis.log' && fs.statSync(path.join(vechi, f)).size !== fs.statSync(path.join(nou, f)).size) throw Error(`Fișier copiat incomplet: ${f}`);
    server.schimbaDosar(nou); await server.pornesteServicii();
    fs.writeFileSync(path.join(vechi, 'mutat.txt'), nou);
  } catch (e) {
    server.jurnal(`Mutarea datelor nu a reușit: ${e.message}`); await server.opresteServicii(); server.schimbaDosar(vechi); await server.pornesteServicii();
    if (!exista) fs.rmSync(nou, { recursive: true, force: true }); throw eroare('Datele nu au putut fi mutate. Aplicația folosește în continuare dosarul vechi.', 500);
  }
  // Baza veche nu mai este pornită niciodată din greșeală; rămâne pe disc până o șterge administratorul.
  try { fs.renameSync(path.join(vechi, 'pb_data'), path.join(vechi, `pb_data-inainte-de-mutare-${Date.now()}`)); } catch (e) { server.jurnal(`Datele vechi au rămas în ${vechi}: ${e.message}`); }
  server.jurnal(`Datele au fost mutate din ${vechi} în ${nou}.`); return { vechi, nou };
}
