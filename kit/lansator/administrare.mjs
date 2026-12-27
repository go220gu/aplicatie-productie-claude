// /__kit/* : operațiile instalării, numai pentru administratori (sau pentru calculatorul-server, cu secretul local).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { NUME, verificaCopie } from './copii.mjs';
import { salveazaConfig, scrieAtomic } from './config.mjs';
import { citesteLicenta } from './licenta.mjs';
import { pregatesteActualizarea } from './actualizare.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod });
const egal = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
async function corp(req, limita = 65536) { const p = []; let n = 0; for await (const b of req) { n += b.length; if (n > limita) throw eroare('Cererea este prea mare.', 413); p.push(b); } try { return JSON.parse(Buffer.concat(p).toString('utf8') || '{}'); } catch { throw eroare('Cerere invalidă.'); } }

export function administrareInstalare(server) {
  async function administrator(req, local) {
    if (local && egal(req.headers['x-kit-secret'], server.config.secretProgramator)) return { nume: 'linia de comandă', secret: true };
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw eroare('Autentificarea este necesară.', 401);
    if (!server.porturi.baza) throw eroare('Aplicația repornește.', 503);
    const r = await fetch(`http://127.0.0.1:${server.porturi.baza}/api/collections/users/auth-refresh`, { method: 'POST', headers: { authorization: token } });
    if (!r.ok) throw eroare('Sesiunea a expirat. Autentifică-te din nou.', 401);
    const { record } = await r.json();
    if (!record.roluri?.includes('admin')) throw eroare('Operație rezervată administratorului.', 403);
    return record;
  }
  // Restaurarea și actualizarea cer din nou parola: o sesiune uitată deschisă nu este suficientă.
  async function confirma(req, actor) {
    if (actor.secret) return;
    const parola = Buffer.from(String(req.headers['x-kit-parola'] || ''), 'base64').toString('utf8');
    const r = await fetch(`http://127.0.0.1:${server.porturi.baza}/api/collections/users/auth-with-password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: actor.login_name || actor.email, password: parola }) });
    if (!r.ok) throw eroare('Parola nu este corectă.', 403);
  }
  const primeste = async (req, extensie) => { const f = path.join(server.date, 'temporar', `primit-${Date.now()}${extensie}`); await pipeline(req, fs.createWriteStream(f, { mode: 0o600 })); return f; };
  const fisierCopie = nume => { if (!NUME.test(nume)) throw eroare('Copie necunoscută.', 404); const f = path.join(server.date, 'copii', nume); if (!fs.existsSync(f)) throw eroare('Copia nu mai există.', 404); return f; };

  return async (req, res, { local, raspuns }) => {
    const url = new URL(req.url, 'http://kit'), cale = url.pathname.slice('/__kit/'.length), metoda = req.method;
    if (metoda === 'GET' && cale === 'viu') return raspuns(res, 200, { produs: 'vertex', versiune: server.versiune, pregatit: !!server.porturi.aplicatie, ocupat: !!server.ocupat });
    if (metoda === 'GET' && cale === 'certificat') { if (!server.autoritate) throw eroare('Conexiunea sigură nu este disponibilă.', 404); res.writeHead(200, { 'content-type': 'application/x-x509-ca-cert', 'content-disposition': 'attachment; filename="vertex-certificat.crt"' }); return fs.createReadStream(server.autoritate).pipe(res); }
    if (metoda === 'POST' && cale === 'opreste') { if (!local || !egal(req.headers['x-kit-secret'], server.config.secretProgramator)) throw eroare('Nepermis.', 403); raspuns(res, 200, { ok: true }); setTimeout(() => process.emit('SIGTERM'), 100); return; }

    // Mutarea pe alt calculator: înainte de configurare nu există cont, deci restaurarea se acceptă numai de pe server.
    if (metoda === 'POST' && cale === 'restaureaza' && local && !req.headers.authorization && !req.headers['x-kit-secret']) {
      const i = await fetch(`http://127.0.0.1:${server.porturi.aplicatie}/api/identitate`).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!i) throw eroare('Aplicația pornește. Încearcă din nou în câteva secunde.', 503); if (i.configurat) throw eroare('Autentificarea este necesară.', 401);
      return server.exclusiv('restaurarea', async () => { const f = await primeste(req, '.zip'); try { try { verificaCopie(f, server.versiune); } catch (e) { throw eroare(e.message); } server.jurnal('Restaurare la prima configurare'); await server.restaureaza(f); } finally { fs.rmSync(f, { force: true }); } raspuns(res, 200, { ok: true }); });
    }

    // Licența se poate citi de oricine are cont, pentru mesajul din aplicație; restul cere administrator.
    const actor = await administrator(req, local), scrie = text => server.jurnal(`${text} (${actor.login_name || actor.nume || actor.id})`);
    if (metoda === 'GET' && cale === 'stare') return raspuns(res, 200, server.stare());
    if (metoda === 'GET' && cale === 'jurnal') { const f = path.join(server.date, 'jurnale', 'vertex.log'), s = fs.existsSync(f) ? fs.statSync(f).size : 0; res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...(url.searchParams.has('descarca') ? { 'content-disposition': 'attachment; filename="vertex.log"' } : {}) }); return s ? fs.createReadStream(f, { start: Math.max(0, s - 200e3) }).pipe(res) : res.end(''); }
    if (metoda === 'POST' && cale === 'copie') { const r = await server.exclusiv('copia de siguranță', () => server.copie('manual')); scrie('Copie manuală'); return raspuns(res, 200, r); }
    if (metoda === 'GET' && cale.startsWith('copii/')) { const n = cale.slice(6), f = fisierCopie(n); scrie(`Descărcare copie ${n}`); res.writeHead(200, { 'content-type': 'application/zip', 'content-length': fs.statSync(f).size, 'content-disposition': `attachment; filename="${n}"` }); return pipeline(fs.createReadStream(f), res).catch(() => {}); }
    if (metoda === 'POST' && cale === 'setari-copii') {
      const x = await corp(req); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.ora)) throw eroare('Ora trebuie scrisă în forma 02:30.');
      const dosar = String(x.dosarSuplimentar || '').trim();
      if (dosar) { if (!path.isAbsolute(dosar)) throw eroare('Scrie calea completă a dosarului.'); try { fs.mkdirSync(dosar, { recursive: true }); const p = path.join(dosar, '.vertex-proba'); fs.writeFileSync(p, ''); fs.rmSync(p); } catch { throw eroare('Serverul nu poate scrie în dosarul ales. Verifică drepturile sau dacă discul este conectat.'); } }
      server.config.copii = { ora: x.ora, pastreaza: Math.min(90, Math.max(3, Math.round(Number(x.pastreaza)) || 14)), pastreazaLunar: Math.min(36, Math.max(0, Math.round(Number(x.pastreazaLunar)) || 0)), dosarSuplimentar: dosar };
      salveazaConfig(server.date, server.config); scrie('Setările copiilor au fost modificate'); return raspuns(res, 200, server.stare());
    }
    if (metoda === 'POST' && cale === 'licenta') { const text = JSON.stringify(await corp(req)); let l; try { l = citesteLicenta(text, server.produs.cheiePublica); } catch (e) { throw eroare(e.message); } scrieAtomic(path.join(server.date, 'licenta.json'), text); scrie(`Licență instalată ${l.numar || ''}`); return raspuns(res, 200, server.stare()); }
    if (metoda === 'POST' && cale === 'restaureaza') {
      await confirma(req, actor); const nume = url.searchParams.get('nume');
      return server.exclusiv('restaurarea', async () => {
        const f = nume ? fisierCopie(nume) : await primeste(req, '.zip');
        try { try { verificaCopie(f, server.versiune); } catch (e) { throw eroare(e.message); } scrie(`Restaurare din ${nume || 'fișier încărcat'}`); await server.restaureaza(f); }
        finally { if (!nume) fs.rmSync(f, { force: true }); }
        raspuns(res, 200, { ok: true });
      });
    }
    if (metoda === 'POST' && cale === 'actualizeaza') {
      await confirma(req, actor);
      return server.exclusiv('actualizarea', async () => {
        const f = await primeste(req, '.pachet');
        try { const p = await pregatesteActualizarea(server, f); scrie(`Actualizare ${server.versiune} → ${p.versiune}`); raspuns(res, 200, { ok: true, versiune: p.versiune }); await p.aplica(); }
        finally { fs.rmSync(f, { force: true }); }
      });
    }
    throw eroare('Operație necunoscută.', 404);
  };
}
