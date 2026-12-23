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

test('a late route response cannot replace a newer route or its travel times', () => {
  const pending = [], rendered = [], published = [];
  const maps = {
    Map: class {},
    TravelMode: { DRIVING: 'DRIVING' },
    DirectionsService: class {
      route(request, callback) { pending.push({ request, callback }); }
    },
    DirectionsRenderer: class {
      setDirections(result) { rendered.push(result); }
    },
  };
  const effects = [];
  const react = {
    useRef: () => ({ current: null }),
    useState: initial => [initial === false ? true : initial, () => {}],
    useEffect: effect => effects.push(effect),
  };
  const exports = {};
  const file = new URL('../components/TransportMap.tsx', import.meta.url);
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(compiled.outputText, {
    exports, window: { google: { maps } }, process: { env: { NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: 'fixture' } },
    require(name) {
      if (name === 'react') return react;
      assert.equal(name, 'react/jsx-runtime');
      return { jsx: (_tag, props) => props };
    },
  });
  const draw = addresses => {
    const element = exports.MapRoute({ addresses, onRouteResult: result => published.push(result) });
    element.ref.current = {};
    return effects.pop()();
  };
  const cleanup = draw(['Depot', 'Old']);
  cleanup();
  const finish = draw(['Depot', ' ', ' New ']);
  assert.equal(pending[1].request.destination, 'New');
  const result = { routes: [{ legs: [{ distance: { value: 2500 }, duration: { value: 600 } }] }] };
  pending[1].callback(result, 'OK');
  pending[0].callback({ routes: [{ legs: [] }] }, 'OK');
  assert.deepEqual(rendered, [result]);
  assert.equal(published.length, 1);
  assert.equal(published[0].legs[0].to, 'New');
  assert.equal(published[0].durationText, '10 min');
  finish();
});
