/// <reference path="../pb_data/types.d.ts" />
// Contul propriu: adresa de e-mail verificată cu un cod, parola uitată și verificarea în doi pași.
routerAdd('GET', '/api/craftelis/cont/stare', (e) => { e.response.header().set('Cache-Control', 'no-store'); const c = require(`${__hooks}/cont.js`), u = e.auth && e.auth.collection().name === 'users' ? e.auth : null; return e.json(200, { email: c.activ(e.app), ceruta: u ? c.ceruta(e.app) : '', lipseste: !!u && c.lipseste(e.app, u) }); });

// Verificarea obligatorie: o pornește administratorul al cărui cont o are deja, iar restul conturilor pot doar să se verifice.
routerAdd('POST', '/api/craftelis/cont/ceruta', (e) => {
  const c = require(`${__hooks}/cont.js`), v = String(e.requestInfo().body.ceruta || ''), u = e.app.findRecordById('users', e.auth.id); if (!require(`${__hooks}/ajutor.js`).are(e.auth, 'admin')) throw new ForbiddenError('Numai administratorul poate schimba regula.');
  if (!['', 'email', 'doi_pasi', 'oricare'].includes(v)) throw new BadRequestError('Alege una dintre variante.'); if (v === 'email' && !c.activ(e.app)) throw new BadRequestError('Pornește întâi trimiterea de e-mailuri.'); if (!c.indeplineste(v, u)) throw new BadRequestError('Verifică întâi contul tău, apoi cere același lucru colegilor.');
  const s = e.app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0]; s.set('verificare_ceruta', v); e.app.save(s); c.sterge('verificare-ceruta');
  e.app.save(new Record(e.app.findCollectionByNameOrId('jurnal'), { entitate: 'cont', entitate_id: u.id, actiune: 'verificare_ceruta', descriere: v ? `Verificare obligatorie: ${{ email: 'e-mail', doi_pasi: 'doi pași', oricare: 'e-mail sau doi pași' }[v]}` : 'Verificarea conturilor este opțională', actor: u.id, actor_nume: u.getString('name') }));
  return e.json(200, { email: c.activ(e.app), ceruta: v, lipseste: false });
}, $apis.requireAuth('users'));
routerUse((e) => {
  const u = e.auth; if (!u || u.collection().name !== 'users') return e.next();
  const cale = e.request.url.path, server = !!e.request.header.get('X-Craftelis-Server') && cale.endsWith('/auth-refresh'); // rutele aplicației lucrează în numele colegului, deci cer și ele contul verificat
  if (!cale.startsWith('/api/') || !server && /^\/api\/(craftelis\/cont\/(stare|email|email-cod|doi-pasi\/(incepe|confirma))$|health|realtime|files\/|collections\/users\/auth-)/.test(cale) || !server && cale === `/api/collections/users/records/${u.id}` || e.request.method === 'GET' && /^\/api\/collections\/(app_settings|role_permissions)\/records/.test(cale)) return e.next();
  if (require(`${__hooks}/cont.js`).lipseste(e.app, u)) throw new ForbiddenError('Verifică întâi contul, din pagina Contul meu.'); return e.next();
});
onRecordUpdateRequest((e) => { if (!e.hasSuperuserAuth()) e.record.set('verificare_ceruta', e.record.original().getString('verificare_ceruta')); e.next(); }, 'app_settings');

