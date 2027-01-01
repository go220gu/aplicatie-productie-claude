import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import PocketBase from 'pocketbase';

function load(file, imports = {}) {
  const testModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: testModule, exports: testModule.exports, require: name => { assert(name in imports, name); return imports[name]; } });
  return testModule.exports;
}
const ui = load('lib/uiCustomization.ts'), search = load('lib/globalSearch.ts', { './cautare': load('lib/cautare.ts'), './uiCustomization': ui, './comercial': load('lib/comercial.ts') });
const plain = value => JSON.parse(JSON.stringify(value));
function fixture(fail = '') {
  const reads = [], rows = {
    comenzi: Array.from({ length: 15 }, (_, i) => ({ id: `order${i}`, client: 'Client', titlu: 'Lucrare lungă', ibee_id: 100 + i, status: 'in_lucru' })),
    clienti: Array.from({ length: 10 }, (_, i) => ({ id: `client${i}`, nume: 'Client' })),
    materiale: Array.from({ length: 10 }, (_, i) => ({ id: `material${i}`, nume: 'PVC', pret_unitar: 0, moneda: 'RON', unitate_masura: 'mp' })),
    workflow_statuses: [{ id: 'status', slug: 'in_lucru', nume: 'În lucru' }],
  };
  const pb = { filter: new PocketBase().filter, collection: name => ({
    getList: async (page, limit, options) => { reads.push({ name, page, limit, options }); if (fail === name) throw Error('offline'); return { items: rows[name] }; },
    getFullList: async options => { reads.push({ name, options }); if (fail === name) throw Error('offline'); return rows[name]; },
  }) };
  return { pb, reads };
}
test('pages use navigation catalog, permissions; matching accepts Romanian without accents', () => {
  const pages = search.searchPages(zone => zone === 'magazie' ? 'none' : 'view');
  assert(!pages.some(page => page.url === '/magazie'));
  assert(search.matchingPages(pages, 'cotatii').some(page => page.url === '/cotatii-rapide'));
});

test('search navigation follows personal sidebar order and visibility while retaining permissions', () => {
  const preferences = { order: ['calendar', 'clients', 'issues', 'warehouse', 'dashboard', 'calendar', 'unknown'], hidden: ['dashboard', 'clients'] };
  const pages = search.searchPages(zone => zone === 'magazie' ? 'none' : 'view', preferences);
  assert.equal(pages[0].url, '/calendar');
  for (const path of ['/', '/clienti', '/probleme', '/pontaj', '/magazie']) assert(!pages.some(page => page.url === path), path);
  assert.equal(new Set(pages.map(page => page.id)).size, pages.length);
  const reordered = search.searchPages(() => 'view', { order: ['deliveries', 'personalTasks', 'calendar'], hidden: [] });
  assert.deepEqual(plain(reordered.slice(0, 3).map(page => page.url)), ['/logistica', '/personal-tasks', '/calendar']);
  assert.equal(search.matchingPages(search.searchPages(() => 'view', { hidden: ['orders'], order: [] }), 'comenzi').length, 0);
});
test('all groups remain visible at independent limits, with order metadata and record-specific links', async () => {
  const f = fixture(), value = await search.searchRecords(f.pb, ' PVC ', { orders: true, clients: true, materials: true });
  assert.equal(value.results.length, 35); assert.deepEqual(plain(value.errors), []);
  const groups = search.groupedResults([...value.results, ...search.searchPages(() => 'view')]);
  assert.deepEqual(plain(groups.map(group => group.items.length)), [15, 10, 10, 15]);
  assert(search.searchPages(zone => zone === 'transport' ? 'view' : 'none').some(item => item.url === '/logistica'), 'Dreptul pe mașini ajunge pentru Logistică');
  const order = value.results[0]; assert.equal(order.number, '100'); assert.equal(order.status, 'În lucru'); assert.equal(order.subtitle, 'Client');
  assert.equal(value.results[15].url, '/clienti?client=client0');
  assert.equal(value.results[25].url, '/magazie?material=material0&section=data');
  assert.equal(value.results[25].subtitle, '0 RON/mp');
  assert(f.reads.every(row => row.options.requestKey === null));
});
test('restricted sources and empty queries perform no reads; one letter means „starts with”', async () => {
  const g = fixture(); await search.searchRecords(g.pb, 's', { orders: false, clients: true, materials: false }); assert.match(g.reads[0].options.filter, /nume \?~ 's%'.*nume \?~ 'ș%'.*nume \?~ 'Ș%'/);
  const f = fixture(); await search.searchRecords(f.pb, '  ', { orders: true, clients: true, materials: true });
  await search.searchRecords(f.pb, 'abcd', { orders: false, clients: false, materials: false }); assert.equal(f.reads.length, 0);
  await search.searchRecords(f.pb, 'abcd', { orders: false, clients: true, materials: false }); assert.deepEqual(f.reads.map(row => row.name), ['clienti']);
});
test('a failed source does not hide other categories or pretend the search was complete', async () => {
  const f = fixture('comenzi'), value = await search.searchRecords(f.pb, 'test', { orders: true, clients: true, materials: true });
  assert.equal(value.results.length, 20); assert.deepEqual(plain(value.errors), ['comanda']);
  const statuses = fixture('workflow_statuses'), fallback = await search.searchRecords(statuses.pb, 'test', { orders: true, clients: false, materials: false });
  assert.equal(fallback.results[0].status, 'in lucru'); assert.deepEqual(plain(fallback.errors), ['comanda']);
});
test('user input uses SDK escaping and cancellation does not affect other app requests', async () => {
  const f = fixture(), controller = new AbortController(), term = '" || status != "anulata';
  await search.searchRecords(f.pb, term, { orders: true, clients: true, materials: true }, controller.signal);
  const real = new PocketBase();
  for (const read of f.reads) assert.equal(read.options.signal, controller.signal);
  assert.equal(f.reads.find(row => row.name === 'clienti').options.filter, real.filter('nume ?~ {:term}', { term }));
  assert.equal(f.reads.find(row => row.name === 'comenzi').limit, 15);
});
