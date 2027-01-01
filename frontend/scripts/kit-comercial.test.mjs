// Scenariile S1–S10 din docs/product, pe baza reală a kitului.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { bazaKit } from './fixtures/kit.mjs';

let k, ruta, p = {};
const cere = async (cine, cale, corp = {}) => { const r = await ruta(new Request(`http://localhost/api/comercial/${cale}`, { method: 'POST', headers: { authorization: `Bearer ${cine.token}`, 'content-type': 'application/json' }, body: JSON.stringify(corp) }), cale.split('/')); return { s: r.status, d: await r.json() }; };
const ok = async (...a) => { const r = await cere(...a); assert.equal(r.s, 200, `${a[1]}: ${r.d.error}`); return r.d; };
const refuz = async (cod, ...a) => { const r = await cere(...a); assert.equal(r.s, cod, `${a[1]}: ${JSON.stringify(r.d)}`); return r.d.error; };
const una = (c, id) => k.db.collection(c).getOne(id, { requestKey: null });
const toate = (c, filter) => k.db.collection(c).getFullList({ filter, requestKey: null });
const cerere = (x = {}) => ({ titlu: 'Litere volumetrice', client: 'Client Fictiv', tipologii: ['Litere volumetrice'], detalii: 'Text\nDoua randuri <b>', deadline_tip: 'fix', deadline: '2027-03-01', sursa: 'telefon', sursa_pret: 'cotatie', departamente: ['proiectare', 'dtp'], ...x });
before(async () => {
  k = await bazaKit(); ({ creeazaRute: ruta } = await import('../lib/server/comercial/http.ts')); ruta = ruta();
  await k.db.collection('app_settings').getList(1, 1).then(r => k.db.collection('app_settings').update(r.items[0].id, { curs_eur: 5, nume_firma: 'Firma Test' }));
  for (const [n, r] of Object.entries({ ana: ['vanzari'], dan: ['vanzari'], paul: ['proiectare'], petra: ['proiectare'], dora: ['dtp'], sef: ['productie'], multi: ['dtp', 'proiectare'], opi: ['operator'], maga: ['aprovizionare'] })) p[n] = await k.persoana(n, r);
});
after(() => k?.inchide());

test('S1 agentul calculează singur, iar câmpurile obligatorii sunt verificate pe server', async () => {
  assert.match(await refuz(400, p.ana, 'cereri', { sursa_pret: 'vanzari' }), /tipologia, clientul, denumirea, termenul, detaliile/);
  assert.match(await refuz(400, p.ana, 'cereri', cerere({ sursa: 'email' })), /titlul e-mailului/);
  await refuz(403, p.opi, 'cereri', cerere());
  const { id } = await ok(p.ana, 'cereri', cerere({ sursa_pret: 'vanzari', departamente: [] }));
  const c = await una('cereri', id); assert.match(c.numar, /^C-\d{4}-0001$/); assert.equal(c.stare, 'preluata'); assert.equal((await toate('cereri_departamente', `cerere="${id}"`)).length, 0);
});

