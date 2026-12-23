import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file, imports = {}) {
  const testModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: testModule, exports: testModule.exports, crypto: globalThis.crypto, require: name => { assert(name in imports, name); return imports[name]; } });
  return testModule.exports;
}
const formats = load('lib/magazieFormate.ts'), warehouse = load('lib/warehouseSaving.ts', { './magazieFormate': formats });
const paths = load('lib/serverFolderPath.ts');
const actions = load('lib/searchQuickActions.ts', { './warehouseSaving': warehouse, './serverFolderPath': paths });
const plain = value => JSON.parse(JSON.stringify(value));
function fixture() {
  const db = { comenzi: new Map(), materiale: new Map(), formate: new Map() }, writes = [];
  let failDelete = false, loseCreate = false;
  const pb = { collection: name => ({
    getOne: async id => { const row = db[name].get(id); if (!row) throw Object.assign(Error('Not found'), { status: 404 }); return structuredClone(row); },
    update: async (id, payload) => { writes.push({ name, id, payload: plain(payload), method: 'update' }); Object.assign(db[name].get(id), structuredClone(payload)); return structuredClone(db[name].get(id)); },
    create: async payload => { db[name].set(payload.id, structuredClone(payload)); writes.push({ name, payload: plain(payload), method: 'create' }); if (loseCreate) { loseCreate = false; throw Error('Lost reply'); } return structuredClone(payload); },
    delete: async id => { if (failDelete) { failDelete = false; throw Error('Delete failed'); } writes.push({ name, id, method: 'delete' }); db[name].delete(id); return true; },
  }) };
  return { db, pb, writes, failDelete: () => { failDelete = true; }, loseCreate: () => { loseCreate = true; } };
}
test('order status retains delivered behavior; deadline and files update only requested fields', async () => {
  const f = fixture(); f.db.comenzi.set('o', { id: 'o', status: 'in_lucru', in_productie: true, termen_limita: '2026-11-10 15:00:00Z', tip_deadline: 'fix', manual_path: 'keep', custom: 'keep' });
  await actions.saveQuickFields(f.pb, 'o', 'status', { status: 'livrat' }, { status: 'in_lucru' }, true);
  assert.equal(f.db.comenzi.get('o').in_productie, false);
  await actions.saveQuickFields(f.pb, 'o', 'deadline', { date: '2026-11-10', type: 'estimat' }, { date: '2026-11-10', type: 'fix' }, true);
  assert.equal(f.db.comenzi.get('o').termen_limita, '2026-11-10 15:00:00Z');
  await actions.saveQuickFields(f.pb, 'o', 'files', { production: 'keep', print: '"X:\\Print"' }, { production: 'keep', print: '' }, true);
  assert.deepEqual(f.writes.at(-1).payload, { path_nas_print: 'X:\\Print' }); assert.equal(f.db.comenzi.get('o').custom, 'keep');
});
test('flux edits merge with fresh remote keys rather than overwriting concurrent changes', async () => {
  const f = fixture(); f.db.comenzi.set('o', { id: 'o', status_flux: { custom: 'keep', dtp: 'terminat', proiectare: 'in_curs' } });
  const baseline = { aprobare_grafica: 'nepornit', proiectare: 'nepornit', dtp: 'nepornit', aprovizionare: 'nepornit' };
  await actions.saveQuickFields(f.pb, 'o', 'flux', { ...baseline, aprobare_grafica: 'terminat' }, baseline, true);
  assert.deepEqual(plain(f.db.comenzi.get('o').status_flux), { custom: 'keep', dtp: 'terminat', proiectare: 'in_curs', aprobare_grafica: 'terminat' });
});
test('material unit changes never convert numeric stock, price or format factors', async () => {
  const f = fixture(); f.db.materiale.set('m', { id: 'm', unitate_masura: 'mp', pret_unitar: 20, stoc_curent: 15, formate_suportate: ['shared'] });
  await actions.saveQuickFields(f.pb, 'm', 'unit', { unit: 'ml' }, { unit: 'mp' }, true);
  assert.deepEqual(f.writes[0].payload, { unitate_masura: 'ml' });
  await actions.saveQuickFields(f.pb, 'm', 'price', { price: '12,5', currency: 'RON' }, {}, true);
  assert.equal(f.db.materiale.get('m').pret_unitar, 12.5); assert.equal(f.db.materiale.get('m').stoc_curent, 15); assert.deepEqual(f.db.materiale.get('m').formate_suportate, ['shared']);
});
test('invalid values and read-only operations cannot write', async () => {
  const f = fixture(); f.db.comenzi.set('o', { id: 'o' }); f.db.materiale.set('m', { id: 'm' });
  for (const [id, section, draft] of [['o', 'deadline', { date: '2026-02-30', type: 'fix' }], ['m', 'price', { price: '-1', currency: 'EUR' }], ['m', 'price', { price: '', currency: 'EUR' }], ['o', 'status', { status: '' }]]) await assert.rejects(actions.saveQuickFields(f.pb, id, section, draft, {}, true));
  await assert.rejects(actions.saveQuickFields(f.pb, 'o', 'status', { status: 'livrat' }, {}, false));
  await assert.rejects(actions.saveQuickFormats(f.pb, 'm', [], {}, false)); assert.equal(f.writes.length, 0);
});
test('format create recovery and partial-delete retry preserve stock and avoid duplicate creation', async () => {
  const f = fixture(), progress = {}; f.db.formate.set('old', { id: 'old', nume: 'Old', material_id: 'm', factor_conversie: 2, stoc: 7 });
  const rows = [{ id: 'new', nume: '1000x2000', factor: '2', existing: false, removed: false }, { id: 'old', existing: true, removed: true }];
  f.loseCreate(); f.failDelete(); await assert.rejects(actions.saveQuickFormats(f.pb, 'm', rows, progress, true));
  assert.equal(f.writes.filter(row => row.method === 'create').length, 1); assert.equal(f.db.formate.get('old').stoc, 7);
  rows[0].factor = '3'; await actions.saveQuickFormats(f.pb, 'm', rows, progress, true);
  assert.equal(f.writes.filter(row => row.method === 'create').length, 1); assert.equal(f.db.formate.get(progress.new.id).factor_conversie, 3); assert.equal(f.db.formate.get(progress.new.id).stoc, 0); assert(!f.db.formate.has('old'));
});
test('format deletion rejects shared or foreign material records', async () => {
  const f = fixture(); f.db.formate.set('shared', { id: 'shared', nume: 'Catalog', material_id: '' });
  await assert.rejects(actions.saveQuickFormats(f.pb, 'm', [{ id: 'shared', existing: true, removed: true }], {}, true)); assert.equal(f.writes.length, 0);
});
