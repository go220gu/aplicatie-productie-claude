import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { bazaKit } from './fixtures/kit.mjs';
const { ASEZARE, dimensiuni, greutateText, spatiuPolita } = await import('../lib/produseClient.ts');
const { Cereri } = await import('../lib/server/comercial/cereri.ts');

const STICLA = { latime: 104, inaltime: 338, adancime: 104, greutate: 2060 };
test('spațiul pe poliță urmează cotele, bucățile și jocul', () => {
  const s = spatiuPolita(STICLA, ASEZARE); assert.deepEqual(s, { bucati: 4, intrePolite: 358, latime: 441, adancime: 104, greutate: 8240 });
  assert.deepEqual(spatiuPolita(STICLA, { peLatime: 2, peAdancime: 3, suprapuse: 2, jocSus: 0, jocLateral: 0 }), { bucati: 12, intrePolite: 676, latime: 208, adancime: 312, greutate: 24720 });
  assert.equal(spatiuPolita({ ...STICLA, inaltime: 0 }, ASEZARE).intrePolite, null, 'fără înălțime nu se inventează o distanță');
  for (const x of [{ peLatime: 0 }, { peLatime: 1.5 }, { jocSus: -1 }, { jocLateral: NaN }]) assert.equal(spatiuPolita(STICLA, { ...ASEZARE, ...x }), null);
});
test('cotele se scriu lățime × înălțime × adâncime, iar ce lipsește se vede', () => {
  assert.equal(dimensiuni(STICLA), '104 × 338 × 104 mm'); assert.equal(dimensiuni({ latime: 10.5, inaltime: 0, adancime: 3 }), '10,5 × ? × 3 mm'); assert.equal(dimensiuni({ latime: 0, inaltime: 0, adancime: 0 }), ''); assert.equal(greutateText(2060), '2,06 kg'); assert.equal(greutateText(48), '48 g');
});
let kit, ana, radu, victor, dan, id;
before(async () => {
  kit = await bazaKit(); ana = await kit.persoana('ana', ['vanzari']); radu = await kit.persoana('radu', ['proiectare']); victor = await kit.persoana('victor', ['productie']); dan = await kit.persoana('dan', ['operator']);
  const s = (await kit.db.collection('app_settings').getList(1, 1)).items[0], date = { module: ['comenzi', 'cereri', 'produse'], curs_eur: 5 }; if (s) await kit.db.collection('app_settings').update(s.id, date); else await kit.db.collection('app_settings').create(date);
});
after(() => kit?.inchide());
const eu = async login => (await kit.db.collection('users').getFirstListItem(`login_name="${login}"`)).id;
const actor = async (login, roluri) => ({ id: await eu(login), nume: login, roluri, pb: kit.db });
const CERERE = { titlu: 'Display băuturi', client: 'Client Demo', client_nou: true, tipologii: ['Display'], detalii: 'Pentru sticla de 2 l', sursa: 'telefon', deadline_tip: 'flexibil', sursa_pret: 'vanzari' };

test('biblioteca are drepturile catalogului', async () => {
  const c = p => (p.db || p.pb || p).collection('produse_clienti'), poza = new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')], 'sticla.png', { type: 'image/png' });
  const f = new FormData(); for (const [k, v] of Object.entries({ nume: 'Sticlă 2 l', brand: 'Izvor Demo', ...STICLA, cote: JSON.stringify([{ nume: 'Capac', valoare: 30 }]), created_by: await eu('radu') })) f.set(k, String(v)); f.append('poze', poza);
  const r = await c(radu).create(f); id = r.id; assert.equal(r.poze.length, 1); assert.deepEqual(r.cote, [{ nume: 'Capac', valoare: 30 }]);
  assert.equal((await c(ana).getOne(id)).inaltime, 338); assert.equal((await c(victor).getOne(id)).brand, 'Izvor Demo');
  await assert.rejects(c(victor).update(id, { note: 'x' })); await assert.rejects(c(dan).getOne(id)); assert.equal((await c(dan).getList(1, 1)).totalItems, 0);
  await assert.rejects(c(ana).create({ nume: 'X', brand: 'Y', created_by: await eu('radu') }), 'autorul nu se poate falsifica'); await assert.rejects(c(ana).create({ nume: 'X', created_by: await eu('ana') }), 'brandul este obligatoriu'); await assert.rejects(c(ana).delete(id));
});
test('cererea ține produsele de referință, iar ele rămân pe aceeași fișă și în comandă', async () => {
  const s = new Cereri(kit.db, await actor('ana', ['vanzari'])), r = await s.creeaza({ ...CERERE, referinte: [id, id] }), fisa = await kit.db.collection('comenzi').getFirstListItem(`cerere_ref="${r.id}"`, { expand: 'produse_client' });
  assert.deepEqual(fisa.produse_client, [id]); assert.equal(fisa.expand.produse_client[0].nume, 'Sticlă 2 l');
  const k = await s.comanda(r.id, { fara_oferta: true }); assert.equal(k.id, fisa.id); assert.deepEqual((await kit.db.collection('comenzi').getOne(k.id)).produse_client, [id]);
  assert.equal((await kit.db.collection('comenzi').getList(1, 5, { filter: `produse_client.id ?= "${id}"` })).totalItems, 1, '„Folosit la” găsește lucrarea');
  await assert.rejects(s.creeaza({ ...CERERE, referinte: ['aaaaaaaaaaaaaaa'] }), /nu mai există/);
  const simpla = await s.creeaza(CERERE); assert.deepEqual((await kit.db.collection('comenzi').getFirstListItem(`cerere_ref="${simpla.id}"`)).produse_client, []);
});
