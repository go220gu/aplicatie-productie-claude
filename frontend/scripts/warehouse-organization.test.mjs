import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const root = new URL('../', import.meta.url);
function load(file, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file, root), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto });
  return exports;
}
const saving = load('lib/warehouseSaving.ts', { './magazieFormate': load('lib/magazieFormate.ts') });
const tools = load('lib/warehouseOrganization.ts', { './warehouseSaving': saving });
const categories = [{ id: 'root', nume: 'Plăci' }, { id: 'child', nume: 'PVC', parent_id: 'root' }, { id: 'leaf', nume: 'Alb', parent_id: 'child' }, { id: 'other', nume: 'Role' }];
test('category branches include descendants without unrelated materials', () => {
  assert.deepEqual([...tools.categoryBranch(categories, 'root')].sort(), ['child', 'leaf', 'root']);
  assert.equal(tools.categoryPath(categories, 'leaf'), 'Plăci / PVC / Alb');
  assert.deepEqual(tools.categoryTree(categories).map(category => category.id).join(','), 'root,child,leaf,other');
});
test('orphaned categories and legacy cycles remain visible and terminate', () => {
  const input = [{ id: 'a', nume: 'A', parent_id: 'b' }, { id: 'b', nume: 'B', parent_id: 'a' }, { id: 'c', nume: 'C', parent_id: 'missing' }];
  assert.equal(tools.categoryTree(input).length, 3);
  assert.equal(tools.categoryBranch(input, 'a').size, 2);
  assert.equal(input[0].parent_id, 'b');
});
test('nested categories keep children attached to their parent and never become root siblings', () => {
  const forest = tools.categoryForest(categories);
  assert.equal(forest.length, 2);
  assert.equal(forest[0].id, 'root');
  assert.equal(forest[0].children.length, 1);
  assert.equal(forest[0].children[0].id, 'child');
  assert.equal(forest[0].children[0].children[0].id, 'leaf');
  assert.equal(forest[1].id, 'other');
  assert.equal(forest[1].children.length, 0);
});
test('building a nested tree from broken legacy parent links never duplicates or loops', () => {
  const forest = tools.categoryForest([{ id: 'a', nume: 'A', parent_id: 'b' }, { id: 'b', nume: 'B', parent_id: 'a' }, { id: 'c', nume: 'C', parent_id: 'missing' }]);
  const ids = [], visit = node => { ids.push(node.id); node.children.forEach(visit); };
  forest.forEach(visit);
  assert.equal(ids.length, 3); assert.equal(new Set(ids).size, 3);
});
function fixture() {
  const data = { materiale: new Map([['source', { id: 'source', nume: 'Forex', cod_produs: 'FX-5', categorie_id: 'root', stoc_curent: 25, pret_unitar: 10, moneda: 'EUR', unitate_masura: 'mp', imagine: 'old.jpg', formate_suportate: ['own', 'template'] }]]), formate: new Map([['own', { id: 'own', nume: '1000x2000', material_id: 'source', stoc: 8, factor_conversie: 2, pret_unitar: 20 }]]), material_stock_alerts: new Map([['alarm', { id: 'alarm', material_id: 'source' }]]) };
  let failFormat = false, failBatch = false, loseBatch = false, deny = false; const writes = [];
  const pb = { filter: (filter, values) => filter.replace('{:id}', JSON.stringify(values.id)), collection: name => ({
    getOne: async id => { if (deny) throw { status: 403 }; if (!data[name].has(id)) throw { status: 404 }; return { ...data[name].get(id) }; },
    getFullList: async options => { if (deny) throw { status: 403 }; const id = options.filter.match(/="([^"]+)"/)[1]; return [...data[name].values()].filter(row => row.material_id === id).map(row => ({ ...row })); },
    create: async payload => { if (failFormat && name === 'formate') { failFormat = false; throw Error('Format failed'); } assert(!data[name].has(payload.id)); data[name].set(payload.id, { ...payload }); writes.push([name, payload]); return payload; },
    update: async (id, payload) => { const next = { ...data[name].get(id), ...payload }; data[name].set(id, next); writes.push([name, payload]); return next; },
  }), createBatch: () => { const operations = []; return { collection: name => ({ delete: id => operations.push([name, id]) }), send: async () => { if (failBatch) throw Error('Batch failed'); for (const [name, id] of operations) data[name].delete(id); if (loseBatch) throw Error('Lost reply'); } }; } };
  return { pb, data, writes, failFormat: () => { failFormat = true; }, failBatch: () => { failBatch = true; }, loseBatch: () => { loseBatch = true; }, deny: () => { deny = true; } };
}
test('copies preserve code, price and formats with zero stock and no alerts or movements', async () => {
  const f = fixture(), progress = { created: {} };
  const id = await tools.copyWarehouseMaterial(f.pb, 'source', 'other', progress);
  const copy = f.data.materiale.get(id), format = [...f.data.formate.values()].find(row => row.material_id === id);
  assert.equal(copy.nume, 'Forex (copie)'); assert.equal(copy.cod_produs, 'FX-5'); assert.equal(copy.categorie_id, 'other'); assert.equal(copy.stoc_curent, 0); assert.equal(copy.pret_unitar, 10);
  assert.equal(format.stoc, 0); assert.equal(format.factor_conversie, 2); assert.equal(format.pret_unitar, 20);
  assert.equal(copy.formate_suportate[0], format.id); assert.equal(copy.formate_suportate[1], 'template'); assert(!copy.imagine);
  assert.equal(f.data.materiale.get('source').stoc_curent, 25); assert.equal(f.data.material_stock_alerts.size, 1);
});
test('partial copy retries continue with the same material and frozen source data', async () => {
  const f = fixture(), progress = { created: {} }; f.failFormat();
  await assert.rejects(tools.copyWarehouseMaterial(f.pb, 'source', 'other', progress));
  assert.equal(f.data.materiale.size, 2);
  await assert.rejects(tools.copyWarehouseMaterial(f.pb, 'source', 'root', progress), /aceeași categorie/);
  f.data.materiale.get('source').pret_unitar = 99;
  const id = await tools.copyWarehouseMaterial(f.pb, 'source', 'other', progress);
  assert.equal(f.data.materiale.size, 2); assert.equal(f.data.formate.size, 2); assert.equal(f.data.materiale.get(id).pret_unitar, 10);
});
test('failed source reads cannot create a blind copy', async () => { const f = fixture(); f.deny(); await assert.rejects(tools.copyWarehouseMaterial(f.pb, 'source', 'other', { created: {} })); assert.equal(f.writes.length, 0); });
test('batch deletion keeps formats and alerts when the transaction fails', async () => { const f = fixture(); f.failBatch(); await assert.rejects(tools.deleteWarehouseMaterial(f.pb, 'source')); assert.equal(f.data.materiale.size, 1); assert.equal(f.data.formate.size, 1); assert.equal(f.data.material_stock_alerts.size, 1); });
test('successful deletion removes the selected material and its formats and alerts', async () => { const f = fixture(); await tools.deleteWarehouseMaterial(f.pb, 'source'); for (const records of Object.values(f.data)) assert.equal(records.size, 0); });
test('a lost batch reply is recovered by confirming the material was deleted', async () => { const f = fixture(); f.loseBatch(); await tools.deleteWarehouseMaterial(f.pb, 'source'); assert.equal(f.data.materiale.size, 0); });
test('warehouse creation stores an optional product code and preserves old drafts without it', async () => {
  const f = fixture(); const draft = { name: 'Material nou', productCode: ' COD-42 ', categoryId: 'root', price: '12', unit: 'buc', formats: [], supported: [] };
  const id = await saving.saveWarehouseMaterialDraft(f.pb, draft, {}); assert.equal(f.data.materiale.get(id).cod_produs, 'COD-42');
});
test('procurement change tracking detects codes and notes while keeping legacy fingerprints unchanged', () => {
  const { fingerprintNecesar } = load('lib/aprovizionareChanges.ts', { '@/lib/pocketbase': { default: {} }, '@/lib/notifications': {}, '@/app/comenzi/[id]/estimari/TabAprovizionare': { normalizeNecesarAprovizionare: value => value } });
  const row = { id: 'row', nume: 'Forex', cantitate: 1, format: '', status: 'necomandat' };
  const baseline = fingerprintNecesar([row]);
  assert.equal(baseline, JSON.stringify([{ n: 'forex', f: '', c: 1, p: 0, s: 'necomandat', e: '' }]));
  assert.equal(fingerprintNecesar([{ ...row, cod_produs: '', observatii: '' }]), baseline);
  assert.notEqual(fingerprintNecesar([{ ...row, cod_produs: 'FX-5' }]), baseline);
  assert.notEqual(fingerprintNecesar([{ ...row, observatii: 'Prima linie\nA doua linie' }]), baseline);
});
