import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { bazaKit } from './fixtures/kit.mjs';
const { consumPentru, consumDinTabel, estimareDinProdus, produsDinEstimare } = await import('../lib/produseCatalog.ts');
const { calculateProduct, newProduct, productErrors } = await import('../lib/standardProducts.ts');
const { articoleEstimate } = await import('../lib/comercial.ts');
const { Cereri } = await import('../lib/server/comercial/cereri.ts');
const { Produse } = await import('../lib/server/comercial/produse.ts');

const rand = (id, kind, name, quantity, price, currency, x = {}) => ({ id, kind, name, format: '', unit: 'buc', quantity, price, currency, fixed: false, ...x });
const DISPLAY = { ...newProduct(), name: 'Display 4 polițe', category: 'Displayuri', description: 'PVC 5 mm, 4 polițe', unit: 'buc', baseQuantity: 10, exchangeRate: 5, markup: 40, currency: 'RON', consumption: [
  rand('m1', 'materiale', 'PVC 5 mm', 3, 200, 'RON', { format: '3050 × 1500', links: ['https://exemplu.invalid/pvc'] }), rand('m2', 'materiale', 'Adeziv', 1, 10, 'EUR'),
  rand('p1', 'procese', 'Pregătire CNC', 1, 100, 'RON', { fixed: true }), rand('p2', 'procese', 'Tăiere', 2, 50, 'RON'), rand('a1', 'ambalare', 'Cutie', 10, 4, 'RON')] };

test('cantitățile urmează lotul, iar ce este „o dată pe lot” rămâne la fel', () => {
  const s = consumPentru(DISPLAY, 25);
  assert.deepEqual(s.materiale.map(r => r.cantitate_necesara), [7.5, 2.5]); assert.deepEqual(s.procese.map(r => r.cantitate_necesara), [1, 5]); assert.equal(s.materiale[0].total_cost, 1500); assert.equal(s.ambalare[0].tip, 'ambalare'); assert.deepEqual(s.materiale[0].link_achizitie, ['https://exemplu.invalid/pvc']);
  assert.throws(() => consumPentru(DISPLAY, 0)); assert.throws(() => consumPentru(DISPLAY, NaN)); assert(consumPentru({ ...DISPLAY, baseQuantity: 1e6 }, 1).materiale[0].cantitate_necesara > 0, 'o cantitate mică nu devine zero');
});
test('din tabel în produs și înapoi nu se pierde nimic; valorile lipsă se cer la salvare', () => {
  assert.deepEqual(consumDinTabel(consumPentru(DISPLAY)), DISPLAY.consumption);
  const s = consumPentru(DISPLAY); s.materiale.push({ ...s.materiale[0], id: 'gol', nume: ' ' }); s.materiale[1].pret_unitar = null;
  const p = { ...DISPLAY, consumption: consumDinTabel(s) }; assert.equal(p.consumption.length, 5); assert.equal(productErrors(p).length, 1);
});
test('prețul din ofertă este cel din catalog și urmează personalizarea', () => {
  for (const [q, curs, moneda] of [[10, 5, 'RON'], [25, 5, 'RON'], [7, 4.9, 'EUR'], [1, 5.1, 'RON']]) {
    const x = estimareDinProdus(DISPLAY, q, curs), e = { articol_id: 'a', created: '1', ...x.estimare }, [a] = articoleEstimate([{ id: 'a', ...x.articol }], [e], moneda, curs, 21), c = calculateProduct(DISPLAY, q, moneda, curs);
    assert(Math.abs(a.cost - c.costPerUnit) <= .0051 && Math.abs(a.pret - c.unitPrice) <= .0051, `${q} ${moneda}: ${a.pret} / ${c.unitPrice}`); assert.equal(a.um, 'buc'); assert.equal(a.descriere, DISPLAY.description);
  }
  const x = estimareDinProdus(DISPLAY, 10, 5), scump = structuredClone(x.estimare); scump.json_materiale[0].total_cost *= 2;
  const pret = e => articoleEstimate([{ id: 'a', ...x.articol }], [{ articol_id: 'a', ...e }], 'RON', 5, 21)[0].pret; assert(pret(scump) > pret(x.estimare));
  assert.equal(pret({ ...scump, price_grid: [{ id: 'target', qty: 10, finalPrice: 1000 }], formula_config: { ...scump.formula_config, currency: 'RON' } }), 100, 'prețul pus de om are prioritate');
  const simplu = articoleEstimate([{ id: 'a', nume: 'X', tiraj: 1 }], [{ articol_id: 'a', descriere_tehnica: 'intern', json_materiale: x.estimare.json_materiale }], 'RON', 5, 21)[0]; assert.equal(simplu.pret, 0); assert.equal(simplu.descriere, '', 'descrierea tehnică internă nu ajunge singură în ofertă');
});
test('un articol calculat devine produs cu același cost', () => {
  const x = estimareDinProdus(DISPLAY, 20, 5).estimare, p = produsDinEstimare({ nume: 'Display', tiraj: 20, curs: 5, moneda: 'RON', adaos: 40, sectiuni: { materiale: x.json_materiale, procese: x.json_procese, ambalare: x.json_ambalare } });
  assert.deepEqual(productErrors(p), []); assert.equal(calculateProduct(p, 40).cost, calculateProduct(DISPLAY, 40).cost); assert.equal(p.baseQuantity, 20);
});

