import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../lib/transportProgram.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { entriesForDay, expandDeliveryOrders } = await import('data:text/javascript,' + encodeURIComponent(outputText));

test('daily stops use the recorded date and keep the original schedule intact', () => {
  const entries = [
    { id: 'later', data: '2026-12-22 23:00:00.000Z', ordine: 2 },
    { id: 'other', data: '2026-12-23', ordine: 1 },
    { id: 'first', data: '2026-12-22', ordine: 0 },
    { id: 'second', data: '2026-12-22T00:00:00Z', ordine: 1 },
  ];
  assert.deepEqual(entriesForDay(entries, '2026-12-22').map(e => e.id), ['first', 'second', 'later']);
  assert.equal(entries[0].id, 'later');
  assert.deepEqual(entriesForDay(entries, '2026-12-24'), []);
});

test('expanded orders are reused and repeated stops need only one lookup', async () => {
  const order = { id: 'known', client: 'Client A' };
  const entries = [
    { id: 'a', comanda_id: 'known' },
    { id: 'b', comanda_id: 'known', expand: { comanda_id: order } },
    { id: 'c', comanda_id: 'missing' },
    { id: 'd', comanda_id: 'missing' },
    { id: 'e', titlu: 'Stop without an order' },
  ];
  const calls = [];
  const result = await expandDeliveryOrders(entries, async id => {
    calls.push(id);
    return { id };
  });
  assert.deepEqual(calls, ['missing']);
  assert.equal(result[0].expand.comanda_id, order);
  assert.equal(result[1], entries[1]);
  assert.equal(result[2].expand.comanda_id.id, 'missing');
  assert.equal(result[3].expand.comanda_id, result[2].expand.comanda_id);
  assert.equal(result[4], entries[4]);
  assert.equal(entries[0].expand, undefined);
});

test('an inaccessible order leaves its stop visible and does not block other orders', async () => {
  const entries = [{ id: 'a', comanda_id: 'hidden' }, { id: 'b', comanda_id: 'visible' }];
  const result = await expandDeliveryOrders(entries, async id => {
    if (id === 'hidden') throw new Error('Unavailable');
    return { id };
  });
  assert.equal(result[0], entries[0]);
  assert.equal(result[1].expand.comanda_id.id, 'visible');
});

