// Stocare, dosarele comenzilor, acces din afară și mutarea datelor, pe baza reală. Are nevoie de rclone (VERTEX_RCLONE); NAS-ul și certificatul se probează cu smbd și Pebble, când sunt instalate.
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import Module from 'node:module';
import { pocketbase } from './fixtures/kit.mjs';
import { dosarDate, incarcaConfig } from '../../kit/lansator/config.mjs';
import { Server, creeazaJurnal } from '../../kit/lansator/server.mjs';
import { caleSigura, mesaj, numeDosar, numeSigur, SABLON, verificaSablon } from '../../kit/lansator/stocare.mjs';
import { curataDomeniu } from '../../kit/lansator/acces.mjs';

process.env.NODE_PATH = path.resolve(import.meta.dirname, '../node_modules'); Module._initPaths();
const rclone = process.env.VERTEX_RCLONE, pebble = process.env.VERTEX_PEBBLE, smbd = ['/usr/sbin/smbd'].find(f => fs.existsSync(f)) && process.getuid?.() === 0, faraRclone = !rclone && 'fără VERTEX_RCLONE';
const kit = path.resolve(import.meta.dirname, '../../kit'), radacina = fs.mkdtempSync(path.join(os.tmpdir(), 'vertex-gazduire-')), date = path.join(radacina, 'date'), dosar = path.join(radacina, 'versiuni/1.1.0');
const portLiber = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); }), dorme = ms => new Promise(r => setTimeout(r, ms));
const altDisc = fs.mkdtempSync(path.join(os.tmpdir(), 'vertex-disc-'));
const produs = { nume: 'Craftelis', portImplicit: 8080, zileEvaluare: 60, cheiePublica: '' }, porniti = []; let s, port, admin, hala, vanzari, aplicatieFalsa, configurat = false;
const PAROLA = 'Fixture-12345';
const cere = (cale, { corp, token, antete = {}, metoda, host = `localhost:${port}`, p = port, tls } = {}) => new Promise((ok, nu) => {
  const r = (tls ? https : http).request({ host: '127.0.0.1', port: p, path: cale, method: metoda || (corp === undefined ? 'GET' : 'POST'), headers: { host, ...(token ? { authorization: `Bearer ${token}` } : {}), ...antete }, ...(tls ? { servername: tls, rejectUnauthorized: false } : {}) }, x => { const b = [], cert = x.socket.getPeerCertificate?.(); x.on('data', d => b.push(d)); x.on('end', () => { const t = Buffer.concat(b).toString(); let j; try { j = JSON.parse(t); } catch { /* text */ } ok({ cod: x.statusCode, j, t, antete: x.headers, cert }); }); });
  r.on('error', nu); r.end(corp === undefined ? undefined : typeof corp === 'string' ? corp : JSON.stringify(corp));
});
const adauga = (c, x) => s.cere('POST', `/api/collections/${c}/records`, x);
const comanda = (n, x = {}) => adauga('comenzi', { titlu: 'Casetă: "lumi/noasă"', client: 'Ștefan & Fiii', numar: `CMD-2026-${n}`, status: 'noua', este_ferma: true, ...x });
before(async () => {
  const exe = process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase'; fs.mkdirSync(path.join(dosar, 'baza'), { recursive: true }); fs.copyFileSync(pocketbase, path.join(dosar, 'baza', exe)); fs.chmodSync(path.join(dosar, 'baza', exe), 0o755);
  fs.cpSync(path.join(kit, 'pb_migrations'), path.join(dosar, 'baza/migrari'), { recursive: true }); fs.cpSync(path.join(kit, 'pb_hooks'), path.join(dosar, 'baza/reguli'), { recursive: true });
  port = await portLiber(); const sigur = await portLiber(), tunel = await portLiber(); fs.mkdirSync(date); fs.writeFileSync(path.join(date, 'config.json'), JSON.stringify({ port, portSigur: sigur, portTunel: tunel }));
  fs.writeFileSync(path.join(radacina, 'dosar-date.txt'), date);
  aplicatieFalsa = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); if (q.url.startsWith('/api/dosare/')) { if (q.headers.authorization !== `Bearer ${s.config.secretProgramator}`) r.statusCode = 401; return r.end(JSON.stringify(q.url.includes('/modificate') ? { randuri: [] } : q.url.includes('/fisier/') ? 'x' : { fel: '', client: 'Țiglă', titlu: 'Panou', creat: '2026-12-31 10:00:00.000Z', dosare: ['1 Informatii', '2 Poze'], fisiere: [{ cheie: 'aaaaaaaaaaaaaaa', cale: '2 Poze/a.jpg', semn: '1' }] })); } r.end(JSON.stringify({ configurat, local: q.headers['x-kit-local'], ip: q.headers['x-real-ip'], adresa: q.headers['x-kit-adresa'] })); }); await new Promise(r => aplicatieFalsa.listen(0, '127.0.0.1', r));
  s = new Server({ radacina, versiune: '1.1.0', date, config: incarcaConfig(date, produs), produs, jurnal: creeazaJurnal(date, false) }); s.pornesteAplicatia = async () => { s.porturi.aplicatie = aplicatieFalsa.address().port; };
  await s.asculta(); await s.pornesteServicii();
  for (const [n, r] of [['admin', 'admin'], ['hala', 'operator'], ['vanzari', 'vanzari']]) await adauga('users', { login_name: `${n}.test`, name: n, roluri: [r], password: PAROLA, passwordConfirm: PAROLA });
  const intra = async n => (await cere('/pb/api/collections/users/auth-with-password', { corp: { identity: `${n}.test`, password: PAROLA }, antete: { 'content-type': 'application/json' } })).j.token; [admin, hala, vanzari] = [await intra('admin'), await intra('hala'), await intra('vanzari')];
});
after(async () => { await s?.inchide(); aplicatieFalsa?.close(); aplicatieFalsa?.closeAllConnections(); for (const p of porniti) p.kill('SIGKILL'); for (const d of [radacina, altDisc]) fs.rmSync(d, { recursive: true, force: true }); });

