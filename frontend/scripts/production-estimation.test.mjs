import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
function load(file, imports = {}) {
  const compiledModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error });
  return compiledModule.exports;
}
const { incadreaza } = await import('../lib/asistent/incadrare.ts');
const quick = load('lib/catalogMateriale.ts'), pricing = load('lib/processPricing.ts');
const materials = load('lib/materialCreation.ts', { './catalogMateriale': quick });
const catalog = { materials: [{ id: 'pvc', nume: 'PVC expandat 5 mm', unitate_masura: 'mp', pret_unitar: 10, moneda: 'EUR' }], formats: [{ id: 'sheet', material_id: 'pvc', nume: '2050 x 3050 mm', factor_conversie: 6.2525 }], processes: [{ id: 'uv', nume: 'Print UV', um: 'mp', pret_implicit: 8, moneda: 'EUR' }], processCurrency: 'EUR' };
test('two 500 mm closed cubes use twelve faces and one 2050 x 3050 sheet, including a 15% reserve', () => {
  const coala = { latime: 2050, inaltime: 3050, margine: 0, distanta: 0 };
  assert.equal(incadreaza([{ latime: 500, inaltime: 500, bucati: 12, rotire: false }], coala).coli, 1);
  assert.equal(incadreaza([{ latime: 500, inaltime: 500, bucati: Math.ceil(12 * 1.15), rotire: false }], coala).coli, 1);
  assert.equal(quick.formatsFor(catalog.materials[0], catalog.formats).length, 1); assert.deepEqual({ ...quick.parseSheetSize('2050 x 3050 mm') }, { sheetWidth: 2050, sheetHeight: 3050 }); assert.equal(quick.parseSheetSize('5 x 7'), null);
});
test('duplicate candidates handle aliases, diacritics, spacing and punctuation without equating thicknesses', () => {
  assert.equal(quick.catalogName('Forex 5mm'), quick.catalogName('PVC expandat 5 mm')); assert.equal(quick.materialCandidates('FOREX 5mm', catalog.materials)[0].id, 'pvc'); assert.notEqual(quick.catalogName('Forex 3mm'), quick.catalogName('Forex 5mm'));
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

function loadTsx(file, imports = {}) { const mod = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, { module: mod, exports: mod.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error }); return mod.exports; }
test('classic order estimation table renders missing prices blank and distinguishes an explicit zero without crashing', () => {
  const tableModule = loadTsx('components/estimare/TabeleConsum.tsx', { 'next/image': {__esModule:true,default:'img'}, 'next/link': {__esModule:true,default:'a'}, react: React, 'react/jsx-runtime': jsxRuntime, 'lucide-react': icons, xlsx: {}, exceljs: {}, '@/components/ui/SearchableSelect': { __esModule: true, default: () => null }, '@/components/AddMaterialToMagazieModal': { __esModule: true, default: () => null }, '@/lib/magazieFormate': { formatNamesMatch: () => false }, '@/components/LinkAchizitieModal': { __esModule: true, default: () => null } });
  const row = { id: 'r', tip: 'material', nume: 'Forex 5 mm', format: '2050 x 3050 mm', cantitate_necesara: 1, um: 'buc', pret_unitar: null, moneda: 'EUR', total_cost: null };
  const props = { title: 'Materiale', type: 'materiale', rows: [row], optionsMain: [], optionsSecondary: () => [], color: 'blue', currencyState: 'EUR', stocMateriale: [], onUpdateRow: () => {}, onAddRow: () => {}, onRemoveRow: () => {}, setCurrencyState: () => {} };
  let html = renderToStaticMarkup(React.createElement(tableModule.TableSection, props));
  assert(/id="materiale-row-0-pret_unitar"[^>]*value=""/.test(html));assert(html.includes('—'));assert(!html.includes('NaN'));
  html = renderToStaticMarkup(React.createElement(tableModule.TableSection, { ...props, rows: [{ ...row, pret_unitar: 0, total_cost: 0 }] }));
  assert(/id="materiale-row-0-pret_unitar"[^>]*value="0"/.test(html));
});
