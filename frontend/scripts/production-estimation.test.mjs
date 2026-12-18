import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file, imports = {}) {
  const compiledModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error });
  return compiledModule.exports;
}
const source = load('lib/quickQuoteSources.ts'), model = load('lib/standardProducts.ts');
const quick = load('lib/quickQuotes.ts', { './standardProducts': model, './quickQuoteSources': source });
const construction = load('lib/quickQuoteConstruction.ts', { './quickQuotes': quick }), rules = load('lib/quickQuoteRules.ts', { './quickQuotes': quick }), pricing = load('lib/processPricing.ts');
const materials = load('lib/materialCreation.ts', { './quickQuotes': quick });
const catalog = { materials: [{ id: 'pvc', nume: 'PVC expandat 5 mm', unitate_masura: 'mp', pret_unitar: 10, moneda: 'EUR' }], formats: [{ id: 'sheet', material_id: 'pvc', nume: '2050 x 3050 mm', factor_conversie: 6.2525 }], processes: [{ id: 'uv', nume: 'Print UV', um: 'mp', pret_implicit: 8, moneda: 'EUR' }], processCurrency: 'EUR' };
const proposal = () => ({ reply: 'Estimare.', assumptions: [], client: '', description: 'Două cuburi', items: [{ id: 'cube', name: 'Cuburi Forex 5 mm', description: '2 cuburi 500 x 500 x 500 mm', quantity: 2, unit: 'buc', rows: [{ id: 'faces', kind: 'materiale', catalogId: 'pvc', name: 'PVC expandat 5 mm', formatId: 'sheet', quantity: 2, unit: 'buc', layout: null }] }] });
const options = { ignoreWarehouse: false, reselectFormats: false, marginPercent: 15 };
test('two 500 mm closed cubes use twelve faces and one 2050 x 3050 sheet, including a 15% reserve', () => {
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi din Forex 5mm de 500 x 500 x 500 h', quick.EMPTY_QUICK_DRAFT, catalog, options);
  const hydrated = quick.hydrateProposal(corrected, catalog).draft, row = hydrated.items[0].rows[0];
  assert.equal(row.layout.piecesPerProduct, 6); assert.equal(row.quantity, 1);
  const fit = quick.rectangleLayout(row.layout, 2); assert.equal(fit.totalPieces, 12); assert.equal(fit.perSheet, 24);
  const withReserve = rules.applyQuoteMargins(hydrated, { ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 });
  assert.equal(withReserve.items[0].rows[0].quantity, 1); assert.equal(withReserve.items[0].rows[0].estimateMargin.basis, 'pieces');
  assert.equal(quick.quickItemErrors(withReserve.items[0]).length, 0); assert(corrected.assumptions[0].includes('3 mp net'));
  assert.equal(rules.applyQuoteMargins(quick.restoreQuickDraft(JSON.parse(JSON.stringify(withReserve))), { ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 }).items[0].rows[0].quantity, 1);
});
test('open cubes, units and ambiguous different products are handled without double multiplication', () => {
  assert.equal(construction.cubeTakeoff('2 cuburi fără capac 50 x 50 x 50 cm').faces, 5);
  assert.equal(construction.cubeTakeoff('2 cuburi 0.5 x 0.5 x 0.5 m').side, 500);
  assert.equal(construction.cubeTakeoff('2 cuburi 500 x 600 x 500 mm'), null);
  assert.equal(construction.cubeTakeoff('2 cuburi 500 x 500 x 500 mm și 3 cuburi 700 x 700 x 700 mm'), null);
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi fără capac 500 x 500 x 500 mm', quick.EMPTY_QUICK_DRAFT, catalog, { ...options, ignoreWarehouse: true });
  assert.equal(corrected.items[0].rows[0].unit, 'mp'); assert.equal(corrected.items[0].rows[0].quantity, 2.5); assert.equal(corrected.items[0].rows[0].formatId, null);
});
test('format selection compares whole-lot costs and respects a manually locked format', () => {
  const extra = { ...catalog, formats: [...catalog.formats, { id: 'half', material_id: 'pvc', nume: '1500 x 2000 mm', factor_conversie: 3 }] };
  const noReserve = { ...options, marginPercent: 0 };
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', quick.EMPTY_QUICK_DRAFT, extra, noReserve);
  assert.equal(corrected.items[0].rows[0].formatId, 'half');
  const previous = quick.hydrateProposal(proposal(), extra).draft; previous.items[0].rows[0].manualFields = ['source'];
  assert.equal(construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', previous, extra, noReserve).items[0].rows[0].formatId, 'sheet');
  assert.equal(construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', previous, extra, { ...noReserve, reselectFormats: true }).items[0].rows[0].formatId, 'half');
});
test('legacy reserves rounded at sheet level are migrated to reserve on components during review', () => {
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', quick.EMPTY_QUICK_DRAFT, catalog, options), draft = quick.hydrateProposal(corrected, catalog).draft;
  draft.items[0].rows[0].quantity = 2; draft.items[0].rows[0].estimateMargin = { base: 1, percent: 15 };
  const result = rules.applyQuoteMargins(quick.restoreQuickDraft(JSON.parse(JSON.stringify(draft))), { ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 });
  assert.equal(result.items[0].rows[0].quantity, 1);
});

test('quantity completion retains the net geometry before applying reserve to a newly linked material', () => {
  const previous = quick.hydrateProposal(proposal(), catalog).draft;
  previous.items[0].rows[0].quantity = null;
  previous.items[0].rows[0].manualFields = ['source'];
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', previous, catalog, options);
  const completed = quick.applyQuickQuantity(previous, quick.hydrateProposal(corrected, catalog).draft, { itemId: 'cube', rowId: 'faces' });
  const result = rules.applyQuoteMargins(completed, { ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 });
  assert.equal(result.items[0].rows[0].quantity, 1);
  assert.equal(result.items[0].rows[0].layout.piecesPerProduct, 6);
});

test('review recovers cube geometry from the saved description when the prompt only requests recalculation', () => {
  const previous = quick.hydrateProposal(proposal(), catalog).draft;
  previous.items[0].name = 'Display Forex';
  const raw = proposal(); raw.items[0].name = 'Display Forex';
  const corrected = construction.correctCubeProposal(raw, 'Reanalizeaza lista', previous, catalog, options);
  const result = rules.applyQuoteMargins(quick.hydrateProposal(corrected, catalog).draft, { ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 });
  assert.equal(result.items[0].rows[0].quantity, 1);
});
test('process defaults preserve other application settings and detect ignored currency saves', async () => {
  let record = { id: 'settings', comenzi_defaults: { nas: 'keep', shortcuts: { back: 'Escape' }, processPricing: { currency: 'RON', other: true } } };
  const pb = { collection: name => { assert.equal(name, 'app_settings'); return { getList: async () => ({ items: [record] }), update: async (_id, data) => { record = { ...record, ...data }; return record; } }; } };
  await pricing.saveProcessCurrency(pb, 'EUR'); assert.equal(await pricing.loadProcessCurrency(pb), 'EUR');
  assert.equal(record.comenzi_defaults.nas, 'keep'); assert.equal(record.comenzi_defaults.shortcuts.back, 'Escape'); assert.equal(record.comenzi_defaults.processPricing.other, true);
  const ignored = { collection: () => ({ getList: async () => ({ items: [{ id: 'settings', comenzi_defaults: {} }] }), update: async () => ({ comenzi_defaults: {} }) }) };
  await assert.rejects(pricing.saveProcessCurrency(ignored, 'EUR'), /nu a fost reținută/);
});
test('process updates whitelist fields and EUR tariffs are not interpreted as RON', () => {
  const payload = pricing.processSavePayload({ id: 'never-write', nume: ' Print UV ', um: 'mp', pret_implicit: 8, utilaj_asociat: '', created: 'never-write', expand: {} });
  assert.equal(payload.nume, 'Print UV'); assert(!('id' in payload)); assert(!('created' in payload)); assert(!('expand' in payload));
  assert.throws(() => pricing.processSavePayload({ nume: '', um: 'mp', pret_implicit: 8, utilaj_asociat: '' }));
  assert.throws(() => pricing.processSavePayload({ nume: 'UV', um: 'mp', pret_implicit: NaN, utilaj_asociat: '' }));
  const row = quick.rowFromCatalog({ ...quick.newQuickRow('procese'), catalogId: 'uv', quantity: 2 }, catalog);
  assert.equal(row.currency, 'EUR'); assert.equal(row.price, 8); assert.equal(row.price * row.quantity, 16);
});

const materialInput = () => ({ name: 'Polistiren rigid 8 mm', categoryId: 'rigide', unit: 'mp', price: 12.5, currency: 'EUR', formats: [{ key: 'sheet', name: '2050 x 3050 mm', factor: null }] });
test('classic material form validates every format before writing and derives area without rounding', () => {
  const validated = materials.validateMaterialCreation(materialInput());
  assert.equal(validated.formats[0].factor, 6.2525);
  assert.throws(() => materials.validateMaterialCreation({ ...materialInput(), formats: [{ key: 'a', name: '2050 x 3050 mm', factor: 1 }] }), /Factorul/);
  assert.throws(() => materials.validateMaterialCreation({ ...materialInput(), formats: [{ key: 'a', name: '2050 x 3050 mm', factor: null }, { key: 'b', name: '3050 x 2050 mm', factor: null }] }), /duplicate/);
  assert.throws(() => materials.validateMaterialCreation({ ...materialInput(), price: -5 }));
  assert.throws(() => materials.validateMaterialCreation({ ...materialInput(), formats: [{ key: 'a', name: '', factor: 1 }] }));
});
test('material creation retains category, unit price, currency, formats and resumes after a partial failure', async () => {
  const writes = [], progress = { formats: {} }; let fail = true;
  const input = { ...materialInput(), formats: [...materialInput().formats, { key: 'half', name: '1000 x 2000 mm', factor: null }] };
  const pb = { collection: name => ({ getFullList: async () => [], create: async data => {
    if (name === 'formate' && data.nume.startsWith('1000') && fail) { fail = false; throw new Error('Simulated network failure'); }
    writes.push({ name, data }); return { id: 'id' + writes.length, ...data };
  }, update: async (id, data) => { writes.push({ name, id, data }); return { id, ...data }; } }) };
  await assert.rejects(materials.createWarehouseMaterial(pb, input, progress), /Simulated/);
  assert(progress.material); assert(progress.formats.sheet); assert(!progress.complete);
  const result = await materials.createWarehouseMaterial(pb, input, progress);
  assert.equal(writes.filter(write => write.name === 'materiale' && !write.id).length, 1);
  assert.equal(writes.filter(write => write.name === 'formate').length, 2);
  assert.equal(result.material.categorie_id, 'rigide'); assert.equal(result.material.pret_unitar, 12.5); assert.equal(result.material.moneda, 'EUR');
  assert.equal(result.formats[0].factor_conversie, 6.2525); assert.equal(result.formats[1].factor_conversie, 2);
  assert.equal(writes.at(-1).data.formate_suportate.length, 2);
  const count = writes.length; await materials.createWarehouseMaterial(pb, input, progress); assert.equal(writes.length, count);
});
test('fresh duplicate verification blocks exact aliases and requires confirmation for similar materials', async () => {
  let writes = 0;
  const pb = { collection: () => ({ getFullList: async () => [{ id: 'old', nume: 'Polistiren rigid 8mm' }], create: async data => { writes++; return { id: 'new', ...data }; } }) };
  await assert.rejects(materials.createWarehouseMaterial(pb, { ...materialInput(), formats: [] }, { formats: {} }, true), error => error.exact === true);
  await assert.rejects(materials.createWarehouseMaterial(pb, { ...materialInput(), name: 'Polistiren rigid 10 mm', formats: [] }, { formats: {} }), error => error.exact === false);
  assert.equal(writes, 0);
  await materials.createWarehouseMaterial(pb, { ...materialInput(), name: 'Polistiren rigid 10 mm', formats: [] }, { formats: {} }, true);
  assert.equal(writes, 1);
});

test('custom construction rules are retained by the deterministic take-off instead of forcing closed cubes', () => {
  const corrected = construction.correctCubeProposal(proposal(), '2 cuburi 500 x 500 x 500 mm', quick.EMPTY_QUICK_DRAFT, catalog, { ...options, customRules: ['Cuburile se execută fără capac.'] });
  assert.equal(corrected.items[0].rows[0].layout.piecesPerProduct, 5);
  assert(corrected.assumptions.at(-1).includes('2.5 mp net'));
});