test('prima fișă dintr-o zi, pe poziția 0, intră în calendar', async () => {
  const c = await comanda('0900', { este_ferma: false }), r = await cere('/pb/api/collections/calendar_entries/records', { token: vanzari, corp: { day: '2026-12-28', slot: 0, comanda: c.id }, antete: { 'content-type': 'application/json' } }); assert.equal(r.cod, 200, r.t); assert.equal(r.j.slot, 0);
});
test('numele dosarelor sunt sigure și nu pot ieși din locul ales', () => {
  assert.equal(numeSigur('  Bannere <3x2>: "Țiglă" / roșu... '), 'Bannere 3x2 Tigla rosu'); assert.equal(numeSigur('CON'), '_CON'); assert.equal(numeSigur('../../etc'), 'etc');
  assert.equal(numeDosar({ nume: '{an}/{luna}/{numar} {client} - {titlu}' }, { numar: 'CMD-1', client: '../x', titlu: 'a/b', created: '2026-03-02 10:00:00Z' }), '2026/03/CMD-1 x - a b');
  for (const x of ['../a', 'a/../../b', 'a\\..\\b', 'a/./b']) assert.throws(() => caleSigura(x)); assert.throws(() => verificaSablon({ nume: '{client}' }), /numar/); assert.throws(() => verificaSablon({ nume: '{numar} {pret}' }), /necunoscut/);
  assert.equal(curataDomeniu(' https://Productie.Firma.ro/login '), 'productie.firma.ro'); for (const x of ['firma', '1.2.3.4', 'a b.ro', '-x.ro']) assert.throws(() => curataDomeniu(x));
});
test('mesajele de stocare spun cauza', () => {
  assert.match(mesaj('mkdir \\\\?\\D:\\Comenzi\\CMD-1: Access is denied.'), /LOCAL SERVICE/); assert.match(mesaj('NT_STATUS: {Access Denied} STATUS_ACCESS_DENIED'), /refuzat/); assert.match(mesaj('googleapi: Error 403: storageQuotaExceeded'), /loc liber/);
});
test('adresa pentru colegi se află din partajarea Windows', async () => {
  const { adresaPartajata } = await import('../../kit/lansator/stocare.mjs'), linie = (nume, cale) => `    ${nume}    REG_MULTI_SZ    CSCFlags=0\\0MaxUses=4294967295\\0Path=${cale}\\0Permissions=0\\0ShareName=${nume}\\0Type=0`.replaceAll('\\\\0', '\\0');
  const reg = ['HKEY_LOCAL_MACHINE\\SYSTEM', linie('Tot discul', 'D:\\'), linie('Comenzi 2026', 'D:\\Lucru\\Comenzi'), linie('Ascuns$', 'D:\\Lucru\\Comenzi\\X'), ''].join('\r\n');
  assert.equal(adresaPartajata(reg, 'd:\\lucru\\comenzi', 'SERVER'), '\\\\SERVER\\Comenzi 2026'); assert.equal(adresaPartajata(reg, 'D:\\Lucru\\Comenzi\\X\\Y', 'SERVER'), '\\\\SERVER\\Comenzi 2026\\X\\Y');
  assert.equal(adresaPartajata(reg, 'D:\\Lucru\\Comenzi noi', 'SERVER'), '\\\\SERVER\\Tot discul\\Lucru\\Comenzi noi'); assert.equal(adresaPartajata(reg, 'E:\\Comenzi', 'SERVER'), ''); assert.equal(adresaPartajata('', 'D:\\x', 'S'), '');
});
test('dreptul pierdut după partajare se reface o singură dată, numai pentru dosarul implicat', async () => {
  const { Stocare } = await import('../../kit/lansator/stocare.mjs'), x = new Stocare({ config: { stocare: { locuri: [{ id: 'a', tip: 'dosar', cale: '/lucru' }, { id: 'b', tip: 'dosar', cale: '/altul' }] } }, jurnal() {} }), redate = []; let rulari = 0, reusite = 1;
  x.redaDreptul = c => { redate.push(c); return true; }; x.executa = async () => { if (++rulari <= reusite) throw Object.assign(Error('x'), { interzis: true }); return 'ok'; };
  assert.equal(await x.rclone(['mkdir', '/lucru/c']), 'ok'); assert.deepEqual([rulari, redate], [2, ['/lucru']]); rulari = 0; reusite = 9; await assert.rejects(x.rclone(['mkdir', '/lucru/c'])); assert.equal(rulari, 2);
  rulari = 0; x.redaDreptul = () => false; await assert.rejects(x.rclone(['mkdir', '/lucru/c'])); assert.equal(rulari, 1); rulari = 0; await assert.rejects(x.rclone(['mkdir', 'nas:c'])); assert.equal(rulari, 1);
});
test('cererile venite prin tunel sau proxy nu primesc drepturile calculatorului-server', async () => {
  assert.equal((await cere('/x')).j.local, '1');
  for (const h of ['cf-connecting-ip', 'x-forwarded-for', 'forwarded', 'via']) assert.equal((await cere('/x', { antete: { [h]: '203.0.113.9' } })).j.local, '0', h);
  assert.equal((await cere('/x', { host: 'productie.firma.ro' })).j.local, '0');
  const t = (await cere('/x', { p: s.acces.portTunel, host: 'localhost', antete: { 'cf-connecting-ip': '203.0.113.9' } })).j; assert.deepEqual([t.local, t.ip, t.adresa], ['0', '203.0.113.9', 'https://localhost']);
  assert.equal((await cere('/pb/_/', { p: s.acces.portTunel, host: 'localhost' })).cod, 403); assert.equal((await cere('/__kit/restaureaza', { p: s.acces.portTunel, host: 'localhost', corp: 'x' })).cod, 401);
});
test('înainte de configurare accesul cere calculatorul-server sau codul; după, administratorul', async () => {
  assert.equal((await cere('/__kit/acces')).cod, 200); assert.equal((await cere('/__kit/acces', { host: 'x.ro' })).cod, 403); assert.equal((await cere('/__kit/acces', { host: 'x.ro', antete: { 'x-cod-instalare': s.config.codInstalare } })).cod, 200);
  configurat = true; assert.equal((await cere('/__kit/acces')).cod, 401); assert.equal((await cere('/__kit/acces', { token: vanzari })).cod, 403); assert.equal((await cere('/__kit/acces', { token: admin })).cod, 200);
  for (const c of ['stocare', 'stocare/rasfoieste', 'stocare/loc', 'dosare-server', 'muta-datele']) assert.equal((await cere(`/__kit/${c}`, { token: hala, corp: c === 'stocare' ? undefined : {} })).cod, 403, c);
});
test('dosarele montajelor și campaniilor urmează dreptul la modul, iar descărcarea merge cu un bilet de unică folosință', { skip: faraRclone }, async () => {
  const loc = path.join(radacina, 'teren'), l = await cere('/__kit/stocare/loc', { token: admin, corp: { tip: 'dosar', cale: loc, comenzi: true } }); assert.equal(l.cod, 200, l.t); s.stocare.config.automat = false;
  const m = await comanda('0800', { id: 'mtjabcdefghijk1', este_ferma: false, status: 'montaj' }), c = await adauga('campanii', { titlu: 'Vitrine', client: 'X', stare: 'lucru' }), q = `/__kit/dosar?comanda=${m.id}`, qc = `campanie=${c.id}`;
  assert.equal((await cere(q)).cod, 401); assert.equal((await cere(q, { token: hala })).cod, 403); assert.equal((await cere(`/__kit/dosar?${qc}`, { token: hala })).cod, 403); assert.deepEqual((await cere(q, { token: vanzari })).j, { disponibil: true, creat: false, edit: true });
  assert.equal((await cere(`/__kit/dosar/creeaza?comanda=${m.id}`, { token: vanzari, corp: {} })).cod, 200); for (let i = 0; i < 100 && !fs.existsSync(path.join(loc, 'Montaje/2026-12-31 Tigla - Panou/2 Poze/a.jpg')); i++) await dorme(50); assert(fs.existsSync(path.join(loc, 'Montaje/2026-12-31 Tigla - Panou/2 Poze/a.jpg'))); assert.equal((await s.cere('GET', `/api/collections/comenzi/records/${m.id}`)).manual_path, '');
  const sters = await cere(`/__kit/dosar/sterge?comanda=${m.id}`, { token: vanzari, corp: { surse: ['2 Poze'] } }); assert.equal(sters.cod, 409, sters.t); const b = (cale, token = vanzari) => cere(`/__kit/dosar/bilet?comanda=${m.id}&cale=${encodeURIComponent(cale)}`, { token, corp: {} }); assert.equal((await b('2 Poze/a.jpg', hala)).cod, 403); const { bilet } = (await b('2 Poze/a.jpg')).j, ia = () => cere(`/__kit/dosar/descarca?bilet=${bilet}`); assert.equal((await ia()).t, '"x"'); assert.equal((await ia()).cod, 410);
  assert.equal((await cere(`/__kit/dosar/arhiva?${qc}`, { token: hala, corp: {} })).cod, 403); assert.deepEqual((await cere(`/__kit/dosar/arhiva?${qc}`, { token: vanzari })).j, { disponibil: true, stare: null, ultima: null });
  await cere('/__kit/stocare/sterge', { token: admin, corp: { id: s.stocare.config.locuri[0].id } }); s.stocare.config.automat = true; s.stocare.config.deCand = ''; await s.cere('DELETE', `/api/collections/comenzi/records/${m.id}`); await s.cere('DELETE', `/api/collections/campanii/records/${c.id}`);
});
test('dosarul comenzii se creează singur, cu drepturi pe roluri', { skip: faraRclone }, async () => {
  const loc = path.join(radacina, 'fisiere'), post = (c, corp, token = admin) => cere(`/__kit/stocare/${c}`, { token, corp });
  const veche = await comanda('0001'); await dorme(1100);
  assert.equal((await post('loc', { tip: 'dosar', cale: path.join(date, 'x') })).cod, 400); assert.equal((await post('loc', { tip: 'dosar', cale: '\\\\nas\\x' })).cod, 400);
  const l = await post('loc', { tip: 'dosar', cale: loc, comenzi: true, copii: true, adresaColegi: '\\\\SERVER\\Comenzi' }); assert.equal(l.cod, 200, l.t); assert.deepEqual(fs.readdirSync(loc), []);
  const c = await comanda('0002'), schita = await comanda('0003', { este_ferma: false }); assert.deepEqual(await s.stocare.completeaza(), { create: 1, ramase: 0 });
  assert.deepEqual(fs.readdirSync(loc), ['CMD-2026-0002 Stefan & Fiii - Caseta lumi noasa']); assert.deepEqual(fs.readdirSync(path.join(loc, fs.readdirSync(loc)[0])).sort(), SABLON.dosare.map(d => d.nume).sort());
  const cc = await s.cere('GET', `/api/collections/comenzi/records/${c.id}`); assert.equal(cc.manual_path, '\\\\SERVER\\Comenzi\\CMD-2026-0002 Stefan & Fiii - Caseta lumi noasa\\4 Taiere si prelucrare'); assert.match(cc.path_nas_print, /3 Print$/);
  assert.deepEqual((await post('creeaza', {})).j, { create: 1, ramase: 0 }); assert.equal((await s.stocare.dosarComanda(veche.id)).cale.startsWith('CMD-2026-0001'), true); assert.equal(await s.stocare.dosarComanda(schita.id), null);
  const d = (t, q = '') => cere(`/__kit/dosar?comanda=${c.id}${q}`, { token: t }), urca = (t, cale, nume, corp) => cere(`/__kit/dosar/fisier?comanda=${c.id}&cale=${encodeURIComponent(cale)}&nume=${encodeURIComponent(nume)}`, { token: t, corp });
  assert.equal((await d(vanzari)).j.fisiere.length, 6); const h = (await d(hala)).j; assert.equal(h.fisiere.length, 5); assert.equal(h.edit, false); assert.equal((await d(hala, '&cale=6%20oferte%20si%20facturi')).cod, 403); assert.equal((await d(null)).cod, 401);
  assert.equal((await urca(hala, '3 Print', 'a.pdf', 'x')).cod, 403); assert.equal((await urca(vanzari, '3 Print', 'Afiș "A1".pdf', 'conținut')).j.nume, 'Afis A1.pdf'); assert.equal((await urca(vanzari, '3 Print', 'Afiș "A1".pdf', 'altul')).j.nume, 'Afis A1 (2).pdf');
  const f = await cere(`/__kit/dosar/fisier?comanda=${c.id}&cale=${encodeURIComponent('3 Print/Afis A1.pdf')}`, { token: hala }); assert.equal(f.t, 'conținut'); assert.equal((await cere(`/__kit/dosar/fisier?comanda=${c.id}&cale=${encodeURIComponent('../CMD-2026-0001 x')}`, { token: vanzari })).cod, 400);
  // Adresa nouă ajunge și în comenzile existente; ce a scris omul rămâne.
  const cit = async id => { const x = await s.cere('GET', `/api/collections/comenzi/records/${id}`); return [x.manual_path, x.path_nas_print]; }, lc = l.j.locuri[0];
  await s.cere('PATCH', `/api/collections/comenzi/records/${veche.id}`, { manual_path: 'Z:\\ales de om', path_nas_print: '' }); assert.equal((await post('loc', { id: lc.id, tip: 'dosar', cale: loc, comenzi: true, copii: true, adresaColegi: 'P:\\Comenzi' })).cod, 200); await s.stocare.completeaza();
  assert.deepEqual(await cit(c.id), ['P:\\Comenzi\\CMD-2026-0002 Stefan & Fiii - Caseta lumi noasa\\4 Taiere si prelucrare', 'P:\\Comenzi\\CMD-2026-0002 Stefan & Fiii - Caseta lumi noasa\\3 Print']); const v = await cit(veche.id); assert.equal(v[0], 'Z:\\ales de om'); assert.match(v[1], /^P:\\Comenzi\\CMD-2026-0001.*3 Print$/);
  const op = (t, fel, corp) => cere(`/__kit/dosar/${fel}?comanda=${c.id}`, { token: t, corp }), baza = path.join(loc, fs.readdirSync(loc).find(x => x.startsWith('CMD-2026-0002')));
  assert.equal((await op(hala, 'copiaza', { surse: ['3 Print/Afis A1.pdf'], catre: '2 Grafica' })).cod, 403); assert.equal((await op(vanzari, 'copiaza', { surse: ['3 Print/../../x'], catre: '' })).cod, 400);
  for (const nume of ['Afis A1.pdf', 'Afis A1 (2).pdf']) assert.deepEqual((await op(vanzari, 'copiaza', { surse: ['3 Print/Afis A1.pdf'], catre: '2 Grafica' })).j.nume, [nume]); assert.equal(fs.readFileSync(path.join(baza, '2 Grafica', 'Afis A1.pdf'), 'utf8'), 'conținut');
  assert.deepEqual((await op(vanzari, 'copiaza', { surse: ['2 Grafica'], catre: '3 Print' })).j.nume, ['2 Grafica']); assert.equal(fs.readdirSync(path.join(baza, '3 Print', '2 Grafica')).length, 2); assert.equal((await op(vanzari, 'copiaza', { surse: ['3 Print'], catre: '3 Print/2 Grafica' })).cod, 400);
  assert.equal((await op(vanzari, 'sterge', { surse: ['3 Print'] })).cod, 409); assert.equal((await op(vanzari, 'sterge', { surse: [''] })).cod, 400); assert.equal((await op(vanzari, 'sterge', { surse: ['3 Print/2 Grafica', '2 Grafica/Afis A1 (2).pdf'] })).cod, 200);
  assert.deepEqual(fs.readdirSync(path.join(baza, '2 Grafica')), ['Afis A1.pdf']); assert.deepEqual(fs.readdirSync(path.join(baza, '3 Print')).sort(), ['Afis A1 (2).pdf', 'Afis A1.pdf']);
  await s.copie('manual'); await s.duplicare; assert.equal(fs.readdirSync(path.join(loc, 'Copii Craftelis')).length, 1); assert.equal(s.stocare.stari[l.j.locuri[0].id].copie.eroare, '');
});
test('dosarele comenzilor se copiază și în al doilea loc, într-un singur sens', { skip: faraRclone }, async () => {
  const l1 = path.join(radacina, 'lucru [1]'), l2 = path.join(radacina, 'oglinda'), post = (c, corp) => cere(`/__kit/stocare/${c}`, { token: admin, corp });
  const p1 = await post('loc', { tip: 'dosar', cale: l1, comenzi: true }); assert.equal(p1.cod, 200, p1.t); assert.equal((await post('loc', { tip: 'dosar', cale: path.join(l1, 'x'), oglinda: true })).cod, 400);
  const c = await comanda('0020', { titlu: 'Panou [2] {x}' }); await s.stocare.completeaza(); const cale = (await s.stocare.dosarComanda(c.id)).cale, a = (...x) => path.join(l1, cale, ...x), b = (...x) => path.join(l2, cale, ...x);
  fs.writeFileSync(path.join(l1, 'personal.txt'), 'x'); fs.mkdirSync(path.join(l1, 'Alt dosar')); fs.writeFileSync(a('2 Grafica', 'a.cdr'), 'v1'); fs.writeFileSync(a('3 Print', 'mare.tif'), 'x');
  const r = await post('loc', { tip: 'dosar', cale: l2, oglinda: true, faraDosare: ['3 Print'] }); assert.equal(r.cod, 200, r.t); const o = r.j.locuri.find(x => x.oglinda); assert.equal(r.j.locuri.find(x => x.comenzi).cale, l1);
  const copiaza = async () => { while (s.stocare.oglindire) await dorme(50); await s.stocare.oglindeste(); assert.equal(s.stocare.stari[o.id].oglinda.eroare, ''); };
  await copiaza(); assert.equal(fs.readFileSync(b('2 Grafica', 'a.cdr'), 'utf8'), 'v1'); assert.equal(fs.existsSync(b('1 De la client')), true, 'și dosarele goale'); assert.equal(fs.existsSync(b('3 Print', 'mare.tif')), false); assert.equal(fs.existsSync(path.join(l2, 'personal.txt')) || fs.existsSync(path.join(l2, 'Alt dosar')), false, 'numai dosarele comenzilor');
  fs.writeFileSync(a('2 Grafica', 'a.cdr'), 'versiunea 2'); fs.writeFileSync(a('2 Grafica', 'b.cdr'), 'b'); fs.utimesSync(a('2 Grafica', 'a.cdr'), new Date(Date.now() + 5000), new Date(Date.now() + 5000)); await copiaza(); assert.equal(fs.readFileSync(b('2 Grafica', 'a.cdr'), 'utf8'), 'versiunea 2');
  fs.rmSync(a('2 Grafica', 'b.cdr')); fs.writeFileSync(b('2 Grafica', 'a.cdr'), 'schimbat in copie'); fs.utimesSync(b('2 Grafica', 'a.cdr'), new Date(Date.now() + 60e3), new Date(Date.now() + 60e3)); await copiaza();
  assert.equal(fs.existsSync(b('2 Grafica', 'b.cdr')), true, 'nu șterge'); assert.equal(fs.readFileSync(b('2 Grafica', 'a.cdr'), 'utf8'), 'schimbat in copie'); assert.equal(fs.readFileSync(a('2 Grafica', 'a.cdr'), 'utf8'), 'versiunea 2');
  assert.equal((await post('oglinda', {})).cod, 200); assert.equal((await cere('/__kit/stocare/oglinda', { token: hala, corp: {} })).cod, 403); await post('sterge', { id: o.id });
});
test('NAS: alegerea dosarului, parolă greșită, oprire și reluare', { skip: faraRclone || (!smbd && 'fără smbd') }, async () => {
  const p = await portLiber(), d = path.join(radacina, 'nas'); fs.mkdirSync(path.join(d, 'date/Productie'), { recursive: true }); for (const x of ['priv', 'run', 'state', 'cache', 'log']) fs.mkdirSync(path.join(d, x));
  fs.chmodSync(radacina, 0o755); const conf = path.join(d, 'smb.conf'); fs.writeFileSync(conf, `[global]\nsecurity=user\nserver role=standalone server\nsmb ports=${p}\ninterfaces=lo\nbind interfaces only=yes\nprivate dir=${d}/priv\nlock directory=${d}/run\nstate directory=${d}/state\ncache directory=${d}/cache\npid directory=${d}/run\nncalrpc dir=${d}/run/nc\nlog file=${d}/log/l\ndisable netbios=yes\nload printers=no\nserver min protocol=SMB2\n[Comenzi]\npath=${d}/date\nread only=no\n`);
  const u = cp.spawnSync('smbpasswd', ['-c', conf, '-s', '-a', 'root'], { input: 'Parola-nas-1\nParola-nas-1\n', encoding: 'utf8' }); assert.equal(u.status, 0, u.stderr); const porneste = async () => { const x = cp.spawn('smbd', ['-F', '--no-process-group', '-s', conf], { stdio: 'ignore' }); porniti.push(x); for (let i = 0; i < 50; i++) { if (await new Promise(r => { const c = net.connect(p, '127.0.0.1', () => { c.destroy(); r(true); }); c.on('error', () => r(false)); })) return x; await dorme(100); } throw Error('smbd'); }; const proces = await porneste();
  const x = { tip: 'nas', gazda: '\\\\127.0.0.1', port: p, utilizator: 'root', parola: 'Parola-nas-1' }, post = (c, corp) => cere(`/__kit/stocare/${c}`, { token: admin, corp });
  assert.deepEqual((await post('rasfoieste', x)).j.dosare, ['Comenzi']); assert.deepEqual((await post('rasfoieste', { ...x, cale: 'Comenzi' })).j.dosare, ['Productie']);
  const gresit = await post('loc', { ...x, parola: 'gresita', cale: 'Comenzi' }); assert.equal(gresit.cod, 502); assert.match(gresit.j.error, /refuzat/);
  const l = await post('loc', { ...x, cale: 'Comenzi/Productie/2026', comenzi: true }); assert.equal(l.cod, 200, l.t); const n = l.j.locuri.find(y => y.comenzi); assert.equal(n.adresa, '\\\\127.0.0.1\\Comenzi\\Productie\\2026'); assert.equal(l.j.locuri.filter(y => y.comenzi).length, 1);
  assert.doesNotMatch(l.t + fs.readFileSync(s.stocare.fisier, 'utf8') + fs.readFileSync(path.join(date, 'jurnale/craftelis.log'), 'utf8'), /Parola-nas-1/);
  const a = await comanda('0010'); await s.stocare.completeaza(); assert.equal(fs.existsSync(path.join(d, 'date/Productie/2026', (await s.stocare.dosarComanda(a.id)).cale, '3 Print')), true);
  proces.kill('SIGKILL'); cp.spawnSync('pkill', ['-KILL', '-f', conf]); await comanda('0011'); const cazut = await s.stocare.completeaza(); assert.equal(cazut.create, 0); assert.match(s.stocare.stari[n.id].eroare, /nu răspunde/);
  await porneste(); assert.equal((await s.stocare.completeaza()).create, 1); assert.equal(s.stocare.stari[n.id].eroare, '');
  assert.equal((await post('loc', { id: n.id, tip: 'nas', gazda: '127.0.0.1', port: p, utilizator: 'root', cale: 'Comenzi/Productie/2026', nume: 'NAS birou' })).cod, 200, 'parola salvată rămâne valabilă');
});
test('Nextcloud și S3 prin serviciile lor locale', { skip: faraRclone }, async () => {
  const d = path.join(radacina, 'cloud'); fs.mkdirSync(path.join(d, 'spatiu'), { recursive: true }); const [w, z] = [await portLiber(), await portLiber()];
  porniti.push(cp.spawn(rclone, ['serve', 'webdav', d, '--addr', `127.0.0.1:${w}`, '--user', 'u', '--pass', 'p'], { stdio: 'ignore' }), cp.spawn(rclone, ['serve', 's3', d, '--addr', `127.0.0.1:${z}`, '--auth-key', 'cheie,secret'], { stdio: 'ignore' })); await dorme(1200);
  for (const x of [{ tip: 'webdav', url: `http://127.0.0.1:${w}`, utilizator: 'u', parola: 'p', cale: 'Craftelis' }, { tip: 's3', url: `http://127.0.0.1:${z}`, utilizator: 'cheie', parola: 'secret', cale: 'spatiu/vertex' }]) { const r = await cere('/__kit/stocare/loc', { token: admin, corp: { ...x, copii: true } }); assert.equal(r.cod, 200, x.tip + r.t); }
  const { nume } = await s.copie('manual'); await s.duplicare; assert.equal(fs.existsSync(path.join(d, 'Craftelis/Copii Craftelis', nume)), true); assert.equal(fs.existsSync(path.join(d, 'spatiu/vertex/Copii Craftelis', nume)), true);
});
test('datele se mută pe alt dosar și rămân găsite după repornire', async () => {
  const nou = path.join(altDisc, 'disc nou/Craftelis'), post = (dosarNou, parola = PAROLA) => cere('/__kit/muta-datele', { token: admin, corp: { dosar: dosarNou }, antete: { 'x-kit-parola': Buffer.from(parola).toString('base64') } });
  assert.equal((await post(nou, 'gresita')).cod, 403); assert.equal((await post(path.join(date, 'x'))).cod, 400); assert.equal((await post('\\\\nas\\x')).cod, 400); assert.equal((await post('relativ')).cod, 400);
  const inainte = (await s.cere('GET', '/api/collections/comenzi/records')).totalItems, r = await post(nou); assert.equal(r.cod, 200, r.t); assert.equal(s.date, nou);
  assert.equal((await s.cere('GET', '/api/collections/comenzi/records')).totalItems, inainte); assert.equal(dosarDate(radacina), nou); assert.equal(fs.existsSync(path.join(date, 'pb_data')), false); assert.equal((await s.copie()).nume in Object.fromEntries(fs.readdirSync(path.join(nou, 'copii')).map(n => [n, 1])), true);
  fs.renameSync(nou, `${nou}-lipsa`); assert.throws(() => dosarDate(radacina), /nu este disponibil/); fs.renameSync(`${nou}-lipsa`, nou);
});
test('domeniul primește certificat public și trece singur pe conexiunea sigură', { skip: !pebble && 'fără VERTEX_PEBBLE' }, async () => {
  const d = path.join(radacina, 'pebble'), [a, m] = [await portLiber(), await portLiber()]; fs.mkdirSync(d); cp.execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${d}/k.pem`, '-out', `${d}/c.pem`, '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
  fs.writeFileSync(`${d}/p.json`, JSON.stringify({ pebble: { listenAddress: `127.0.0.1:${a}`, managementListenAddress: `127.0.0.1:${m}`, certificate: `${d}/c.pem`, privateKey: `${d}/k.pem`, httpPort: port, tlsPort: 5001, ocspResponderURL: '', externalAccountBindingRequired: false } }));
  // Pebble cere domeniul de la un DNS; unul minim răspunde mereu 127.0.0.1.
  const dns = net.createServer(c => c.on('data', m => { const q = m.subarray(2); let i = 12; while (q[i]) i += q[i] + 1; const tip = q.readUInt16BE(i + 1), r = Buffer.concat([Buffer.from([q[0], q[1], 0x81, 0x80, 0, 1, 0, tip === 1 ? 1 : 0, 0, 0, 0, 0]), q.subarray(12, i + 5), ...(tip === 1 ? [Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 127, 0, 0, 1])] : [])]); c.write(Buffer.concat([Buffer.from([0, r.length]), r])); }).on('error', () => {})); await new Promise(r => dns.listen(0, '127.0.0.1', r));
  porniti.push(cp.spawn(pebble, ['-config', `${d}/p.json`, '-dnsserver', `127.0.0.1:${dns.address().port}`], { stdio: 'ignore', env: { ...process.env, PEBBLE_VA_NOSLEEP: '1' } })); await dorme(700);
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; s.config.directorAcme = `https://127.0.0.1:${a}/dir`;
  try {
    const r = await cere('/__kit/acces', { token: admin, corp: { fel: 'domeniu', gazduire: 'local', domeniu: 'productie.exemplu.ro', email: 'contact@exemplu.ro' } }); assert.equal(r.cod, 200, r.t + fs.readFileSync(path.join(s.date, 'jurnale/craftelis.log'), 'utf8').slice(-900)); assert.equal(r.j.adresa, 'https://productie.exemplu.ro'); assert.equal(r.j.conectat, true); assert.ok(Date.parse(r.j.certificatPana) > Date.now());
    const h = await cere('/login?x=1', { host: 'productie.exemplu.ro' }); assert.equal(h.cod, 301); assert.equal(h.antete.location, 'https://productie.exemplu.ro/login?x=1');
    const p = s.config.portSigur; assert.match((await cere('/x', { p, tls: 'productie.exemplu.ro', host: 'productie.exemplu.ro' })).cert.issuer.CN, /Pebble/); assert.match((await cere('/x', { p, tls: 'localhost' })).cert.issuer.CN, /^Craftelis/);
    s.acces.ultimaIncercare = 0; const inainte = s.acces.certificat.serialNumber; await s.acces.certifica(); assert.notEqual(s.acces.certificat.serialNumber, inainte);
    s.config.directorAcme = 'https://127.0.0.1:1/dir'; const rau = await cere('/__kit/acces', { token: admin, corp: { fel: 'domeniu', domeniu: 'alt.exemplu.ro' } }); assert.equal(rau.cod, 502); assert.equal(s.acces.public, 'https://productie.exemplu.ro', 'o încercare nereușită nu strică accesul existent');
  } finally { delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; dns.close(); }
});
