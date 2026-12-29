// E-mail verificat cu cod, parolă uitată și verificare în doi pași, pe baza reală a kitului și un server SMTP local.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { bazaKit, PAROLA } from './fixtures/kit.mjs';
let k, ana, boss, smtp, mail; const mesaje = []; let refuza = false;
const post = async (pb, cale, corp) => { try { return { s: 200, d: await pb.send(`/api/craftelis/cont/${cale}`, { method: 'POST', body: corp || {}, requestKey: null }) }; } catch (e) { return { s: e.status, m: e.response?.message || '' }; } };
const codul = () => { const t = mesaje.at(-1).replace(/=\r?\n/g, ''); return t.match(/Subject:.*?(\d{6})/s)?.[1]; };
const totp = (cheie, pas = Math.floor(Date.now() / 30000)) => { let b = ''; for (const c of cheie) b += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'); const o = Buffer.from(b.match(/.{8}/g).map(x => parseInt(x, 2))), m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(pas)); const h = crypto.createHmac('sha1', o).update(m).digest(), i = h[19] & 15; return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0'); };
before(async () => {
  k = await bazaKit(); process.env.ALLOW_MAIL_SETUP = 'true'; mail = await import('../lib/server/accountMail.ts'); ana = (await k.persoana('ana.pop', ['vanzari'], { email: 'ana@example.invalid' })).pb; boss = (await k.persoana('boss', ['admin'])).pb;
  smtp = net.createServer(s => { s.setEncoding('utf8'); let date = false, rest = '', corp = ''; s.on('error', () => {}); s.write('220 local\r\n'); s.on('data', x => { rest += x; let i; while ((i = rest.indexOf('\r\n')) >= 0) { const l = rest.slice(0, i); rest = rest.slice(i + 2); if (date) { if (l === '.') { mesaje.push(corp); corp = ''; date = false; s.write('250 ok\r\n'); } else corp += `${l}\r\n`; } else if (l.startsWith('EHLO')) s.write('250-localhost\r\n250 AUTH PLAIN\r\n'); else if (l.startsWith('AUTH')) s.write(refuza ? '535 5.7.8 Username and Password not accepted\r\n' : '235 ok\r\n'); else if (l === 'DATA') { date = true; s.write('354 go\r\n'); } else if (l === 'QUIT') s.end('221 bye\r\n'); else s.write('250 ok\r\n'); } }); });
  await new Promise(r => smtp.listen(0, '127.0.0.1', r));
});
after(async () => { smtp?.close(); await k?.inchide(); });
const leaga = x => mail.configureMail(k.db, { action: 'connect', confirm: true, host: 'localhost', port: 2525, username: 'notificari@firma.invalid', password: 'secret', brand: 'Firma Test', to: 'boss@example.invalid', ...x });

