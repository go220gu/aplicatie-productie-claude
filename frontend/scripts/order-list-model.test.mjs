import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../lib/orderListModel.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { pageEstimateFilter, dropIndices, orderSortValue, orderCopyPatch, procurementPreviewRows } =
  await import('data:text/javascript,' + encodeURIComponent(outputText));

test('dragging a row or tab outside its list or over a removed item has no destination', () => {
  const rows = [{ id: 'a' }, { id: 'b' }];
  assert.equal(dropIndices(rows, 'a', undefined), null);
  assert.equal(dropIndices(rows, 'a', 'removed'), null);
  assert.equal(dropIndices(rows, 'removed', 'b'), null);
  assert.equal(dropIndices(rows, 'a', 'a'), null);
  assert.deepEqual(dropIndices(rows, 'b', 'a'), { from: 1, to: 0 });
});

test('dropping a field changes only the corresponding order property', () => {
  assert.deepEqual(orderCopyPatch('status', 'livrat'), { status: 'livrat' });
  assert.deepEqual(orderCopyPatch('utilaje', ['CNC']), { tags_utilaje: ['CNC'] });
  assert.deepEqual(orderCopyPatch('echipa', []), { tags_persoane: [] });
  const flux = { aprovizionare: 'in_curs', custom: 'oprit' };
  assert.deepEqual(orderCopyPatch('flux', flux), { status_flux: flux });
  assert.equal(orderCopyPatch('echipa', ['valid', 42]), null);
  assert.equal(orderCopyPatch('status', { status: 'livrat' }), null);
  assert.equal(orderCopyPatch('flux', ['oprit']), null);
  assert.equal(orderCopyPatch('other', []), null);
});

test('list sorting uses numeric iBee identifiers, agent names and optional delivery dates', () => {
  const order = { ibee_id: '0020', expand: { agent_vanzari_ref: { nume: 'Ana' } } };
  assert.equal(orderSortValue(order, 'agent'), 'Ana');
  assert.equal(orderSortValue({}, 'agent'), '');
  assert.equal(orderSortValue(order, 'ibee_id'), 20);
  assert.equal(orderSortValue({ ibee_id: 'ABC' }, 'ibee_id'), 'ABC');
  assert.equal(orderSortValue(order, 'livrata_la'), '');
  assert.equal(orderSortValue({ livrata_la: '2026-12-22' }, 'livrata_la'), '2026-12-22');
});

test('procurement preview accepts saved arrays and legacy JSON without losing valid rows', () => {
  const rows = [{ nume: 'PVC', status: 'stoc' }, null, { nume: 'Folie' }];
  const expected = [rows[0], { nume: 'Folie', status: 'necomandat' }];
  assert.deepEqual(procurementPreviewRows(rows), expected);
  assert.deepEqual(procurementPreviewRows(JSON.stringify(rows)), expected);
  assert.deepEqual(procurementPreviewRows('invalid'), []);
  assert.deepEqual(procurementPreviewRows({}), []);
});

test('procurement filters include just the distinct IDs on the current page',()=>{
  assert.equal(pageEstimateFilter([]),'');
  assert.equal(pageEstimateFilter(['a','b','a','']), 'articol_id.comanda_id="a" || articol_id.comanda_id="b"');
  assert.equal(pageEstimateFilter(Array.from({length:50},(_,i)=>'order'+i)).split(' || ').length,50);
});
