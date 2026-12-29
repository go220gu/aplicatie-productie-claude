// Notificările din 1.10 pe baza reală a kitului: regulile gata făcute, anunțurile comerciale, rezumatele, liniștea și e-mailul.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { bazaKit } from './fixtures/kit.mjs';
let k, ruta, N, C, D, p = {}, trimise = [], acum = new Date('2027-01-13T09:00:00Z');
const cere = async (cine, cale, corp = {}) => { const r = await ruta(new Request(`http://localhost/api/comercial/${cale}`, { method: 'POST', headers: { authorization: `Bearer ${cine.token}`, 'content-type': 'application/json' }, body: JSON.stringify(corp) }), cale.split('/')), d = await r.json(); assert.equal(r.status, 200, `${cale}: ${d.error}`); return d; };
const toate = (c, filter, x = {}) => k.db.collection(c).getFullList({ filter, requestKey: null, ...x }), ale = (q, f = '') => toate('notificari', `user_id="${q.id}"${f}`, { sort: 'created' });
const cerere = (x = {}) => ({ titlu: 'Litere', client: 'Client Fictiv', tipologii: ['Litere'], detalii: 'Text', deadline_tip: 'fix', deadline: '2027-03-01', sursa: 'telefon', sursa_pret: 'cotatie', departamente: ['proiectare', 'dtp'], ...x });
const serviciu = () => new N.NotificationCenterService(k.db, async (s, m) => { trimise.push(m); }, 'x'.repeat(40), () => acum), salveaza = async f => { const s = serviciu(), a = await s.settings(), v = structuredClone(a.settings); f(v); return s.save({ id: p.boss.id, client: p.boss.pb }, { revision: a.revision, settings: v }); };
before(async () => {
  k = await bazaKit(); ({ creeazaRute: ruta } = await import('../lib/server/comercial/http.ts')); ruta = ruta(); N = await import('../lib/server/notificationCenterService.ts'); C = await import('../lib/notificationCenter.ts'); D = await import('../lib/notificationDefaults.ts');
  for (const [n, r] of Object.entries({ ana: ['vanzari'], paul: ['proiectare'], petra: ['proiectare'], dora: ['dtp'], sef: ['productie'], multi: ['dtp', 'proiectare'], maga: ['aprovizionare'], boss: ['admin'] })) p[n] = await k.persoana(n, r);
});
after(() => k?.inchide());