test('contul de trimitere pornește numai dacă proba reușește, iar eroarea este explicată', async () => {
  assert.equal((await mail.mailInfo(k.db)).enabled, false); assert.equal((await post(ana, 'email', { adresa: 'x@example.invalid' })).s, 400);
  await assert.rejects(leaga({ host: 'smtp nu' }), /Verifică serverul/); await assert.rejects(leaga({ password: '' }), /Scrie parola/); await assert.rejects(leaga(), /nu răspunde/); assert.equal((await mail.mailInfo(k.db)).enabled, false);
  assert.match(mail.explainMail('535 5.7.8 Username and Password not accepted', 'smtp.gmail.com'), /parolă de aplicație/); assert.match(mail.explainMail('535', 'smtp.office365.com'), /Authenticated SMTP/); assert.match(mail.explainMail('dial tcp: lookup mail.x: no such host', 'mail.x'), /nu a fost găsit/);
  // Portul serverului local nu este printre cele permise în formular; se pune direct, ca pentru un server deja configurat.
  await k.db.settings.update({ smtp: { enabled: true, host: '127.0.0.1', port: smtp.address().port, username: 'u', password: 'p', tls: false, authMethod: 'PLAIN' }, meta: { ...(await k.db.settings.getAll()).meta, senderName: 'Firma Test', senderAddress: 'notificari@firma.invalid' } });
  const { templates, defaults } = await import('../lib/mailDesign.ts'); await k.db.collections.update('users', templates('Firma Test', defaults())); assert.equal((await mail.mailInfo(k.db)).enabled, true);
  const proba = await k.db.send('/api/craftelis/cont/proba', { method: 'POST', body: { catre: 'boss@example.invalid' } }); assert.equal(proba.ok, true, proba.eroare); assert.match(mesaje.at(-1), /123456/); assert.equal((await post(boss, 'proba', { catre: 'x@example.invalid' })).s, 403);
  refuza = true; const rea = await k.db.send('/api/craftelis/cont/proba', { method: 'POST', body: { catre: 'boss@example.invalid' } }); refuza = false; assert.equal(rea.ok, false); assert.match(mail.explainMail(rea.eroare, 'mail.firma.ro'), /utilizatorul sau parola/);
});
test('adresa se verifică cu codul primit, este unică și rămâne privată', async () => {
  assert.equal((await post(ana, 'email', { adresa: 'fara-arond' })).s, 400); let r = await post(ana, 'email', { adresa: 'Ana.Reala@example.invalid' }); assert.equal(r.s, 200, r.m); const cod = codul(); assert.match(cod, /^\d{6}$/); assert.doesNotMatch(mesaje.at(-1), /\{COD\}|\{RECORD/);
  const gresit = cod === '000000' ? '000001' : '000000'; assert.match((await post(ana, 'email-cod', { cod: gresit })).m, /nu este corect/); r = await post(ana, 'email-cod', { cod: `${cod.slice(0, 3)} ${cod.slice(3)}` }); assert.equal(r.s, 200, r.m); assert.equal(r.d.record.verified, true); assert.equal(r.d.record.email, 'ana.reala@example.invalid');
  assert.equal((await post(ana, 'email-cod', { cod })).s, 401, 'sesiunea veche s-a închis'); ana.authStore.save(r.d.token, r.d.record); assert.match((await post(ana, 'email-cod', { cod })).m, /expirat/);
  assert.match((await post(boss, 'email', { adresa: 'ana.reala@example.invalid' })).m, /alt cont/); assert.equal((await boss.collection('users').getOne(ana.authStore.record.id)).email || '', '');
  assert.match((await post(ana, 'email', { adresa: 'alta@example.invalid', parola: 'gresita' })).m, /Parola/); assert.equal((await post(ana, 'email', { adresa: 'alta@example.invalid', parola: PAROLA })).s, 200);
  for (let i = 0; i < 5; i++) await post(ana, 'email-cod', { cod: gresit }); assert.match((await post(ana, 'email-cod', { cod: codul() })).m, /expirat/, 'după cinci greșeli codul nu mai este bun');
});
test('notificarea pe e-mail ajunge numai la adresa verificată, cu textul scris ca text', async () => {
  const cere = (u, x) => k.db.send('/api/craftelis/notificari/email', { method: 'POST', body: { user: u, titlu: 'Comandă\r\nBcc: alt@example.invalid', text: '<b>Panou</b> & litere', ...x } }), n = mesaje.length;
  assert.deepEqual(await cere(ana.authStore.record.id), {}); assert.equal(mesaje.length, n + 1); const m = mesaje.at(-1); assert.match(m, /To:.*ana\.reala@example\.invalid/i); assert.doesNotMatch(m, /^Bcc:/mi); assert.match(m, /&lt;b&gt;Panou/); assert.doesNotMatch(m.slice(m.search(/text\/html/i)), /<b>Panou/i);
  assert.match((await cere(boss.authStore.record.id)).motiv, /verificată/); assert.equal(mesaje.length, n + 1);
});
test('parola uitată se schimbă cu codul, fără să arate ce conturi există', async () => {
  const c = k.client(), n = mesaje.length; assert.equal((await post(c, 'parola', { identitate: 'nimeni' })).s, 200); assert.equal((await post(c, 'parola', { identitate: 'boss' })).s, 200); assert.equal(mesaje.length, n, 'fără adresă verificată nu pleacă nimic');
  assert.equal((await post(c, 'parola', { identitate: 'ANA.POP' })).s, 200); assert.equal(mesaje.length, n + 1); const cod = codul(), date = { identitate: 'ana.pop', cod, parola: 'Parola-noua-9' };
  assert.equal((await post(c, 'parola-noua', { ...date, parola: 'scurt' })).s, 400); assert.equal((await post(c, 'parola-noua', { ...date, identitate: 'boss' })).s, 400); assert.equal((await post(c, 'parola-noua', date)).s, 200); assert.equal((await post(c, 'parola-noua', date)).s, 400);
  await assert.rejects(c.collection('users').authWithPassword('ana.pop', PAROLA)); const r = await c.collection('users').authWithPassword('ana.pop', 'Parola-noua-9'); ana.authStore.save(r.token, r.record);
});
test('verificarea în doi pași cere codul din telefon o singură dată și acceptă coduri de rezervă', async () => {
  const intra = (body, parola = 'Parola-noua-9') => k.client().collection('users').authWithPassword('ana.pop', parola, body ? { body: { identity: 'ana.pop', password: parola, ...body } } : {}).then(() => 'intrat', e => `${e.status} ${e.response?.data?.cod?.code || ''}`.trim());
  assert.match((await post(ana, 'doi-pasi/incepe', { parola: 'x' })).m, /Parola/); const { cheie } = (await post(ana, 'doi-pasi/incepe', { parola: 'Parola-noua-9' })).d; assert.match(cheie, /^[A-Z2-7]{32}$/); assert.equal(await intra(), 'intrat', 'nu se aplică până la confirmare');
  const pas = Math.floor(Date.now() / 30000); assert.equal((await post(ana, 'doi-pasi/confirma', { cod: '12' })).s, 400); const { coduri } = (await post(ana, 'doi-pasi/confirma', { cod: totp(cheie, pas) })).d; assert.equal(coduri.length, 8);
  assert.equal(await intra(), '428 cod_necesar'); assert.equal(await intra(null, 'gresita'), '400'); assert.equal(await intra({ cod: totp(cheie, pas) }), '401 cod_gresit', 'codul folosit nu mai este bun'); assert.equal(await intra({ cod: totp(cheie, pas + 1) }), 'intrat'); assert.equal(await intra({ cod: totp(cheie, pas - 5) }), '401 cod_gresit');
  assert.equal(await intra({ cod: coduri[0].toUpperCase() }), 'intrat'); assert.equal(await intra({ cod: coduri[0] }), '401 cod_gresit');
  const eu = await ana.collection('users').getOne(ana.authStore.record.id); assert.equal(eu.doi_pasi, true); assert.equal(eu.doi_pasi_cheie, undefined); assert.equal((await ana.collection('users').update(eu.id, { doi_pasi: false })).doi_pasi, true, 'nu se poate opri ocolind parola');
  // Serverul, când reconfirmă parola unui administrator, nu cere codul.
  assert.equal(await fetch(`${k.url}/api/collections/users/auth-with-password`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: k.db.authStore.token }, body: JSON.stringify({ identity: 'ana.pop', password: 'Parola-noua-9' }) }).then(r => r.status), 200);
  assert.equal((await post(ana, 'doi-pasi/reseteaza', { user: eu.id })).s, 403); assert.equal((await post(boss, 'doi-pasi/reseteaza', { user: eu.id })).s, 200); assert.equal(await intra(), 'intrat');
});
test('codurile greșite repetate blochează încercările', async () => {
  const { cheie } = (await post(boss, 'doi-pasi/incepe', { parola: PAROLA })).d; await post(boss, 'doi-pasi/confirma', { cod: totp(cheie) }); let s; for (let i = 0; i < 12; i++) s = await k.client().collection('users').authWithPassword('boss', PAROLA, { body: { identity: 'boss', password: PAROLA, cod: 'aaaaabbbbb' } }).catch(e => e.status); assert.equal(s, 429);
  assert.equal((await post(boss, 'doi-pasi/opreste', { parola: PAROLA })).s, 200); await k.client().collection('users').authWithPassword('boss', PAROLA);
});