let kit, id, arhivat;
before(async () => {
  kit = await bazaKit(); await kit.persoana('ana', ['vanzari']); await kit.persoana('dan', ['operator']);
  const s = (await kit.db.collection('app_settings').getList(1, 1)).items[0], date = { module: ['comenzi', 'cereri', 'produse'], curs_eur: 5, cota_tva: 21, moneda_implicita: 'RON' }; if (s) await kit.db.collection('app_settings').update(s.id, date); else await kit.db.collection('app_settings').create(date);
  const u = (await kit.db.collection('users').getFirstListItem('login_name="ana"')).id, f = new FormData(); for (const [k, v] of Object.entries({ name: DISPLAY.name, code: 'D4', category: DISPLAY.category, data: JSON.stringify(DISPLAY), created_by: u })) f.set(k, v);
  f.append('images', new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')], 'poza.png', { type: 'image/png' })); id = (await kit.db.collection('produse_standard').create(f)).id;
  arhivat = (await kit.db.collection('produse_standard').create({ name: 'Vechi', data: DISPLAY, archived: true, created_by: u })).id;
});
after(() => kit?.inchide());
const actor = async (login, roluri) => ({ id: (await kit.db.collection('users').getFirstListItem(`login_name="${login}"`)).id, nume: login, roluri, pb: kit.db });
const CERERE = { titlu: 'Displayuri magazin', client: 'Client Demo', client_nou: true, tipologii: ['Display'], detalii: 'Ca în catalog', sursa: 'telefon', deadline_tip: 'flexibil', sursa_pret: 'vanzari' };
const fisa = async cerere => { const c = await kit.db.collection('comenzi').getFirstListItem(`cerere_ref="${cerere}"`), filter = `comanda_id="${c.id}"`; return { c, articole: await kit.db.collection('estimari_articole').getFullList({ filter }), estimari: await kit.db.collection('estimari').getFullList({ filter }) }; };

test('cererea lansată cu produse are estimarea făcută, iar oferta preia prețul, cantitatea și descrierea', async () => {
  const a = await actor('ana', ['vanzari']), s = new Cereri(kit.db, a), r = await s.creeaza({ ...CERERE, produse: [{ id, cantitate: 25 }, { id, cantitate: '10' }] }), f = await fisa(r.id);
  assert.equal(f.articole.length, 2); assert.equal(f.estimari.length, 2); assert(f.estimari.every(e => e.imagine_referinta), 'poza de copertă devine referință');
  const oferta = await kit.db.collection('oferte').getOne((await s.ofertaNoua(r.id)).id), l = oferta.linii.find(x => x.cantitate === 25); assert.equal(oferta.linii.length, 2); assert.equal(l.pret, calculateProduct(DISPLAY, 25, 'RON', 5).unitPrice); assert.equal(l.descriere, DISPLAY.description);
});
test('în Estimare și materiale, produsul ia locul articolului gol, dar nu al unuia început', async () => {
  const a = await actor('ana', ['vanzari']), s = new Cereri(kit.db, a), p = new Produse(kit.db, a), r = await s.creeaza(CERERE), inainte = await fisa(r.id); assert.equal(inainte.articole.length, 1);
  await p.adauga(inainte.c.id, { produse: [{ id, cantitate: 5 }] }); let f = await fisa(r.id); assert.deepEqual(f.articole.map(x => x.nume), [DISPLAY.name]); assert.equal(f.estimari.length, 1);
  await p.adauga(inainte.c.id, { produse: [{ id, cantitate: 1 }] }); f = await fisa(r.id); assert.equal(f.articole.length, 2);
  const r2 = await s.creeaza(CERERE), g = await fisa(r2.id); await kit.db.collection('estimari').update(g.estimari[0].id, { descriere_tehnica: 'început' }); await p.adauga(g.c.id, { produse: [{ id, cantitate: 1 }] }); assert.equal((await fisa(r2.id)).articole.length, 2);
});
test('drepturi și date greșite: nimic nu se scrie pe jumătate', async () => {
  const a = await actor('ana', ['vanzari']), s = new Cereri(kit.db, a), r = await s.creeaza(CERERE), { c } = await fisa(r.id), p = new Produse(kit.db, a), numar = async () => (await kit.db.collection('cereri').getFullList()).length, cate = await numar();
  await assert.rejects(p.adauga(c.id, { produse: [{ id, cantitate: 0 }] }), /Cantitatea/); await assert.rejects(p.adauga(c.id, { produse: [{ id: arhivat, cantitate: 1 }] }), /arhivat/); await assert.rejects(p.adauga(c.id, { produse: [] }), /cel puțin/);
  await assert.rejects(s.creeaza({ ...CERERE, produse: [{ id: 'aaaaaaaaaaaaaaa', cantitate: 1 }] }), /nu mai există/); assert.equal(await numar(), cate);
  await assert.rejects(new Produse(kit.db, await actor('dan', ['operator'])).adauga(c.id, { produse: [{ id, cantitate: 1 }] }), /dreptul/); await assert.rejects(new Produse(kit.db, await actor('dan', ['dtp'])).adauga(c.id, { produse: [{ id, cantitate: 1 }] }), /acces la catalog/);
  assert.equal((await fisa(r.id)).articole.length, 1);
});
