import assert from 'node:assert/strict';
import test from 'node:test';
import { compune, curataSerii, desface, exempluSerie, SERII_IMPLICITE } from '../lib/serii.ts';
test('formatele cerute se compun și se citesc înapoi', () => {
  for (const [p, model, cifre, text] of [[{ inainte: '', cuAn: false, dupa: '' }, '{NR}', 5, '00001'], [{ inainte: 'FFP', cuAn: false, dupa: '' }, 'FFP{NR}', 4, 'FFP0001'], [{ inainte: '', cuAn: true, dupa: '_' }, '{AN}_{NR}', 5, '2027_00001']]) { assert.equal(compune(p), model); assert.deepEqual(desface(model), p); assert.equal(exempluSerie({ model, cifre, start: 1 }, 1, 2027), text); }
  assert.equal(compune({ inainte: 'A/{NR}ț b', cuAn: false, dupa: '' }), 'ANRb{NR}');
});
test('seriile greșite sau identice sunt refuzate', () => {
  assert.equal(curataSerii(undefined).serii.comenzi.model, SERII_IMPLICITE.comenzi.model); assert.match(curataSerii({ comenzi: { model: '{NR}' }, cereri: { model: '{NR}' } }).eroare, /diferite/);
  for (const x of [{ model: 'A' }, { model: '../{NR}' }, { cifre: 0 }, { start: 0 }, { start: 1.5 }]) assert.ok(curataSerii({ comenzi: x }).eroare, JSON.stringify(x));
});