// Adresa devine a contului numai după ce codul primit pe ea este scris în aplicație.
routerAdd('POST', '/api/craftelis/cont/email', (e) => {
  const c = require(`${__hooks}/cont.js`), i = e.requestInfo().body, adresa = String(i.adresa || '').trim().toLowerCase(), eu = e.auth;
  if (eu.collection().name !== 'users') throw new ForbiddenError(''); if (!c.activ(e.app)) throw new BadRequestError('Trimiterea de e-mailuri nu este pornită.');
  if (adresa.length > 254 || !/^[^\s@<>;,"]+@[^\s@<>;,"]+\.[^\s@<>;,"]+$/.test(adresa)) throw new BadRequestError('Adresa de e-mail nu este corectă.');
  const u = e.app.findRecordById('users', eu.id); if (u.verified() && u.email() === adresa) throw new BadRequestError('Adresa este deja verificată.');
  if (u.verified() && !u.validatePassword(String(i.parola || ''))) { c.limiteaza(`parola:${u.id}`, 8, 15); throw new BadRequestError('Parola nu este corectă.'); }
  let altul = null; try { altul = e.app.findAuthRecordByEmail('users', adresa); } catch (_) { /* liberă */ } if (altul && altul.id !== u.id) throw new BadRequestError('Adresa este folosită de alt cont.');
  c.limiteaza(`trimis:${u.id}`, 5, 60); const cod = c.codNou(`email:${u.id}`, { adresa });
  try { c.trimite(e.app, adresa, u.getString('name'), 'verificare', cod); } catch (x) { c.sterge(`email:${u.id}`); console.error('e-mail cont', x); throw new BadRequestError('Mesajul nu a putut fi trimis. Verifică adresa sau anunță administratorul.'); }
  return e.json(200, { trimis: true });
}, $apis.requireAuth('users'));
routerAdd('POST', '/api/craftelis/cont/email-cod', (e) => {
  const c = require(`${__hooks}/cont.js`), x = c.verificaCod(`email:${e.auth.id}`, e.requestInfo().body.cod), u = e.app.findRecordById('users', e.auth.id);
  u.setEmail(x.adresa); u.setVerified(true); u.setEmailVisibility(false); e.app.save(u);
  // Schimbarea adresei închide sesiunile vechi; cea de acum continuă cu un drept de acces nou.
  return $apis.recordAuthResponse(e, u, 'cod');
}, $apis.requireAuth('users'));

// Parola uitată. Răspunsul este același și când contul nu există sau nu are adresă verificată.
routerAdd('POST', '/api/craftelis/cont/parola', (e) => {
  const c = require(`${__hooks}/cont.js`), id = String(e.requestInfo().body.identitate || '').trim().toLowerCase(); if (!c.activ(e.app)) throw new BadRequestError('Trimiterea de e-mailuri nu este pornită.'); if (!id || id.length > 254) throw new BadRequestError('Scrie numele de utilizator sau adresa de e-mail.');
  c.limiteaza(`cerut:${e.request.header.get('X-Real-IP') || e.realIP()}`, 20, 60); let u = null; try { u = id.includes('@') ? e.app.findAuthRecordByEmail('users', id) : e.app.findFirstRecordByFilter('users', 'login_name = {:n}', { n: id }); } catch (_) { /* necunoscut */ }
  if (u && u.verified() && u.email() && !u.getBool('dezactivat')) try { c.limiteaza(`trimis:${u.id}`, 5, 60); c.trimite(e.app, u.email(), u.getString('name'), 'resetare', c.codNou(`parola-cod:${u.id}`, {})); } catch (x) { console.error('parolă uitată', x); }
  return e.json(200, { trimis: true });
});
routerAdd('POST', '/api/craftelis/cont/parola-noua', (e) => {
  const c = require(`${__hooks}/cont.js`), i = e.requestInfo().body, id = String(i.identitate || '').trim().toLowerCase(), parola = String(i.parola || ''); c.limiteaza(`parola-noua:${e.request.header.get('X-Real-IP') || e.realIP()}`, 30, 60);
  if (parola.length < 8 || parola.length > 71) throw new BadRequestError('Parola are între 8 și 71 de caractere.');
  let u = null; try { u = id.includes('@') ? e.app.findAuthRecordByEmail('users', id) : e.app.findFirstRecordByFilter('users', 'login_name = {:n}', { n: id }); } catch (_) { /* necunoscut */ } if (!u || u.getBool('dezactivat')) throw new BadRequestError('Codul nu este corect.');
  c.verificaCod(`parola-cod:${u.id}`, i.cod); u.setPassword(parola); e.app.save(u); return e.json(200, { ok: true });
});

// Numai aplicația serverului încearcă setările de trimitere; textul erorii ajută la completarea lor.
routerAdd('POST', '/api/craftelis/cont/proba', (e) => {
  try { require(`${__hooks}/cont.js`).trimite(e.app, String(e.requestInfo().body.catre || ''), 'Test', 'verificare', '123456'); return e.json(200, { ok: true }); } catch (x) { return e.json(200, { ok: false, eroare: String(x).slice(0, 500) }); }
}, $apis.requireSuperuserAuth());

// ---- Doi pași ----
routerAdd('POST', '/api/craftelis/cont/doi-pasi/{actiune}', (e) => {
  const c = require(`${__hooks}/cont.js`), i = e.requestInfo().body, actiune = e.request.pathValue('actiune'), u = e.app.findRecordById('users', e.auth.id);
  if (actiune === 'reseteaza') {
    if (!require(`${__hooks}/ajutor.js`).are(e.auth, 'admin')) throw new ForbiddenError('Numai administratorul poate opri verificarea altui cont.');
    const x = e.app.findRecordById('users', String(i.user || '')); c.opreste(e.app, x); e.app.save(new Record(e.app.findCollectionByNameOrId('jurnal'), { entitate: 'cont', entitate_id: x.id, actiune: 'doi_pasi_oprit', descriere: `Verificarea în doi pași a fost oprită pentru ${x.getString('name')}`, actor: u.id, actor_nume: u.getString('name') })); return e.json(200, { ok: true });
  }
  c.limiteaza(`doi:${u.id}`, 20, 15);
  if (actiune === 'incepe') {
    if (u.getBool('doi_pasi')) throw new BadRequestError('Verificarea în doi pași este deja pornită.'); if (!u.validatePassword(String(i.parola || ''))) throw new BadRequestError('Parola nu este corectă.');
    const cheie = $security.randomStringWithAlphabet(32, c.ALFABET); c.scrie(`doi-cheie:${u.id}`, { cheie }, 20 * 60000); return e.json(200, { cheie });
  }
  if (actiune === 'confirma') {
    const x = c.citeste(`doi-cheie:${u.id}`); if (!x) throw new BadRequestError('A trecut prea mult timp. Ia-o de la început.'); const pas = c.pasValid(x.cheie, String(i.cod || '').replace(/\D/g, ''), 0); if (!pas) throw new BadRequestError('Codul nu este corect. Verifică și ora telefonului: trebuie să fie setată automat.');
    const coduri = []; for (let n = 0; n < 8; n++) coduri.push($security.randomStringWithAlphabet(10, 'abcdefghjkmnpqrstuvwxyz23456789'));
    u.set('doi_pasi', true); u.set('doi_pasi_cheie', x.cheie); u.set('doi_pasi_ultim', pas); u.set('doi_pasi_coduri', coduri.map(k => c.amprenta(u.id, k))); e.app.saveNoValidate(u); c.sterge(`doi-cheie:${u.id}`); return e.json(200, { coduri: coduri.map(k => `${k.slice(0, 5)}-${k.slice(5)}`) });
  }
  if (actiune === 'opreste') { if (!u.validatePassword(String(i.parola || ''))) throw new BadRequestError('Parola nu este corectă.'); c.opreste(e.app, u); return e.json(200, { ok: true }); }
  throw new NotFoundError('');
}, $apis.requireAuth('users'));

// După parola corectă, contul protejat cere și codul. Serverul aplicației, care doar reconfirmă o parolă, este exceptat.
onRecordAuthWithPasswordRequest((e) => {
  const u = e.record; if (!u || !u.getBool('doi_pasi') || e.hasSuperuserAuth() || !u.validatePassword(e.password)) return e.next();
  const c = require(`${__hooks}/cont.js`), cod = e.requestInfo().body.cod, eroare = (stare, cheie, text) => new ApiError(stare, text, { cod: new ValidationError(cheie, text) });
  if (!cod) throw eroare(428, 'cod_necesar', 'Scrie codul din aplicația de autentificare.');
  c.limiteaza(`autentificare:${u.id}`, 10, 10); if (!c.folosesteCod(e.app, u, cod)) throw eroare(401, 'cod_gresit', 'Codul nu este corect sau a fost deja folosit.');
  c.sterge(`autentificare:${u.id}`); return e.next();
}, 'users');
// Starea protecției se schimbă numai prin pașii de mai sus.
onRecordUpdateRequest((e) => { if (!e.hasSuperuserAuth()) e.record.set('doi_pasi', e.record.original().getBool('doi_pasi')); e.next(); }, 'users');
onRecordCreateRequest((e) => { if (!e.hasSuperuserAuth()) e.record.set('doi_pasi', false); e.next(); }, 'users');