test('S2 preluare simultană, clarificare la Proiectare fără oprirea DTP, notificare unică', async () => {
  const { id } = await ok(p.ana, 'cereri', cerere());
  assert.equal((await toate('notificari', `user_id="${p.multi.id}"`)).length, 1);
  const r = await Promise.all(Array.from({ length: 12 }, (_, i) => cere(i % 2 ? p.paul : p.petra, `cereri/${id}/departament/preia`, { departament: 'proiectare' })));
  assert.equal(r.filter(x => x.s === 200).length, 1); assert.ok(r.filter(x => x.s !== 200).every(x => x.s === 409));
  const rand = (await toate('cereri_departamente', `cerere="${id}" && departament="proiectare"`))[0], ales = rand.preluat_de === p.paul.id ? p.paul : p.petra, altul = ales === p.paul ? p.petra : p.paul;
  assert.equal((await una('cereri', id)).stare, 'preluata');
  await refuz(409, altul, `cereri/${id}/departament/elibereaza`, { departament: 'proiectare' }); await refuz(404, ales, `cereri/${id}/departament/completeaza`, { departament: 'proiectare', cost: 10 });
  await ok(ales, `cereri/${id}/departament/intreaba`, { departament: 'proiectare', text: 'Ce grosime?' });
  assert.equal((await una('cereri', id)).stare, 'feedback');
  await ok(p.dora, `cereri/${id}/departament/preia`, { departament: 'dtp' });
  assert.equal((await una('cereri', id)).stare, 'feedback');
  await refuz(403, p.dan, `cereri/${id}/departament/raspunde`, { departament: 'proiectare', text: '5 mm' });
  await ok(p.ana, `cereri/${id}/departament/raspunde`, { departament: 'proiectare', text: '5 mm' });
  assert.equal((await una('cereri', id)).stare, 'preluata', 'după răspuns revine la statusul dinainte');
  // Statusul este unul singur și se schimbă manual: devizarea, apoi prețurile de la aprovizionare, apoi oferta agentului.
  await refuz(403, p.opi, `cereri/${id}/stare`, { stare: 'completata' }); await refuz(403, p.dan, `cereri/${id}/stare`, { stare: 'completata' });
  await ok(ales, `cereri/${id}/stare`, { stare: 'asteapta_preturi' }); assert.ok((await toate('notificari', `user_id="${p.maga.id}" && text~"Așteaptă prețuri"`)).length);
  assert.equal((await toate('curs_istoric', `cerere="${id}" && eveniment="cerere_devizata"`)).length, 1);
  await refuz(403, ales, `cereri/${id}/stare`, { stare: 'oferta_trimisa' }); await refuz(400, p.maga, `cereri/${id}/stare`, { stare: 'feedback' });
  await ok(p.maga, `cereri/${id}/stare`, { stare: 'feedback', text: 'Ce culoare?' }); await ok(p.maga, `cereri/${id}/stare`, { stare: 'completata' }); assert.equal((await una('cereri', id)).stare, 'completata');
  // Oferta pornește de la articolele calculate în Estimare și materiale (acolo costurile sunt în EUR).
  const f = (await toate('comenzi', `cerere_ref="${id}"`))[0], a1 = (await toate('estimari_articole', `comanda_id="${f.id}"`))[0], e1 = (await toate('estimari', `articol_id="${a1.id}"`))[0];
  await k.db.collection('estimari_articole').update(a1.id, { nume: 'Litere', tiraj: 4 }, { requestKey: null }); await k.db.collection('estimari').update(e1.id, { setari_financiare: { tiraj: 2 }, json_materiale: [{ nume: 'Plexi', cantitate_necesara: 2, pret_unitar: 10, total_cost: 20 }], json_procese: [{ nume: 'Tăiere', cantitate_necesara: 1, pret_unitar: 4, total_cost: 4 }], formula_config: { currency: 'EUR', vat: false }, price_grid: [{ id: 'target', qty: 4, finalPrice: 80 }] }, { requestKey: null });
  const o = await una('oferte', (await ok(p.ana, `cereri/${id}/oferta`)).id); assert.deepEqual([o.linii.length, o.linii[0].nume, o.linii[0].cantitate, o.linii[0].cost, o.linii[0].pret], [1, 'Litere', 4, 60, 100]);
  await ok(p.ana, `cereri/${id}/stare`, { stare: 'oferta_trimisa' }); await refuz(403, ales, `cereri/${id}/stare`, { stare: 'completata' });
});

test('Ștergerea cererii: cine poate, ce dispare odată cu ea și ce nu se atinge', async () => {
  const { id } = await ok(p.ana, 'cereri', cerere({})), f = (await toate('comenzi', `cerere_ref="${id}"`))[0], alta = (await ok(p.ana, 'cereri', cerere({}))).id;
  await ok(p.ana, `cereri/${id}/oferta`); await k.db.collection('calendar_entries').create({ comanda: f.id, day: '2026-08-03', slot: 0 }, { requestKey: null });
  await refuz(403, p.dora, `cereri/${id}/sterge`); await refuz(403, p.dan, `cereri/${id}/sterge`);
  await ok(p.ana, `cereri/${id}/sterge`); await refuz(404, p.ana, `cereri/${id}/sterge`);
  for (const [col, filtru] of [['cereri', `id="${id}"`], ['cereri_departamente', `cerere="${id}"`], ['oferte', `cerere="${id}"`], ['comenzi', `id="${f.id}"`], ['estimari_articole', `comanda_id="${f.id}"`], ['estimari', `comanda_id="${f.id}"`], ['calendar_entries', `comanda="${f.id}"`]]) assert.equal((await toate(col, filtru)).length, 0, col);
  assert.equal((await toate('cereri', `id="${alta}"`)).length, 1); assert.equal((await toate('comenzi', `cerere_ref="${alta}"`)).length, 1); assert.equal((await toate('jurnal', `entitate_id="${id}" && actiune="stearsa"`)).length, 1);
  // Închisă se poate șterge; cu o comandă fermă ieșită din ea, nu.
  await ok(p.ana, `cereri/${alta}/inchide`, { stare: 'anulata', motiv: 'Dublură' }); await ok(p.ana, `cereri/${alta}/sterge`);
  const ferma = (await ok(p.ana, 'cereri', cerere({}))).id, com = await ok(p.ana, `cereri/${ferma}/comanda`, { fara_oferta: true }); await refuz(409, p.ana, `cereri/${ferma}/sterge`); assert.equal((await toate('comenzi', `id="${com.id}"`)).length, 1);
  await k.db.collection('comenzi').delete(com.id, { requestKey: null }); await ok(p.ana, `cereri/${ferma}/sterge`);
});