test('regulile gata făcute sunt valide, unice și acoperă toate evenimentele', () => {
  for (const set of ['recomandat', 'esential', 'toate']) { const s = D.setariImplicite(set); assert.equal(new Set(s.rules.map(r => r.id)).size, s.rules.length); C.validateCenterSettings(s); assert.equal(D.setulAles(s), set); }
  const folosite = new Set(D.reguliImplicite().map(r => r.event)); assert.deepEqual(Object.keys(C.CENTER_EVENTS).filter(e => !folosite.has(e)), []);
});
test('configurația dinainte de 1.10 pornește centrul fără dubluri, iar regulile șterse nu revin', () => {
  const propria = { ...C.newCenterRule(), enabled: true, event: 'comanda_noua' }, vechi = D.completeaza({ enabled: true, activatedAt: 'x', rules: [propria] });
  assert.ok(vechi.enabled); assert.ok(vechi.rules.filter(r => r.event === 'comanda_noua' && r.id !== propria.id).every(r => !r.enabled)); assert.ok(vechi.rules.find(r => r.event === 'cerere_noua').enabled);
  assert.equal(D.completeaza({ enabled: false, activatedAt: '', rules: [propria] }).rules[0].enabled, false);
  const sters = { ...vechi, rules: vechi.rules.filter(r => r.event !== 'bt_trimis') }; assert.equal(D.completeaza(sters), sters);
  const nou = D.completeaza({ ...vechi, rules: vechi.rules.filter(r => r.event !== 'bt_trimis'), known: vechi.known.filter(id => id !== D.idImplicit('bttrimis')) }); assert.equal(nou.rules.filter(r => r.event === 'bt_trimis').length, 1);
});
test('fără nicio configurare, o cerere nouă anunță departamentele, câte un mesaj de om', async () => {
  const { id } = await cere(p.ana, 'cereri', cerere()); p.cerere = id;
  for (const q of ['paul', 'petra', 'dora', 'multi']) { const l = await ale(p[q]); assert.equal(l.length, 1, q); assert.match(l[0].text, /^Cerere nouă C-\d{4}-\d+\nClient Fictiv · Litere$/); assert.equal(l[0].link, `/cereri/${id}`); }
  assert.equal((await ale(p.ana)).length, 0); assert.equal((await ale(p.sef)).length, 0);
  assert.match((await serviciu().inbox({ id: p.paul.id, client: p.paul.pb }))[0].orderLabel, /^C-\d{4}-\d+ · Client Fictiv · Litere$/);
  await cere(p.paul, `cereri/${id}/departament/preia`, { departament: 'proiectare' }); await cere(p.paul, `cereri/${id}/departament/intreaba`, { departament: 'proiectare', text: 'Ce culoare?' });
  const l = await ale(p.ana); assert.equal(l.length, 2); assert.match(l.at(-1).text, /^Întrebare la cererea .*\nProiectare întreabă: Ce culoare\?$/);
});
test('regula oprită nu mai trimite, iar regula proprie are întâietate și adaugă destinatari', async () => {
  await salveaza(s => { s.rules.find(r => r.event === 'cerere_raspuns').enabled = false; s.rules.unshift({ ...C.newCenterRule(), id: 'regulameacerere', name: 'A mea', enabled: true, event: 'cerere_mesaj', title: 'Discuție {numar}', text: '{mesaj}', push: false, recipients: ['firesc'], roles: ['productie'], includeActor: false }); });
  const inainte = (await ale(p.paul)).length; await cere(p.ana, `cereri/${p.cerere}/departament/raspunde`, { departament: 'proiectare', text: 'Roșu' }); assert.equal((await ale(p.paul)).length, inainte);
  await cere(p.ana, `cereri/${p.cerere}/mesaj`, { text: 'Vine și schița' }); const paul = await ale(p.paul); assert.equal(paul.length, inainte + 1); assert.match(paul.at(-1).text, /^Discuție C-.*\nana: Vine și schița$/); assert.match((await ale(p.sef)).at(-1).text, /^Discuție/);
});
test('cererea nepreluată se anunță abia după o oră și numai dacă tot nepreluată a rămas', async () => {
  await salveaza(s => { s.rules.find(r => r.id === D.idImplicit('cererenepreluata')).enabled = true; });
  const a = await cere(p.ana, 'cereri', cerere({ titlu: 'Preluata' })), b = await cere(p.ana, 'cereri', cerere({ titlu: 'Uitata' })); await cere(p.dora, `cereri/${a.id}/departament/preia`, { departament: 'dtp' });
  const vechi = acum, n = (await ale(p.dora)).length; acum = new Date(Date.now() + 50 * 60000); await serviciu().delayed(); await serviciu().drain(); assert.equal((await ale(p.dora)).length, n);
  acum = new Date(Date.now() + 61 * 60000); await serviciu().delayed(); await serviciu().drain(); const l = (await ale(p.dora)).slice(n); assert.equal(l.length, 1); assert.match(l[0].text, /nu a fost preluată\nClient Fictiv · Uitata/); assert.equal(l[0].link, `/cereri/${b.id}`); acum = vechi;
});
test('rezumatul ajunge o dată pe zi, numai la cine are ceva de făcut', async () => {
  const paul = (await ale(p.paul)).length, dora = (await ale(p.dora)).length; acum = new Date('2027-01-13T07:05:00Z');
  await serviciu().summaries(); await serviciu().summaries(); await serviciu().drain();
  const l = (await ale(p.paul)).slice(paul); assert.equal(l.length, 1); assert.match(l[0].text, /^Cereri de preluat: 2\n/); assert.equal(l[0].link, '/cereri'); assert.equal((await ale(p.dora)).slice(dora).length, 1); assert.equal((await ale(p.maga)).length, 0);
  acum = new Date('2027-01-14T15:00:00Z'); assert.deepEqual(await serviciu().summaries(), { rezumate: 0 }, 'un server pornit seara nu trimite rezumatele dimineții');
});
test('în orele de liniște telefonul așteaptă dimineața, dar mesajul este deja în aplicație', async () => {
  const x = crypto.createECDH('prime256v1'); x.generateKeys(); acum = new Date('2027-01-14T20:30:00Z');
  await serviciu().register({ id: p.maga.id, client: p.maga.pb }, { subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: x.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } } });
  const r = C.validateCenterSettings(D.setariImplicite()).rules.find(y => y.event === 'cerere_stare'); await serviciu().enqueue(p.maga.id, r, { mesaj: 'noaptea', numar: '1' }, 'eveniment1', '/'); await serviciu().enqueue(p.maga.id, { ...r, urgent: true }, { mesaj: 'urgent', numar: '2' }, 'eveniment2', '/');
  await serviciu().drain(); assert.deepEqual(trimise.map(m => m.body), ['urgent']); assert.equal((await ale(p.maga)).length, 2);
  acum = new Date('2027-01-15T05:01:00Z'); await serviciu().drain(); assert.deepEqual(trimise.map(m => m.body), ['urgent', 'noaptea']);
});
test('e-mailul cere cont de trimitere și adresă verificată; ruta este închisă utilizatorilor', async () => {
  await assert.rejects(p.boss.pb.send('/api/craftelis/notificari/email', { method: 'POST', body: { user: p.ana.id } }), e => e.status === 403);
  assert.match((await k.db.send('/api/craftelis/notificari/email', { method: 'POST', body: { user: p.ana.id, titlu: 'T', text: 'x' } })).motiv, /oprită/);
});
test('comanda fermă, termenul și BT-ul ajung la cine trebuie', async () => {
  const agent = await k.db.collection('agenti_vanzari').create({ nume: 'Ana', activ: true, user_account: p.ana.id }).catch(async () => (await toate('agenti_vanzari', `user_account="${p.ana.id}"`))[0]);
  const c = await k.db.collection('comenzi').create({ titlu: 'Panou', client: 'Client Fictiv', status: 'noua', este_ferma: true, agent_vanzari_ref: agent.id, tip_deadline: 'tbd' }), sef = (await ale(p.sef)).length, ana = (await ale(p.ana)).length;
  await cere(p.ana, `comenzi/${c.id}/termen`, { data: '2027-02-10', motiv: 'Târg' }); const l = (await ale(p.sef)).slice(sef); assert.equal(l.length, 1); assert.match(l[0].text, /10\.02\.2027 · Panou: Târg/);
  await cere(p.sef, `comenzi/${c.id}/termen-decizie`, { data: '2027-02-12' }); assert.match((await ale(p.ana)).slice(ana)[0].text, /Stabilit 12\.02\.2027/);
});
test('kitul își face singur cheile pentru telefon și le păstrează', async () => {
  const { incarcaConfig } = await import('../../kit/lansator/config.mjs'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'chei-')), a = incarcaConfig(d, { portImplicit: 8080 }).cheiTelefon, b = incarcaConfig(d, { portImplicit: 8080 }).cheiTelefon; fs.rmSync(d, { recursive: true });
  assert.deepEqual(a, b); Object.assign(process.env, { VAPID_PUBLIC_KEY: a.publica, VAPID_PRIVATE_KEY: a.privata, VAPID_SUBJECT: 'https://craftelis.app' }); assert.ok((await import('../lib/server/notificationCenterHttp.ts')).vapidConfigured());
});
