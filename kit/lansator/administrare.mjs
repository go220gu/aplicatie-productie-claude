// /__kit/* : operațiile instalării, numai pentru administratori (sau pentru calculatorul-server, cu secretul local).
import { instaleazaHarta, stergeHarta, stareHarta } from './harta.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { NUME, verificaCopie } from './copii.mjs';
import { salveazaConfig, scrieAtomic } from './config.mjs';
import { citesteLicenta } from './licenta.mjs';
import { pregatesteActualizarea } from './actualizare.mjs';
import { mutaDatele } from './mutare.mjs';
import { rasfoiesteServer } from './stocare.mjs';
import { felTeren } from './teren.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod });
const egal = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
async function corp(req, limita = 65536) { const p = []; let n = 0; for await (const b of req) { n += b.length; if (n > limita) throw eroare('Cererea este prea mare.', 413); p.push(b); } try { return JSON.parse(Buffer.concat(p).toString('utf8') || '{}'); } catch { throw eroare('Cerere invalidă.'); } }

const BIROU = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'];

export function administrareInstalare(server) {
  async function utilizator(req) {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw eroare('Autentificarea este necesară.', 401);
    if (!server.porturi.baza) throw eroare('Aplicația repornește.', 503);
    const r = await fetch(`http://127.0.0.1:${server.porturi.baza}/api/collections/users/auth-refresh`, { method: 'POST', headers: { authorization: token } });
    if (!r.ok) throw eroare('Sesiunea a expirat. Autentifică-te din nou.', 401);
    return { ...(await r.json()).record, token };
  }
  /** Comanda se citește cu drepturile persoanei; nivelul „fișe comandă” al rolului hotărăște dacă poate și adăuga fișiere. */
  async function drepturiComanda(req, id, scrie) {
    const u = await utilizator(req); if (!/^[a-z0-9]{15}$/.test(id || '')) throw eroare('Comandă invalidă.');
    const r = await fetch(`http://127.0.0.1:${server.porturi.baza}/api/collections/comenzi/records/${id}`, { headers: { authorization: u.token } }); if (!r.ok) throw eroare('Comanda nu este disponibilă.', 404);
    const roluri = u.roluri || [], admin = roluri.includes('admin'), reguli = admin ? [] : (await server.cere('GET', '/api/collections/role_permissions/records?perPage=200')).items.filter(x => roluri.includes(x.role_id) || roluri.includes(x.role_name)).map(x => x.permissions?.fise_comanda);
    const edit = admin || reguli.includes('edit'); if (scrie ? !edit : !edit && !reguli.includes('view')) throw eroare('Rolul tău nu are acces la fișierele comenzii.', 403);
    const { stocare } = server, c = await server.cere('GET', `/api/collections/comenzi/records/${id}`); return { u, c, edit, birou: roluri.some(x => BIROU.includes(x)), dosar: await stocare.dosarComanda(id) };
  }
  /** Dosarul montajului și al campaniei urmează dreptul rolului la modulul lor. */
  async function drepturiTeren(req, fel, id, scrie) {
    const u = await utilizator(req); if (!/^[a-z0-9]{15}$/.test(id || '')) throw eroare('Identificator invalid.'); const roluri = u.roluri || [], admin = roluri.includes('admin'), cheie = fel === 'campanie' ? 'campanii' : 'montaje';
    const reguli = admin ? [] : (await server.cere('GET', '/api/collections/role_permissions/records?perPage=200')).items.filter(x => roluri.includes(x.role_id) || roluri.includes(x.role_name)).map(x => x.permissions?.[cheie]), edit = admin || reguli.includes('edit'); if (u.dezactivat || (scrie ? !edit : !edit && !reguli.includes('view'))) throw eroare('Rolul tău nu are acces la acest dosar.', 403);
    const c = await server.cere('GET', `/api/collections/${fel === 'campanie' ? 'campanii' : 'comenzi'}/records/${id}`).catch(() => { throw eroare('Nu mai există.', 404); }); return { u, c, edit, birou: true, dosar: await server.stocare.teren.dosarul(fel, id) };
  }
  const bilete = new Map();
  async function administrator(req, local) {
    if (local && egal(req.headers['x-kit-secret'], server.config.secretProgramator)) return { nume: 'linia de comandă', secret: true };
    const record = await utilizator(req);
    if (!record.roluri?.includes('admin')) throw eroare('Operație rezervată administratorului.', 403);
    return record;
  }
  // Restaurarea și actualizarea cer din nou parola: o sesiune uitată deschisă nu este suficientă.
  async function confirma(req, actor) {
    if (actor.secret) return;
    const parola = Buffer.from(String(req.headers['x-kit-parola'] || ''), 'base64').toString('utf8');
    // Cererea vine de la server, deci se verifică numai parola: codul din telefon a fost cerut la intrarea în cont.
    await server.cere('POST', '/api/collections/users/auth-with-password', { identity: actor.login_name || actor.email, password: parola }).catch(() => { throw eroare('Parola nu este corectă.', 403); });
  }
  const primeste = async (req, extensie) => { const f = path.join(server.date, 'temporar', `primit-${Date.now()}${extensie}`); await pipeline(req, fs.createWriteStream(f, { mode: 0o600 })); return f; };
  const fisierCopie = nume => { if (!NUME.test(nume)) throw eroare('Copie necunoscută.', 404); const f = path.join(server.date, 'copii', nume); if (!fs.existsSync(f)) throw eroare('Copia nu mai există.', 404); return f; };

  async function acces(req, res, raspuns, cale, metoda, scrie) {
    if (metoda === 'POST' && cale === 'acces/verifica') { const { domeniu } = await corp(req), { curataDomeniu } = await import('./acces.mjs'), d = curataDomeniu(domeniu), [dns, ip] = await Promise.all([server.acces.dns(d), server.acces.ipPublic()]); return raspuns(res, 200, { domeniu: d, dns, ip, corect: !!ip && dns.includes(ip) }); }
    if (metoda === 'POST' && cale === 'acces/gazduire') { const { gazduire } = await corp(req); if (!['local', 'propriu'].includes(gazduire)) throw eroare('Alege unde rulează aplicația.'); server.acces.inchideStandard(); server.acces.salveaza({ gazduire }); await server.acces.aplica(); return raspuns(res, 200, server.acces.stare()); }
    if (metoda === 'POST') { const x = await corp(req); await server.exclusiv('accesul din afară', () => server.acces.seteaza(x)); scrie(`Acces din afară: ${x.fel}`); }
    return raspuns(res, 200, server.acces.stare());
  }
  async function dosar(req, res, raspuns, cale, metoda, url, local) {
    if (cale === 'dosar/descarca' && metoda === 'GET') { const k = url.searchParams.get('bilet') || '', b = bilete.get(k); bilete.delete(k); if (!b || b.pana < Date.now()) throw eroare('Legătura de descărcare a expirat. Apasă din nou pe fișier.', 410); return server.stocare.trimite(b.dosar, b.cale, b.birou, res); }
    const s = server.stocare, campanie = url.searchParams.get('campanie'), id = campanie || url.searchParams.get('comanda'), fel = campanie ? 'campanie' : felTeren(id), sub = url.searchParams.get('cale') || '', bilet = cale === 'dosar/bilet', scrie = metoda === 'POST' && !bilet, d = fel === 'campanie' || fel === 'montaj' ? await drepturiTeren(req, fel, id, scrie) : await drepturiComanda(req, id, scrie), loc = d.dosar && s.config.locuri.find(l => l.id === d.dosar.loc);
    if (cale === 'dosar' && metoda === 'GET') { if (!loc) return raspuns(res, 200, { disponibil: !!s.locComenzi, creat: false, edit: d.edit }); return raspuns(res, 200, { disponibil: true, creat: true, edit: d.edit, loc: loc.nume, tip: loc.tip, numaiServer: s.numaiServer(loc), peServer: !!local, adresa: s.adresa(loc, [d.dosar.cale, sub].filter(Boolean).join('/')), fisiere: await s.lista(d.dosar, sub, d.birou) }); }
    if (cale === 'dosar/arhiva' && campanie) { if (scrie) { const x = await corp(req); await s.teren.arhiveaza(campanie, { probleme: x.probleme === true, observatii: x.observatii === true }, d.u.nume_complet || d.u.name || d.u.login_name || ''); server.jurnal(`Arhivă pentru client: ${d.c.titlu} (${d.u.login_name || d.u.id})`); } return raspuns(res, 200, { disponibil: !!s.locComenzi, stare: s.teren.arhive.get(campanie) || null, ultima: d.c.arhiva || null }); }
    if (cale === 'dosar/creeaza' && scrie) { if (fel) { await s.teren.creeaza(fel, id); s.teren.cere(fel, id); } else await s.creeaza(d.c); server.jurnal(`Dosar creat pentru ${d.c.numar || d.c.titlu || d.c.id} (${d.u.login_name || d.u.id})`); return raspuns(res, 200, { ok: true }); }
    if (!loc) throw eroare('Dosarul nu este încă creat.', 404);
    if (bilet) { if (!sub || (!d.birou && s.deBirou(sub))) throw eroare('Fișier indisponibil.', 403); for (const [k, b] of bilete) if (b.pana < Date.now()) bilete.delete(k); const k = crypto.randomBytes(24).toString('hex'); bilete.set(k, { dosar: d.dosar, cale: sub, birou: d.birou, pana: Date.now() + 60e3 }); return raspuns(res, 200, { bilet: k }); }
    if (cale === 'dosar/fisier' && metoda === 'GET') return s.trimite(d.dosar, sub, d.birou, res);
    if (cale === 'dosar/fisier' && scrie) { const f = await primeste(req, '.incarcat'); try { return raspuns(res, 200, { nume: await s.primeste(d.dosar, sub, url.searchParams.get('nume'), d.birou, f) }); } finally { fs.rmSync(f, { force: true }); } }
    if (['dosar/copiaza', 'dosar/sterge'].includes(cale) && scrie) {
      const x = await corp(req, 200000), r = cale === 'dosar/copiaza' ? await s.copiaza(d.dosar, x.surse, x.catre || '', d.birou) : await s.stergeDin(d.dosar, x.surse, d.birou);
      server.jurnal(`${cale === 'dosar/copiaza' ? 'Copiat' : 'Șters'} în dosarul ${d.c.numar || d.c.id}: ${r.join(', ').slice(0, 500)} (${d.u.login_name || d.u.id})`); return raspuns(res, 200, { ok: true, nume: r });
    }
    throw eroare('Operație necunoscută.', 404);
  }
  async function stocare(req, res, raspuns, cale, metoda, scrie) {
    const s = server.stocare, x = metoda === 'POST' ? await corp(req) : {}, { SABLON, verificaSablon, numeDosar } = await import('./stocare.mjs');
    if (cale === 'stocare/rasfoieste') return raspuns(res, 200, await s.rasfoieste(x));
    if (cale === 'stocare/loc') { const l = await s.salveazaLoc(x); scrie(`Loc de stocare salvat: ${l.nume}`); }
    if (cale === 'stocare/sterge') scrie(`Loc de stocare eliminat: ${s.sterge(x.id).nume}`);
    if (cale === 'stocare/proba') { const l = s.loc(x.id); try { await s.proba(l); s.stari[l.id] = { ...s.stari[l.id], la: new Date().toISOString(), eroare: '' }; server.stocareDupa = 0; } catch (e) { s.stari[l.id] = { ...s.stari[l.id], la: new Date().toISOString(), eroare: e.message }; throw e; } }
    if (cale === 'stocare/sablon') { s.config.sablon = verificaSablon(x); s.config.automat = x.automat !== false; if (s.config.automat && !s.config.deCand) s.config.deCand = new Date().toISOString(); s.salveaza(); scrie('Structura dosarelor a fost modificată'); }
    if (cale === 'stocare/creeaza') { const r = await s.completeaza({ toate: true }); void s.teren.bate({ toate: true }); return raspuns(res, 200, r); }
    if (cale === 'stocare/oglinda') { void s.oglindeste(); await new Promise(r => setTimeout(r, 300)); }
    if (cale === 'stocare/conecteaza') return raspuns(res, 200, await s.conecteaza(x.tip, x));
    if (cale === 'stocare/continua') return raspuns(res, 200, await s.continua(x.cheie, x.adresa));
    if (cale === 'stocare/biblioteci') return raspuns(res, 200, await s.biblioteci(x.id, x.cauta));
    if (cale === 'stocare/biblioteca') { s.alegeBiblioteca(x.id, x.biblioteca); return raspuns(res, 200, { ok: true }); }
    return raspuns(res, 200, { ...s.stare(), implicit: SABLON, exemplu: numeDosar(s.config.sablon, { numar: `CMD-${new Date().getFullYear()}-0012`, client: 'Client Exemplu', titlu: 'Casetă luminoasă', created: new Date().toISOString() }) });
  }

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

    // Pe un server închiriat domeniul se leagă înainte de primul cont, ca parola să nu treacă prin internet necriptată.
    if (['acces', 'acces/verifica', 'acces/gazduire'].includes(cale) && !req.headers.authorization && !req.headers['x-kit-secret']) {
      const i = await fetch(`http://127.0.0.1:${server.porturi.aplicatie}/api/identitate`).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!i) throw eroare('Aplicația pornește. Încearcă din nou în câteva secunde.', 503); if (i.configurat) throw eroare('Autentificarea este necesară.', 401);
      if (!local && !egal(String(req.headers['x-cod-instalare'] || '').trim(), server.config.codInstalare)) { await new Promise(r => setTimeout(r, 1000)); throw eroare('Scrie codul de instalare afișat pe server.', 403); }
      return acces(req, res, raspuns, cale, metoda, () => {});
    }
    if (cale === 'dosar' || cale.startsWith('dosar/')) return dosar(req, res, raspuns, cale, metoda, url, local);

    // Licența se poate citi de oricine are cont, pentru mesajul din aplicație; restul cere administrator.
    const actor = await administrator(req, local), scrie = text => server.jurnal(`${text} (${actor.login_name || actor.nume || actor.id})`);
    if (metoda === 'GET' && cale === 'stare') return raspuns(res, 200, server.stare());
    if (metoda === 'GET' && cale === 'jurnal') { const f = path.join(server.date, 'jurnale', 'craftelis.log'), s = fs.existsSync(f) ? fs.statSync(f).size : 0; res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...(url.searchParams.has('descarca') ? { 'content-disposition': 'attachment; filename="craftelis.log"' } : {}) }); return s ? fs.createReadStream(f, { start: Math.max(0, s - 200e3) }).pipe(res) : res.end(''); }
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
    if (cale === 'acces' || cale.startsWith('acces/')) return acces(req, res, raspuns, cale, metoda, scrie);
    if (cale === 'stocare' || cale.startsWith('stocare/')) return stocare(req, res, raspuns, cale, metoda, scrie);
    if (metoda === 'POST' && cale === 'dosare-server') return raspuns(res, 200, rasfoiesteServer((await corp(req)).cale));
    if (metoda === 'POST' && cale === 'muta-datele') { const x = await corp(req, 4096); await confirma(req, actor); return server.exclusiv('mutarea datelor', async () => raspuns(res, 200, await mutaDatele(server, x.dosar))); }
    if (cale === 'imagini' || cale.startsWith('imagini/')) {
      const g = server.imagini, x = metoda === 'POST' ? await corp(req, 4096) : {};
      if (metoda === 'GET' && cale === 'imagini/pregatire') return raspuns(res, 200, await g.pregatire(url.searchParams.get('dosar') || ''));
      if (metoda === 'GET' && cale === 'imagini/alt-calculator') return raspuns(res, 200, { text: await g.altCalculator() });
      if (metoda === 'POST' && cale === 'imagini/instaleaza') { const r = await g.instaleaza(x); scrie(`Instalarea generatorului de imagini în ${r.dosar}`); return raspuns(res, 200, r); }
      if (metoda === 'POST' && cale === 'imagini/intrerupe') return raspuns(res, 200, await g.intrerupe());
      if (metoda === 'POST' && cale === 'imagini/porneste') { scrie('Generatorul de imagini: pornire'); return raspuns(res, 200, await g.porneste()); }
      if (metoda === 'POST' && cale === 'imagini/opreste') { scrie('Generatorul de imagini: oprire'); return raspuns(res, 200, await g.opreste()); }
      if (metoda === 'POST' && cale === 'imagini/proba') return raspuns(res, 200, await g.proba());
      if (metoda === 'POST' && cale === 'imagini/sterge') { const r = await g.sterge(); scrie('Generatorul de imagini a fost șters de pe disc'); return raspuns(res, 200, r); }
      return raspuns(res, 200, await g.stareProaspata());
    }
    if (cale === 'harta') {
      if (metoda === 'GET') return raspuns(res, 200, stareHarta(server.date));
      if (metoda === 'POST') return server.exclusiv('instalarea hărții', async () => { const f = await primeste(req, '.harta'); try { let v; try { v = await instaleazaHarta(server.date, f); } catch (e) { throw eroare(e.message); } scrie(`Harta României ${v.versiune} a fost instalată`); return raspuns(res, 200, stareHarta(server.date)); } finally { fs.rmSync(f, { force: true }); } });
      if (metoda === 'DELETE') { stergeHarta(server.date); scrie('Harta României a fost ștearsă'); return raspuns(res, 200, stareHarta(server.date)); }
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