test('S3 V1 cu 5 articole, acceptare parțială, V2 cu 3, comandă fără iBee și revenire', async () => {
  const { id } = await ok(p.ana, 'cereri', cerere({ sursa_pret: 'vanzari', departamente: [], colaboratori: [p.dan.id] }));
  const o1 = await ok(p.ana, `cereri/${id}/oferta`), linii = Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, nume: `Articol ${i}`, cantitate: 3, um: 'buc', pret: 33.333, cost: 20, bt: i !== 1 }));
  assert.equal((await ok(p.ana, `cereri/${id}/oferta`)).id, o1.id);
  const s = await ok(p.ana, `oferte/${o1.id}/salveaza`, { linii, cota_tva: 21, moneda: 'EUR', curs: 5, versiune: 1 }); assert.equal(s.net, 500); assert.equal(s.tva, 105); assert.equal(s.brut, 605);
  await refuz(409, p.ana, `oferte/${o1.id}/salveaza`, { linii, cota_tva: 21, moneda: 'EUR', versiune: 1 });
  await ok(p.ana, `oferte/${o1.id}/trimite`); await refuz(409, p.ana, `oferte/${o1.id}/salveaza`, { linii: [], cota_tva: 0, versiune: 2 });
  assert.ok((await una('cereri', id)).urmarire_la);
  const { oferta } = await ok(p.dan, `oferte/${o1.id}/raspuns`, { rezultat: 'partial', linii: ['a0', 'a1', 'a2'] });
  assert.equal((await una('oferte', o1.id)).linii.length, 5); assert.equal((await una('oferte', o1.id)).total_net, 500);
  await refuz(422, p.ana, `cereri/${id}/comanda`); await ok(p.ana, `oferte/${oferta}/trimite`); await ok(p.ana, `oferte/${oferta}/raspuns`, { rezultat: 'acceptata' });
  const [a, b] = await Promise.all([cere(p.dan, `cereri/${id}/comanda`), cere(p.ana, `cereri/${id}/comanda`)]); assert.ok([a.s, b.s].includes(200)); assert.equal((await toate('comenzi', `cerere_ref="${id}"`)).length, 1);
  const c = (await toate('comenzi', `cerere_ref="${id}"`))[0]; assert.match(c.numar, /^CMD-/); assert.equal(c.ibee_id, ''); assert.equal(c.este_ferma, true); assert.equal(c.valoare_totala, 300); assert.equal(c.termen_limita, ''); assert.match(c.termen_solicitat, /^2027-03-01/); assert.equal(c.descriere, 'Text\nDoua randuri <b>'); assert.ok(c.agent_vanzari_ref);
  const art = await toate('comenzi_articole', `comanda="${c.id}"`); assert.equal(art.length, 3); assert.equal(art.find(x => x.nume === 'Articol 1').bt_stare, 'nu_necesita');
  // termenul cerut nu mută calendarul până nu decide producția
  await refuz(403, p.ana, `comenzi/${c.id}/termen-decizie`, { accepta: true }); await ok(p.sef, `comenzi/${c.id}/termen-decizie`, { accepta: true }); assert.match((await una('comenzi', c.id)).termen_limita, /^2027-03-01/);
});

