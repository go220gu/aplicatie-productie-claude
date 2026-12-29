// Configurarea inițială, datele demonstrative și „Ziua mea”, pe baza reală a kitului.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { bazaKit } from './fixtures/kit.mjs';
let k, ruta;
const cere = (date, antete = { 'x-kit-local': '1' }) => { const f = new FormData(); f.set('date', JSON.stringify(date)); return ruta.POST(new Request('http://localhost/api/instalare', { method: 'POST', body: f, headers: antete })).then(async r => ({ s: r.status, d: await r.json() })); };
const bun = { firma: { nume: 'Firma Fictivă', cui: 'RO0' }, module: ['comenzi', 'calendar', 'operator'], departamente: ['Print', 'print', 'CNC'], tva: 21, admin: { nume: 'Mara Ion', utilizator: 'mara.ion', parola: 'Parola-test-1' } };
before(async () => { k = await bazaKit(); process.env.VERTEX_COD_INSTALARE = '12345678'; ruta = await import('../app/api/instalare/route.ts'); });
after(() => k?.inchide());

test('configurarea cere calculatorul-server sau codul și date complete', async () => {
  assert.equal((await cere(bun, {})).s, 403); assert.equal((await cere(bun, { 'x-cod-instalare': '87654321' })).s, 403);
  assert.equal((await cere({ ...bun, firma: {} })).s, 400); assert.equal((await cere({ ...bun, admin: { ...bun.admin, parola: 'scurt' } })).s, 400); assert.equal((await cere({ ...bun, admin: { ...bun.admin, utilizator: 'Mara Ion' } })).s, 400);
  assert.equal((await cere({ ...bun, serii: { comenzi: { model: '{NR}' }, cereri: { model: '{NR}' } } })).s, 400);
  assert.equal((await k.db.collection('users').getFullList()).length, 0);
});
test('S11 firma cu calendar și operator se configurează o singură dată, fără SMTP, cu date demonstrative complete', async () => {
  const [a, b] = await Promise.all([cere({ ...bun, demo: true, limba: 'en', serii: { comenzi: { model: 'FFP{NR}', cifre: 5, start: 50 } }, tipologii: ['Totem', 'Totem', 'Machete'], ramase: ['gazduire', 'altceva'] }, { 'x-cod-instalare': '12345678' }), cere({ ...bun, admin: { ...bun.admin, utilizator: 'alt.admin' } })]);
  assert.equal(a.s, 200, JSON.stringify(a.d)); assert.equal(b.s, 409); assert.equal(a.d.demo.eroare, undefined, JSON.stringify(a.d.demo)); assert.equal(a.d.demo.conturi.length, 8);
  const s = (await k.db.collection('app_settings').getFullList())[0]; assert.equal(s.configurat, true); assert.equal(s.limba, 'en'); assert.deepEqual(s.tipologii, ['Totem sign', 'Machete']);
  // Firma care lucrează în engleză pornește cu statusuri și date de probă în engleză.
  const stari = await k.db.collection('workflow_statuses').getFullList(); assert.equal(stari.find(x => x.slug === 'livrat').nume, 'Delivered'); assert.deepEqual((await Promise.all(['cereri', 'clienti', 'materiale', 'produse_standard', 'comenzi_articole'].map(c => k.db.collection(c).getFullList()))).flat().filter(x => /[ăâîșț]/i.test(JSON.stringify(x))).map(x => x.titlu || x.nume || x.name), []); assert.deepEqual(s.ramase, ['gazduire']); assert.deepEqual([...s.module].sort(), ['calendar', 'comenzi', 'operator']);
  assert.equal((await k.db.collection('global_tags').getFullList({ filter: 'tip="utilaj"' })).length, 2);
  assert.equal((await cere(bun)).s, 409); assert.deepEqual((await k.db.collection('comenzi').getFullList({ filter: 'numar!=""', fields: 'numar', sort: 'numar' })).map(c => c.numar), ['FFP00050', 'FFP00051', 'FFP00052', 'FFP00053']);
  const comenzi = await k.db.collection('comenzi').getFullList(); assert.equal(comenzi.filter(c => c.status !== 'cerere').length, 4); assert.equal(comenzi.filter(c => c.status === 'cerere').length, 4); assert.ok(comenzi.every(c => c.status === 'cerere' ? !c.numar && c.cerere_ref : c.numar)); assert.equal((await k.db.collection('cereri').getFullList({ filter: 'stare="feedback"' })).length, 1);
});
test('„Ziua mea” arată fiecărui rol numai ce are de făcut', async () => {
  const { sectiuniZi } = await import('../lib/ziuaMea.ts'), { preferinteAcasa, inOrdine } = await import('../lib/acasa.ts'), azi = new Date().toLocaleDateString('sv-SE'), toate = c => k.db.collection(c).getFullList({ requestKey: null });
  const [cereri, randuri, comenzi, articole, livrari, users, agenti] = await Promise.all(['cereri', 'cereri_departamente', 'comenzi', 'comenzi_articole', 'livrari', 'users', 'agenti_vanzari'].map(toate));
  const zi = (login, module = () => true) => { const u = users.find(x => x.login_name === login); return Object.fromEntries(sectiuniZi({ azi, eu: u.id, roluri: u.roluri, module, departamente: login === 'dan.matei' ? ['Print', 'CNC'] : [], agentiMei: agenti.filter(a => a.user_account === u.id).map(a => a.id), cereri, randuri, comenzi, articole, livrari, sarcini: [] }).map(s => [s.id, s.randuri])); };
  const ana = zi('ana.popa'), radu = zi('radu.stan'), dan = zi('dan.matei'), ioana = zi('ioana.dinu'), victor = zi('victor.lupu');
  assert.equal(ana.raspunsuri.length, 1); assert.equal(ana.raspunsuri[0].nota, 'Necesar feedback'); assert.equal(ana.reamintiri.length, 1); assert.equal(ana.preluat, undefined);
  assert.equal(radu.preluat.length, 1); assert.equal(radu.preturi.length, 1); assert.ok(ioana.bt.some(b => b.ton === 'red'));
  assert.deepEqual(Object.keys(dan).sort(), ['lucru', 'sarcini']); assert.ok(dan.lucru.length >= 1); assert.ok(dan.lucru.some(l => l.nota === 'Restantă'), JSON.stringify(dan.lucru));
  assert.equal(victor.termene.length, 1); assert.equal(victor.intarziate.length, 1);
  const fara = zi('ana.popa', z => !['cereri', 'livrari'].includes(z)); for (const s of ['raspunsuri', 'reamintiri', 'livrari']) assert.equal(fara[s], undefined);
  assert.deepEqual(preferinteAcasa({ zi: { ordine: ['sarcini', 'x', 'sarcini'], ascunse: 'z' }, target: { suma: -5 } }), { ordine: ['sarcini'], ascunse: [], adaugate: [], target: { suma: 0, moneda: 'RON', masura: 'livrate' }, widgeturi: {} });
  assert.deepEqual(inOrdine(['bt', 'sarcini'], ['sarcini']), ['sarcini', 'bt']);
});
