// Calculele din Magazie și din Logistică.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import './ts-hooks.mjs';
const m = await import('../lib/magazie.ts'), l = await import('../lib/logistica.ts');

test('prețul formatului este prețul de bază înmulțit cu cantitatea din format', () => {
  const mat = { id: 'm', nume: 'Autocolant', unitate_masura: 'mp', pret_unitar: 2.4, moneda: 'EUR' }, f = (nume, factor, extra = {}) => ({ id: nume, material_id: 'm', nume, factor_conversie: factor, stoc: 0, ...extra });
  assert.equal(m.pretFormat(mat, f('Rolă 1,37 × 50 m', 68.5)).pret, 164.4); assert.equal(+m.pretFormat(mat, f('2050 × 3050 mm', 6.2525)).pret.toFixed(2), 15.01);
  assert.equal(m.felFormat('Rolă 1,37 × 50 m'), 'rola'); assert.equal(m.felFormat('2050 × 3050 mm'), 'placa'); assert.equal(m.felFormat('Cutie'), 'altul');
  assert.equal(m.bucati(1, 'Rolă 1 × 5 m'), '1 rolă'); assert.equal(m.bucati(3, '2050 × 3050'), '3 plăci');
});
test('săptămâna începe luni și zilele trec corect peste an', () => {
  assert.deepEqual(l.saptamana('2027-01-03'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']); assert.equal(l.mutaZi('2026-12-31', 1), '2027-01-01'); assert.equal(l.ziLocala(''), '');
});
test('o oprire se mută pe altă mașină, iar numerotarea rămâne continuă', () => {
  const o = (id, vehicle_id, ordine) => ({ id, vehicle_id, ordine, data: '2027-01-04' }), lista = [o('a', 'x', 0), o('b', 'x', 1), o('c', 'x', 2), o('d', 'y', 0)], aplica = s => lista.map(q => ({ ...q, ...s.find(z => z.id === q.id) }));
  assert.deepEqual(l.muta(lista, 'c', 'x', 0).map(x => [x.id, x.ordine]), [['c', 0], ['a', 1], ['b', 2]]); assert.deepEqual(l.opririle(aplica(l.muta(lista, 'a', 'y', 0)), 'y', '2027-01-04').map(x => x.id), ['a', 'd']);
  assert.deepEqual(l.muta(lista, 'a', 'x', 0), [], 'fără schimbare nu se salvează nimic'); assert.deepEqual(l.muta(lista, 'lipsa', 'x', 0), []);
});
test('o livrare planificată fără mașină se vede în ziua ei; adresa vine din felul livrării', () => {
  const liv = (id, comanda, stare = 'planificata') => ({ id, comanda, stare, data: '2027-01-04 12:00:00.000Z', linii: [] });
  assert.deepEqual(l.faraMasina([liv('1', 'A'), liv('2', 'B'), liv('3', 'C', 'livrata')], [{ id: 'q', vehicle_id: 'x', comanda_id: 'A', data: '2027-01-04' }], '2027-01-04').map(x => x.id), ['2']);
  assert.equal(l.adresaComenzii({ info_livrare: 'RIDICARE' }), ''); assert.equal(l.adresaComenzii({ montaj: true, info_montaj: ' Str. A 1 ', info_livrare: 'B' }), 'Str. A 1'); assert.equal(l.felLivrare({ livrare_curier: true }), 'curier');
});