test('verificarea obligatorie se pornește după contul administratorului și ține restul conturilor pe pagina contului', async () => {
  const cere = (pb, o) => pb.send('/api/craftelis/cont/stare', { method: 'GET', requestKey: null, ...o }), lista = pb => pb.collection('clienti').getList(1, 1, { requestKey: null }).then(() => 200, e => e.status);
  const nou = (await k.persoana('nou.coleg', ['vanzari'])).pb, id = nou.authStore.record.id, setari = (await boss.collection('app_settings').getList(1, 1)).items[0];
  assert.equal((await post(nou, 'ceruta', { ceruta: 'oricare' })).s, 403); assert.equal((await post(boss, 'ceruta', { ceruta: 'doi_pasi' })).s, 400); assert.equal((await post(boss, 'ceruta', { ceruta: 'altceva' })).s, 400);
  await boss.collection('app_settings').update(setari.id, { verificare_ceruta: 'doi_pasi' }); assert.equal((await k.db.collection('app_settings').getOne(setari.id)).verificare_ceruta, ''); assert.equal(await lista(nou), 200);
  await k.db.collection('users').update(boss.authStore.record.id, { email: 'boss2@example.invalid', verified: true }); await boss.collection('users').authWithPassword('boss', PAROLA); assert.equal((await post(boss, 'ceruta', { ceruta: 'oricare' })).s, 200);
  assert.equal((await cere(nou)).lipseste, true); assert.equal(await lista(nou), 403); assert.equal(await lista(boss), 200); assert.equal((await nou.collection('users').getOne(id)).id, id); await nou.collection('users').authRefresh();
  await assert.rejects(nou.collection('users').getOne(boss.authStore.record.id)); await assert.rejects(nou.collection('users').authRefresh({ headers: { 'X-Craftelis-Server': '1' } }), e => e.status === 403);
  await assert.rejects(nou.send('/api/batch', { method: 'POST', body: { requests: [{ method: 'POST', url: '/api/collections/clienti/records', body: { nume: 'X' } }] } }), e => e.status === 403);
  const { cheie } = (await post(nou, 'doi-pasi/incepe', { parola: PAROLA })).d; assert.equal((await post(nou, 'doi-pasi/confirma', { cod: totp(cheie) })).s, 200); assert.equal((await cere(nou)).lipseste, false); assert.equal(await lista(nou), 200);
  assert.equal((await post(boss, 'ceruta', { ceruta: '' })).s, 200);
});
