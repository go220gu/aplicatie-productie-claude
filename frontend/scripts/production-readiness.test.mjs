import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/productionReadiness.ts', import.meta.url), 'utf8');
const testModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, { exports: testModule.exports, module: testModule, require: () => { throw Error('Read-only model must not import runtime services'); } });
const { supplyEvidence, estimateEvidence, machineProblemKeys, loadReadinessEvidence } = testModule.exports;
const plain = value => JSON.parse(JSON.stringify(value));

test('Procurement distinguishes ordered, declared stock and incomplete requirements', () => {
  assert.deepEqual(plain(supplyEvidence([
    { nume: 'Forex', cantitate: 2, status: 'comandat' },
    { nume: 'Hips', cantitate: '1,5', status: 'stoc' },
    { nume: 'Profile', cantitate: null }, { nume: 'Folie', cantitate: 0, status: 'unexpected' }, {},
  ])), { total: 4, stock: 1, ordered: 1, unplaced: 2, incomplete: 2 });
  assert.equal(supplyEvidence('').total, 0);
  assert.equal(supplyEvidence(null).total, 0);
  assert.throws(() => supplyEvidence('{broken'));
  assert.throws(() => supplyEvidence({ nume: 'not an array' }));
});

test('Only selected versions for this order contribute; conflicting selections are surfaced', () => {
  const evidence = estimateEvidence([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [
    { articol_id: 'a', selectata: true, json_materiale: [{ nume: 'PVC', cantitate_necesara: 2 }], json_ambalare: JSON.stringify([{ nume: 'Folie', cantitate_necesara: null }]) },
    { articol_id: 'a', selectata: false, json_materiale: [{ nume: 'Unused', cantitate_necesara: 999 }] },
    { articol_id: 'other-order', selectata: true, json_materiale: [{ nume: 'Foreign', cantitate_necesara: 999 }] },
    { articol_id: 'b', selectata: true }, { articol_id: 'b', selectata: true },
  ]);
  assert.deepEqual(plain(evidence), { articles: 3, selectedArticles: 1, materials: 1, packaging: 1, incomplete: 1, ambiguous: 1 });
});

test('Operator problem flags include the toggle even when an operation is completed', () => {
  assert.deepEqual(plain(machineProblemKeys({ CNC: { status: 'finished', problem_active: true }, Print: { status: 'problem' }, Laser: { status: 'running' }, metadata: 'ignore' })), ['CNC', 'Print']);
  assert.deepEqual(plain(machineProblemKeys(null)), []);
});

function fake(fail = '') {
  const reads = [];
  const client = { filter: (filter, values) => { assert.equal(values.id, 'order'); return filter; }, collection: name => ({
    getOne: async (id, options) => { reads.push({ name, id, options }); if (name === fail) throw Error('fixture failure'); return { necesar_aprovizionare: [{ nume: 'Material', cantitate: 1, status: 'comandat' }] }; },
    getFullList: async options => {
      reads.push({ name, options }); if (name === fail) throw Error('fixture failure');
      return name === 'estimari_articole' ? [{ id: 'a' }] : name === 'estimari' ? [{ articol_id: 'a', selectata: true, json_materiale: [{ nume: 'PVC', cantitate_necesara: 1 }] }] : [{ id: 'issue', title: 'Missing file' }];
    },
  }) };
  return { client, reads };
}
test('Load is read-only, order scoped and uses explicit selected-version filtering', async () => {
  const { client, reads } = fake(); const evidence = await loadReadinessEvidence(client, 'order');
  assert.equal(evidence.supplies.ordered, 1); assert.equal(evidence.estimates.materials, 1); assert.equal(evidence.issues[0].id, 'issue'); assert.deepEqual(plain(evidence.errors), {});
  assert.equal(reads.length, 4);
  assert.equal(reads.find(read => read.name === 'estimari').options.filter, 'articol_id.comanda_id={:id} && selectata=true');
  assert.equal(reads.find(read => read.name === 'workflow_issues').options.filter, 'order_ref={:id} && state!="resolved"');
});
test('Denied or failed reads stay unknown while other evidence remains available', async () => {
  for (const [collection, key] of [['comenzi', 'supplies'], ['estimari', 'estimates'], ['workflow_issues', 'issues']]) {
    const { client } = fake(collection); const evidence = await loadReadinessEvidence(client, 'order');
    assert.equal(evidence[key], null); assert(evidence.errors[key]);
    for (const other of ['supplies', 'estimates', 'issues'].filter(item => item !== key)) assert.notEqual(evidence[other], null);
  }
});