async function comanda(cantitate = 100, bt = true) {
  const { id } = await ok(p.ana, 'cereri', cerere({ sursa_pret: 'vanzari', departamente: [] })), o = await ok(p.ana, `cereri/${id}/oferta`);
  await ok(p.ana, `oferte/${o.id}/salveaza`, { linii: [{ id: 'x', nume: 'Placă', cantitate, um: 'buc', pret: 20, bt }], cota_tva: 21, moneda: 'RON', versiune: 1 }); await ok(p.ana, `oferte/${o.id}/trimite`); await ok(p.ana, `oferte/${o.id}/raspuns`, { rezultat: 'acceptata' });
  const c = await ok(p.ana, `cereri/${id}/comanda`); return { id: c.id, articol: (await toate('comenzi_articole', `comanda="${c.id}"`))[0] };
}
test('comanda făcută din cerere poate fi ștearsă, iar cererea se poate redeschide', async () => {
  const c = await comanda(), cr = (await una('comenzi', c.id)).cerere_ref, inainte = await una('cereri', cr); assert.equal(inainte.comanda, c.id);
  await assert.rejects(k.db.collection('cereri').update(cr, { comanda: '' }, { requestKey: null }), 'legătura nu se golește cât comanda există'); await assert.rejects(k.db.collection('cereri').update(cr, { titlu: 'x' }, { requestKey: null }));
  await k.db.collection('comenzi').delete(c.id, { requestKey: null }); const dupa = await una('cereri', cr); assert.equal(dupa.comanda, ''); assert.equal(dupa.revizie, inainte.revizie + 1); assert.equal((await toate('comenzi_articole', `comanda="${c.id}"`)).length, 0);
  await ok(p.ana, `cereri/${cr}/redeschide`); assert.notEqual((await una('cereri', cr)).stare, 'acceptata');
});
test('S4 aprobarea BT aparține versiunii; versiunea nouă nu o moștenește', async () => {
  const c = await comanda(); const trimite = () => ok(p.dora, `articole/${c.articol.id}/bt`, { cale: '\\\\server\\bt.pdf' }), v = async n => (await toate('bt_versiuni', `articol="${c.articol.id}" && versiune=${n}`))[0];
  await refuz(422, p.opi, `articole/${c.articol.id}/etapa`, { etapa: 'in_lucru' });
  await trimite(); await ok(p.ana, `bt/${(await v(1)).id}/decizie`, { aprobat: true }); assert.equal((await una('comenzi', c.id)).status_flux.aprobare_grafica, 'terminat'); await ok(p.opi, `articole/${c.articol.id}/etapa`, { etapa: 'in_lucru' });
  await trimite(); assert.equal((await una('comenzi_articole', c.articol.id)).bt_stare, 'trimis'); assert.equal((await v(1)).stare, 'inlocuit'); await refuz(409, p.ana, `bt/${(await v(1)).id}/decizie`, { aprobat: true });
  assert.equal((await una('comenzi', c.id)).status_flux.aprobare_grafica, 'in_curs'); await refuz(400, p.ana, `bt/${(await v(2)).id}/decizie`, { aprobat: false });
});
test('S7 12 plăci ridicate, 10 folosite, 2 returnate: cost 1100, stoc refăcut, diferență 100', async () => {
  const c = await comanda(), m = await k.db.collection('materiale').create({ nume: 'Bond', unitate_masura: 'buc', pret_unitar: 110, moneda: 'RON', stoc_curent: 12 });
  const { id } = await ok(p.maga, `comenzi/${c.id}/consum`, { material: m.id, estimat: 10, ridicat: 12 }); assert.equal((await una('materiale', m.id)).stoc_curent, 0);
  await refuz(409, p.maga, `comenzi/${c.id}/consum`, { material: m.id, ridicat: 1 }); await refuz(400, p.maga, `comenzi/${c.id}/consum`, { id, folosit: 11, returnat: 2, revizie: 1 });
  await ok(p.maga, `comenzi/${c.id}/consum`, { id, folosit: 10, returnat: 2, revizie: 1 }); await refuz(409, p.maga, `comenzi/${c.id}/consum`, { id, returnat: 1, revizie: 1 }); assert.equal((await una('materiale', m.id)).stoc_curent, 2);
  await ok(p.sef, `comenzi/${c.id}/cost`, { tip: 'manopera', nume: 'Montaj', cantitate: 2, cost_unitar: 50 });
  const r = await ruta(new Request('http://localhost/x', { headers: { authorization: p.sef.token } }), ['comenzi', c.id, 'postcalcul']).then(x => x.json()); assert.equal(r.materiale[0].cost, 1100); assert.equal(r.materiale[0].costEstimat, 1100); assert.equal(r.cost, 1200); assert.equal(r.diferenta, 100); assert.equal(r.estimareIncompleta, true); assert.equal(r.profit, 800);
  assert.deepEqual((await toate('stoc_miscari', `material_id="${m.id}"`)).map(x => [x.tip, x.cantitate]).sort(), [['iesire', 12], ['intrare', 2]]);
  await assert.rejects(p.opi.pb.collection('costuri_comanda').getFullList({ filter: 'cost_unitar>0' }).then(l => { if (!l.length) throw Error('ascuns'); }));
});
test('postcalculul ia estimarea și prețurile din aprovizionare, fără să numere de două ori ce trece prin magazie', async () => {
  const c = await comanda(), db = k.db, art = await db.collection('estimari_articole').create({ comanda_id: c.id, nume: 'Panou', tiraj: 10 }), rand = (nume, total_cost, moneda) => ({ nume, format: 'buc', cantitate_necesara: 1, pret_unitar: total_cost, total_cost, moneda });
  await db.collection('estimari').create({ articol_id: art.id, comanda_id: c.id, nume_varianta: 'A', selectata: true, setari_financiare: { tiraj: 1, curs: 5 }, json_materiale: [rand('Forex', 40, 'RON')], json_procese: [rand('Debitare', 15, 'RON')], json_ambalare: [rand('Carton', 5, 'RON')] });
  const r = (id, nume, cantitate, status, pret_unitate) => ({ id, nume, format: 'buc', cantitate, status, pret_unitate });
  await db.collection('comenzi').update(c.id, { aprovizionare_extra: { moneda_preturi: 'RON' }, necesar_aprovizionare: [r('a', 'Forex', 3, 'comandat', 100), r('b', 'Surse', 2, 'stoc', 30), r('c', 'Vopsea', 1, 'necomandat', 500), r('d', 'Bandă', 1, 'comandat', 70)] });
  await ok(p.maga, `comenzi/${c.id}/consum`, { nume: 'bandă', ridicat: 1, folosit: 1, pret_unitar: 60 }); const calc = () => ruta(new Request('http://localhost/x', { headers: { authorization: p.sef.token } }), ['comenzi', c.id, 'postcalcul']).then(x => x.json());
  let x = await calc(); assert.equal(x.costEstimat, 600); assert.deepEqual(x.prevazut, { materiale: 450, altele: 150 }); assert.deepEqual(x.achizitii.map(a => [a.fel, a.cost]), [['cumparat', 300], ['stoc', 60], ['necomandat', 0], ['magazie', 0]]); assert.equal(x.cost, 420); assert.equal(x.realIncomplet, true);
  assert.equal((await ok(p.sef, `comenzi/${c.id}/costuri-din-estimare`)).create, 1); await refuz(409, p.sef, `comenzi/${c.id}/costuri-din-estimare`); x = await calc(); assert.equal(x.real.altele, 150); assert.equal(x.cost, 570);
});
test('S8 livrat 65 din 100, rămân 35; livrările simultane nu depășesc comanda', async () => {
  const c = await comanda(100, false), liv = (n, extra = {}) => cere(p.sef, `comenzi/${c.id}/livrare`, { linii: [{ articol: c.articol.id, cantitate: n }], livrata: true, ...extra });
  assert.equal((await liv(65)).s, 200); assert.equal((await una('comenzi', c.id)).status, 'livrat_partial');
  assert.deepEqual((await Promise.all([liv(35), liv(35), liv(35)])).map(x => x.s).sort(), [200, 409, 409]); const x = await una('comenzi', c.id); assert.equal(x.status, 'livrat'); assert.ok(x.livrata_la);
  await refuz(409, p.ana, `comenzi/${c.id}/articol`, { id: c.articol.id, nume: 'Placă', cantitate: 50, revizie: 1 });
});
test('scăderea simultană prin scanare nu coboară stocul sub zero', async () => {
  const c = await comanda(), m = await k.db.collection('materiale').create({ nume: 'Folie', unitate_masura: 'mp', pret_unitar: 1, moneda: 'RON' }), f = await k.db.collection('formate').create({ nume: '100x70', material_id: m.id, factor_conversie: 0.7, stoc: 5 });
  const r = await Promise.all(Array.from({ length: 8 }, () => cere(p.opi, 'stoc/scade', { comanda: c.id, format: f.id, cantitate: 1 }))); assert.equal(r.filter(x => x.s === 200).length, 5); assert.equal((await una('formate', f.id)).stoc, 0);
});
test('S10 delegarea dă dreptul numai în interval și numai până la revocare', async () => {
  const c = await comanda(), zi = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), termen = () => cere(p.maga, `comenzi/${c.id}/termen-decizie`, { data: '2027-05-05' });
  await refuz(403, p.ana, 'delegari', { rol: 'productie', delegat: p.maga.id, de_la: zi(0), pana_la: zi(1) }); assert.equal((await termen()).s, 403);
  await ok(p.sef, 'delegari', { rol: 'productie', delegat: p.maga.id, de_la: zi(-5), pana_la: zi(-2) }); assert.equal((await termen()).s, 403);
  await ok(p.sef, 'delegari', { rol: 'productie', delegat: p.maga.id, de_la: zi(0), pana_la: zi(1) }); assert.equal((await termen()).s, 200);
  const d = (await toate('delegari', `delegat="${p.maga.id}"`)).at(-1); for (const x of await toate('delegari', `delegat="${p.maga.id}"`)) await ok(p.sef, `delegari/${x.id}/revoca`); assert.ok(d); assert.equal((await termen()).s, 403);
});
test('nimic din fluxul comercial nu se poate scrie direct în bază', async () => {
  const c = await comanda(); for (const [col, id] of [['comenzi_articole', c.articol.id]]) await assert.rejects(p.ana.pb.collection(col).update(id, { cantitate: 1, revizie: 2 }));
  await assert.rejects(p.ana.pb.collection('oferte').create({ cerere: 'x' })); assert.equal((await p.opi.pb.collection('comenzi').getOne(c.id)).valoare_totala, undefined); assert.equal((await p.opi.pb.collection('comenzi_articole').getOne(c.articol.id)).pret_unitar, undefined);
});

