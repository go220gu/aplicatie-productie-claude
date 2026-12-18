import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/orderedMaterialFilters.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, URLSearchParams });
const { defaultOrderedMaterialPreferences: defaults, parseOrderedMaterialPreferences: parse, filterOrderedMaterials: filter, orderedMaterialQuery } = exports;
const items = [
  { key: 'red:one', procurementFlow: 'oprit', orderStatus: 'noua', orderNumber: '100', client: 'Alpha', row: { nume: 'Forex', cod_produs: 'FX5' } },
  { key: 'yellow:one', procurementFlow: 'in_curs', orderStatus: 'livrata', orderNumber: '101', row: { nume: 'Hips', furnizor: 'Supplier' } },
  { key: 'green:one', procurementFlow: 'terminat', orderStatus: 'in_productie', orderNumber: '102', orderTitle: 'Display', row: { nume: 'Profile' } },
];
const keys = rows => Array.from(rows, row => row.key);
test('server query is stable and includes an explicit empty flow selection', () => {
  assert.equal(orderedMaterialQuery(['terminat', 'oprit'], true), 'flows=oprit%2Cterminat&ignoreDelivered=1');
  assert.equal(orderedMaterialQuery(['oprit', 'terminat'], true), orderedMaterialQuery(['terminat', 'oprit'], true));
  assert.equal(orderedMaterialQuery([], false), 'flows=&ignoreDelivered=0');
});
test('flow filters combine multiple colors and an empty selection shows no rows', () => {
  assert.deepEqual(keys(filter(items, defaults(), '')), items.map(item => item.key));
  assert.deepEqual(keys(filter(items, { ...defaults(), flows: ['oprit', 'terminat'] }, '')), ['red:one', 'green:one']);
  assert.equal(filter(items, { ...defaults(), flows: [] }, '').length, 0);
});
test('delivered orders are excluded independently of flow and can be shown again', () => {
  assert.deepEqual(keys(filter(items, { ...defaults(), ignoreDelivered: true }, '')), ['red:one', 'green:one']);
  for (const status of ['livrat', 'livrata', ' Livrată ']) assert.equal(filter([{ ...items[0], orderStatus: status }], { ...defaults(), ignoreDelivered: true }, '').length, 0);
  assert.equal(filter([{ ...items[0], orderStatus: 'livrat_partial' }], { ...defaults(), ignoreDelivered: true }, '').length, 1);
});
test('ignoring is reversible, scoped by order and row, and never changes stock or receipt data', () => {
  const snapshot = JSON.stringify(items), preferences = { ...defaults(), ignored: ['red:one'] };
  assert.deepEqual(keys(filter(items, preferences, '')), ['yellow:one', 'green:one']);
  assert.deepEqual(keys(filter(items, preferences, '', true)), ['red:one']);
  assert.equal(filter(items, { ...preferences, flows: ['in_curs'] }, '', true).length, 0);
  assert.equal(filter(items, { ...preferences, ignored: [] }, '').length, 3);
  assert.equal(JSON.stringify(items), snapshot);
});
test('search still matches material, code, supplier and originating order with filters', () => {
  for (const query of [' forex ', 'FX5', 'ALPHA', '100']) assert.deepEqual(keys(filter(items, defaults(), query)), ['red:one']);
  assert.deepEqual(keys(filter(items, defaults(), 'supplier')), ['yellow:one']);
  assert.deepEqual(keys(filter(items, defaults(), 'display')), ['green:one']);
});
test('saved preferences retain deselected colors, delivered option and ignored keys; malformed data is safe', () => {
  const selected = { flows: ['terminat'], ignoreDelivered: true, ignored: ['red:one'] };
  assert.equal(JSON.stringify(parse(JSON.stringify(selected))), JSON.stringify(selected));
  assert.equal(parse('{broken').flows.length, 3);
  assert.equal(parse(null).flows.length, 3);
  assert.equal(parse('{"flows":[],"ignored":[null,2,"red:one","red:one"]}').flows.length, 0);
  assert.deepEqual(Array.from(parse('{"ignored":[null,2,"red:one","red:one"]}').ignored), ['red:one']);
});