test('S5 operatorul schimbă ordinea și progresul, dar nu zilele stabilite de producție', async () => {
  const c = await comanda(), op = k.db.constructor, pb = new op(k.db.baseURL), plan = { CNC: { start: '2027-03-01T00:00:00.000Z', end: '2027-03-03T00:00:00.000Z', status: 'idle', calendar_slot: 2 } };
  await k.db.collection('comenzi').update(c.id, { planificare_resurse: plan }); pb.authStore.save(p.opi.token, { id: p.opi.id, collectionName: 'users' });
  await pb.collection('comenzi').update(c.id, { planificare_resurse: { CNC: { ...plan.CNC, status: 'running', progress: 30, day_order: { '2027-03-02': -1 } } } });
  assert.equal((await una('comenzi', c.id)).planificare_resurse.CNC.day_order['2027-03-02'], -1);
  for (const gresit of [{ CNC: { ...plan.CNC, end: '2027-03-09T00:00:00.000Z' } }, {}, { ...plan, Laser: plan.CNC }]) await assert.rejects(pb.collection('comenzi').update(c.id, { planificare_resurse: gresit }), e => e.status === 403);
  // „Împinge” rămâne disponibil: mută mai târziu, cu alertă, niciodată mai devreme
  const alerta = { senderId: p.opi.id }; await assert.rejects(pb.collection('comenzi').update(c.id, { planificare_resurse: { CNC: { ...plan.CNC, start: '2027-02-27T00:00:00.000Z', pending_postpone_alert: alerta } } }), e => e.status === 403);
  await pb.collection('comenzi').update(c.id, { planificare_resurse: { CNC: { ...plan.CNC, start: '2027-03-02T00:00:00.000Z', end: '2027-03-04T00:00:00.000Z', pending_postpone_alert: alerta } } });
  await assert.rejects(pb.collection('comenzi').update(c.id, { valoare_totala: 1 }), e => e.status === 403);
});
test('S6 necesar 16, comandat 20, recepții 12 și 8 fără pierderi la retrimitere', async () => {
  const c = await comanda(), rand = { id: 'rand1', nume: 'Forex alb', format: 'buc', cantitate: 16, status: 'comandat' }; await k.db.collection('comenzi').update(c.id, { necesar_aprovizionare: [rand], status_flux: { aprovizionare: 'in_curs' } });
  const { createProcurementReceiptsHandlers } = await import('../lib/server/procurementReceiptsHttp.ts'), h = createProcurementReceiptsHandlers(), semn = JSON.stringify(['rand1', 'Forex alb', 'buc', 16]);
  const trimite = async (quantity, revision, operationId) => { const r = await h.POST(new Request(`http://localhost/api/procurement-receipts/${c.id}`, { method: 'POST', headers: { authorization: `Bearer ${p.sef.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ operationId, rowId: 'rand1', rowSignature: semn, revision, ordered: 20, quantity, reason: '' }) }), { params: Promise.resolve({ id: c.id }) }); return { s: r.status, d: await r.json() }; };
  const a = await trimite(12, 0, 'a'.repeat(15)); assert.equal(a.s, 200, JSON.stringify(a.d)); const st = x => x.d.states?.rand1 || x.d.view?.states?.rand1; assert.equal(st(a).received, 12); assert.equal(st(a).ordered, 20);
  assert.equal(st(await trimite(12, 0, 'a'.repeat(15))).received, 12); const b = await trimite(8, 1, 'b'.repeat(15)); assert.equal(b.s, 200, JSON.stringify(b.d)); assert.equal(st(b).received, 20);
});
test('estimarea trece din cerere în comandă, iar materialele se compară cu necesarul', async () => {
  const { id } = await ok(p.ana, 'cereri', cerere({ sursa_pret: 'vanzari', departamente: [] })), fisa = (await toate('comenzi', `cerere_ref="${id}"`))[0]; assert.equal(fisa.status, 'cerere'); assert.equal(fisa.numar, '');
  const art = (await toate('estimari_articole', `comanda_id="${fisa.id}"`))[0], est = (await toate('estimari', `comanda_id="${fisa.id}"`))[0];
  await k.db.collection('estimari_articole').update(art.id, { tiraj: 4 }); await p.paul.pb.collection('estimari').update(est.id, { setari_financiare: { tiraj: 2 }, json_materiale: [{ id: 'a', nume: 'Forex', format: '3 mm', cantitate_necesara: 3 }, { id: 'b', nume: 'Vinil', cantitate_necesara: 1 }] });
  await p.paul.pb.collection('comenzi').update(fisa.id, { necesar_aprovizionare: [{ id: '1', nume: 'forex ', format: '3 mm', cantitate: 5 }, { id: '2', nume: 'LED', cantitate: 9 }] }); assert.equal((await una('comenzi', fisa.id)).status_flux.aprovizionare, 'oprit');
  await assert.rejects(p.opi.pb.collection('comenzi').getOne(fisa.id), e => e.status === 404);
  const o = await ok(p.ana, `cereri/${id}/oferta`); await ok(p.ana, `oferte/${o.id}/salveaza`, { linii: [{ id: 'x', nume: 'Panou', cantitate: 4, um: 'buc', pret: 50 }], cota_tva: 21, moneda: 'RON', versiune: 1 }); await ok(p.ana, `oferte/${o.id}/trimite`); await ok(p.ana, `oferte/${o.id}/raspuns`, { rezultat: 'acceptata' });
  const c = await una('comenzi', (await ok(p.ana, `cereri/${id}/comanda`)).id); assert.equal(c.id, fisa.id); assert.match(c.numar, /^CMD-/); assert.equal(c.necesar_aprovizionare.length, 2);
  const { comparaMateriale, materialeEstimate, materialeNecesar } = await import('../lib/comercial.ts'), r = comparaMateriale(materialeEstimate(await toate('estimari', `comanda_id="${c.id}"`), await toate('estimari_articole', `comanda_id="${c.id}"`)), materialeNecesar(c.necesar_aprovizionare));
  assert.deepEqual(r.map(x => [x.nume, x.estimat, x.comandat, x.diferenta]), [['Forex', 6, 5, -1], ['Vinil', 2, null, null], ['LED', null, 9, null]]);
});
test('prețurile pe articol le văd numai vânzările și directorul de producție, iar suma lor este valoarea comenzii', async () => {
  const c = await comanda(10), a = c.articol; await refuz(403, p.paul, `comenzi/${c.id}/preturi`, { linii: [{ id: a.id, pret: 5 }] }); await refuz(400, p.ana, `comenzi/${c.id}/preturi`, { linii: [{ id: a.id, pret: -5 }] });
  await ok(p.ana, `comenzi/${c.id}/preturi`, { moneda: 'EUR', linii: [{ id: a.id, pret: 12.345678 }] }); let x = await una('comenzi', c.id); assert.equal(x.valoare_totala, 123.46); assert.equal(x.moneda_valoare_totala, 'EUR');
  assert.equal((await p.paul.pb.collection('comenzi_articole').getOne(a.id)).pret_unitar, undefined); assert.equal((await p.sef.pb.collection('comenzi_articole').getOne(a.id)).pret_unitar, 12.345678);
  const act = await una('comenzi_articole', a.id); await ok(p.paul, `comenzi/${c.id}/articol`, { id: a.id, revizie: act.revizie, nume: act.nume, cantitate: 20, um: 'buc', pret_unitar: 1 }); x = await una('comenzi', c.id); assert.equal(x.valoare_totala, 246.91);
  await refuz(403, p.dora, `comenzi/${c.id}/postcalcul-cere`); await ok(p.ana, `comenzi/${c.id}/postcalcul-cere`); x = await una('comenzi', c.id); assert.equal(x.postcalcul_cerut_de, p.ana.id); assert.ok((await toate('notificari', `user_id="${p.sef.id}"`)).some(n => /Postcalcul cerut/.test(JSON.stringify(n)))); await ok(p.sef, `comenzi/${c.id}/postcalcul-cere`, { cere: false }); assert.equal((await una('comenzi', c.id)).postcalcul_cerut, false);
});
test('comanda din iBee păstrează numărul și valoarea de acolo; celelalte adună articolele, cu și fără TVA', async () => {
  const c = await comanda(10), a = c.articol; await ok(p.ana, `comenzi/${c.id}/preturi`, { moneda: 'RON', linii: [{ id: a.id, pret: 10 }] }); let x = await una('comenzi', c.id); assert.equal(x.valoare_totala, 100); assert.ok(x.valoare_cu_tva > 100); assert.equal(x.moneda_valoare_totala, 'RON');
  const i = await p.ana.pb.collection('comenzi').create({ titlu: 'Din iBee', client: 'Client Fictiv', status: 'noua', este_ferma: true, ibee_id: '4200', ibee_link: 'https://firma.ibee.ro/Order/4200', valoare_totala: 50, valoare_cu_tva: 60.5, moneda_valoare_totala: 'EUR', elemente_oferta: [{ id: 1, denumire: 'Panou', cantitate: 2, um: 'buc' }] });
  assert.equal(i.numar, ''); await ok(p.ana, `comenzi/${i.id}/articole-din-fisa`, { moneda: 'RON', preturi: [30] }); x = await una('comenzi', i.id); assert.deepEqual([x.valoare_totala, x.valoare_cu_tva, x.moneda_valoare_totala], [50, 60.5, 'EUR']);
  await p.ana.pb.collection('comenzi').update(i.id, { status: 'in_lucru' }); assert.equal((await una('comenzi', i.id)).numar, '', 'seria aplicației nu se consumă');
});
test('comanda este în producție cât timp are operații în calendar și nu este livrată', async () => {
  const c = await comanda(1), pb = p.sef.pb.collection('comenzi'), stare = async d => { await pb.update(c.id, d); return (await una('comenzi', c.id)).in_productie; };
  assert.equal(await stare({ in_productie: true }), false); assert.equal(await stare({ planificare_resurse: { Print: { start: '2026-12-01', end: '2026-12-01', status: 'idle' } } }), true);
  assert.equal(await stare({ status: 'livrat' }), false); assert.equal(await stare({ status: 'in_productie' }), true); assert.equal(await stare({ planificare_resurse: {} }), false);
});
test('data livrării apare la „Livrat” și dispare când comanda iese din livrate, oricine ar schimba statusul', async () => {
  const c = await comanda(1), pb = p.sef.pb.collection('comenzi'), pune = async status => { await pb.update(c.id, { status }); return (await una('comenzi', c.id)).livrata_la; };
  const data = await pune('livrat'); assert.ok(data); assert.equal(await pune('livrat'), data, 'o salvare nouă nu mută data'); assert.equal(await pune('in_productie'), ''); assert.ok(await pune('livrat')); assert.equal(await pune('anulata'), '');
});
test('cartonașul din calendar se colorează singur numai la livrare, cu verde peste orice culoare', async () => {
  const c = await comanda(2), alta = await comanda(2), pb = p.sef.pb, e = pb.collection('calendar_entries'), pune = status => pb.collection('comenzi').update(c.id, { status }), culori = async () => (await Promise.all(ids.map(id => e.getOne(id, { requestKey: null })))).map(x => x.color), ids = [];
  for (const [comanda, color, slot, group_id] of [[c.id, 'red', 1, ''], [c.id, '', 2, ''], [c.id, 'amber', 3, 'machine-task:x'], [alta.id, 'blue', 4, '']]) ids.push((await e.create({ comanda, color, slot, group_id, day: '2031-03-03', created_by: pb.authStore.record.id })).id);
  await pune('in_productie'); assert.deepEqual(await culori(), ['red', '', 'amber', 'blue']); await pune('livrat'); assert.deepEqual(await culori(), ['done', 'done', 'amber', 'blue']);
  await e.update(ids[0], { color: 'pink' }); await pb.collection('comenzi').update(c.id, { status: 'livrat', titlu: 'Alt titlu' }); assert.equal((await culori())[0], 'pink', 'culoarea aleasă după livrare rămâne'); await pune('in_productie'); assert.deepEqual(await culori(), ['pink', 'done', 'amber', 'blue']);
  const r = await k.db.collection('app_settings').getFirstListItem('id!=""'), vechi = r.calendar_legenda ?? null; await k.db.collection('app_settings').update(r.id, { calendar_legenda: [{ id: 'done', nume: 'Livrat', culoare: '#ef4444' }] }); await pune('livrat'); assert.deepEqual(await culori(), ['green', 'green', 'amber', 'blue']); await k.db.collection('app_settings').update(r.id, { calendar_legenda: vechi });
  // Livrarea confirmată din fișă sau Logistică trece prin același loc.
  await ok(p.sef, `comenzi/${alta.id}/livrare`, { linii: [{ articol: alta.articol.id, cantitate: 2 }], livrata: true }); assert.equal((await culori())[3], 'done');
});
test('avizele au serie proprie, fără goluri și fără numere repetate', async () => {
  const c = await comanda(10), l = n => ({ linii: [{ articol: c.articol.id, cantitate: n }] }), unu = await ok(p.sef, `comenzi/${c.id}/livrare`, { ...l(4), livrata: true, aviz: true, delegat: 'Ion', masina: 'B 1 X' }); assert.match(unu.aviz.numar, /^AV-\d{5}$/); const n = Number(unu.aviz.numar.slice(3));
  const a = await una('avize', unu.aviz.id); assert.equal(a.linii[0].cantitate, 4); assert.equal(a.firma.nume, 'Firma Test'); assert.equal(a.client.nume, 'Client Fictiv'); assert.equal((await una('livrari', unu.id)).document, a.numar); await refuz(409, p.sef, `livrari/${unu.id}/aviz`);
  const alte = await Promise.all([1, 1, 1].map(async x => (await ok(p.sef, `comenzi/${c.id}/livrare`, l(x))).id)), numere = (await Promise.all(alte.map(id => ok(p.ana, `livrari/${id}/aviz`)))).map(x => Number(x.numar.slice(3))); assert.deepEqual(numere.sort((x, y) => x - y), [n + 1, n + 2, n + 3]);
  await refuz(400, p.ana, `avize/${a.id}/anuleaza`); await ok(p.ana, `avize/${a.id}/anuleaza`, { motiv: 'greșit' }); const nou = await ok(p.ana, `livrari/${unu.id}/aviz`); assert.equal(Number(nou.numar.slice(3)), n + 4); await ok(p.sef, `livrari/${unu.id}/anuleaza`, { motiv: 'retur' }); assert.equal((await una('avize', nou.id)).stare, 'anulat');
  await k.db.collection('comenzi').update(c.id, { status: 'anulata' }); assert.doesNotMatch((await una('comenzi', c.id)).numar, /-A/, 'numărul cu avize nu se eliberează');
});
test('S9 comanda urgentă pornește fără estimare și primește costurile ulterior', async () => {
  const { id } = await ok(p.ana, 'cereri', cerere({ sursa_pret: 'vanzari', departamente: [], deadline_tip: 'asap', deadline: '' })), o = await ok(p.ana, `cereri/${id}/oferta`);
  await ok(p.ana, `oferte/${o.id}/salveaza`, { linii: [{ id: 'x', nume: 'Urgent', cantitate: 1, um: 'buc', pret: 500 }], cota_tva: 21, moneda: 'RON', versiune: 1 }); await ok(p.ana, `oferte/${o.id}/trimite`); await ok(p.ana, `oferte/${o.id}/raspuns`, { rezultat: 'acceptata' });
  const c = await ok(p.ana, `cereri/${id}/comanda`); assert.equal((await una('comenzi', c.id)).prioritate, 'urgenta');
  await ok(p.sef, `comenzi/${c.id}/cost`, { tip: 'manopera', nume: 'Montaj', cantitate: 2, um: 'ore', cost_unitar: 60 }); assert.equal((await toate('costuri_comanda', `comanda="${c.id}"`)).length, 1);
});
