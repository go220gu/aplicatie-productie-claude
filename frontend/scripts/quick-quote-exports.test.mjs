import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import ExcelJS from 'exceljs';

function load(file, imports = {}) {
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error, Buffer, Uint8Array });
  return compiledModule.exports;
}
const sourceTools = load('lib/quickQuoteSources.ts');
const usage = load('lib/quickQuoteUsage.ts'), model = load('lib/standardProducts.ts');
const quick = load('lib/quickQuotes.ts', { './standardProducts': model, './quickQuoteSources': sourceTools });
const exports = load('lib/quickQuoteExports.ts', { './standardProducts': model, './quickQuotes': quick, exceljs: { __esModule: true, default: ExcelJS } });
const catalog = {
  materials: [{ id: 'pvc', nume: 'PVC expandat 5 mm', unitate_masura: 'mp', pret_unitar: 10, moneda: 'EUR', formate_suportate: ['sheet'] }, { id: 'missing', nume: 'Material fără preț', unitate_masura: 'mp', moneda: 'RON' }],
  formats: [{ id: 'sheet', nume: '2000 x 1000 mm', factor_conversie: 2 }],
  processes: [{ id: 'uv', nume: 'Print UV', um: 'mp', pret_implicit: 50 }],
};
const draft = () => ({ ...quick.EMPTY_QUICK_DRAFT, client: 'Client Demo', description: 'Descrierea generală a lucrării', assumptions: ['De verificat montajul'], items: [{ id: 'one', name: 'Panouri', description: 'PVC cu print UV', quantity: 10, unit: 'buc', markup: 30, rows: [
  quick.rowFromCatalog({ ...quick.newQuickRow('materiale'), catalogId: 'pvc', formatId: 'sheet', quantity: 2 }, catalog),
  quick.rowFromCatalog({ ...quick.newQuickRow('procese'), catalogId: 'uv', quantity: 2.5 }, catalog),
  { ...quick.newQuickRow('ambalare'), name: 'Folie protecție', quantity: 3, unit: 'ml', price: 0.25, currency: 'EUR', priceSource: 'manual', validated: true },
] }] });
const responseUsage = (input, output, details = {}, extra = {}) => usage.quoteResponseUsage({ model: 'gpt-6.1-sol', usage: { input_tokens: input, output_tokens: output, input_tokens_details: details }, ...extra });
test('per-response USD estimate includes input, output and cache without double counting reasoning', () => {
  assert.equal(responseUsage(20000, 4000).estimatedUsd, 0.08);
  assert.equal(responseUsage(1000, 100, { cached_tokens: 500 }).estimatedUsd, 0.00205);
  assert.equal(responseUsage(1000, 100, { cached_tokens: 200, cache_write_tokens: 300, cache_write_tokens_details: { ttl_30m_tokens: 100, ttl_12h_tokens: 200 } }).estimatedUsd, 0.00327);
  assert.equal(responseUsage(300000, 100).estimatedUsd, 1.2015);
  assert.equal(usage.quoteResponseUsage({ model: 'gpt-6.1-sol', usage: { input_tokens: 100, output_tokens: 50, output_tokens_details: { reasoning_tokens: 40 } } }).estimatedUsd, 0.0007);
});
test('missing or invalid usage and unknown models/tiers never appear as a free request', () => {
  assert.equal(usage.quoteResponseUsage({}).estimatedUsd, null);
  assert.equal(responseUsage(-1, 100).estimatedUsd, null);
  assert.equal(responseUsage(100, 10, { cached_tokens: 101 }).estimatedUsd, null);
  assert.equal(responseUsage(10, 10, {}, { model: 'unknown' }).estimatedUsd, null);
  assert.equal(responseUsage(10, 10, {}, { service_tier: 'priority' }).estimatedUsd, null);
  assert.equal(responseUsage(0, 0).estimatedUsd, 0);
  assert.equal(usage.restoreQuoteUsage({ model: 'x', pricingDate: 'today', estimatedUsd: -1 }).estimatedUsd, null);
});
test('email and commercial descriptions include every category and no internal prices by default', () => {
  const data = draft(), text = exports.quickQuoteText(data, catalog);
  for (const value of ['Client Demo', data.description, data.items[0].description, 'PVC expandat', 'Print UV', 'Folie protecție', 'De verificat montajul']) assert(text.includes(value), value);
  assert(!text.includes('cost intern')); assert(!text.includes('EUR'));
  assert(exports.quickQuoteText(data, catalog, true).includes('cost intern'));
  const products = exports.quickQuoteExportProducts(data, catalog, 'EUR', 5);
  assert(products[0].description.includes('Folie protecție')); assert(!products[0].description.includes('cost intern'));
  const pending = draft(); pending.items[0].rows[0].quantity = null; pending.items[0].rows.push({ ...quick.newQuickRow('materiale'), name: 'Propunere nouă' });
  assert(exports.quickQuoteText(pending, catalog).includes('de confirmat')); assert(exports.quickQuoteText(pending, catalog).includes('propunere de verificat'));
});
const template = fs.readFileSync(new URL('../public/template_estimari.xlsx', import.meta.url));
test('client formula uses live category cell references and matches PDF price after reloading the Excel file', async () => {
  const data = { ...draft(), pricing: { expression: '(materiale + ambalare) * multiplicator + procese', multiplier: 2, discount: 10 } };
  const workbook = await exports.quickQuoteWorkbook(template, data, catalog, 'EUR', 5), restored = new ExcelJS.Workbook();
  await restored.xlsx.load(await workbook.xlsx.writeBuffer());
  const sheet = restored.getWorksheet('Estimare'), product = quick.quickProducts(data, 'EUR', 5)[0];
  assert.equal(sheet.getCell('G5').value, 2); assert.equal(sheet.getCell('I4').value, 10);
  assert.equal(sheet.getCell('G78').result, model.calculateProduct(product).unitPrice);
  for (const cell of ['G27', 'G51', 'G75', '$G$5', '$I$4']) assert(sheet.getCell('G78').formula.includes(cell), cell);
  assert(!sheet.getCell('G78').formula.includes('1+G5/100'));
});
test('real Excel template preserves all rows, descriptions, dropdowns, auto-prices, currencies and totals after reload', async () => {
  const data = draft(); data.items.push({ ...data.items[0], id: 'two', name: 'Al doilea produs' });
  const workbook = await exports.quickQuoteWorkbook(template, data, catalog, 'EUR', 5);
  const file = await workbook.xlsx.writeBuffer(), restored = new ExcelJS.Workbook(); await restored.xlsx.load(file);
  const sheet = restored.getWorksheet('Estimare');
  assert.equal(sheet.getCell('A7').value, 'material'); assert.equal(sheet.getCell('B7').value, 'PVC expandat 5 mm'); assert.equal(sheet.getCell('D7').value, 2);
  assert.equal(sheet.getCell('E7').result, 20); assert(sheet.getCell('E7').formula.includes('INDEX'));
  assert.equal(sheet.getCell('F31').result, 'RON'); assert(sheet.getCell('F31').formula.includes('INDEX'));
  assert.equal(sheet.getCell('G27').result, 40); assert.equal(sheet.getCell('G51').result, 25); assert.equal(sheet.getCell('G75').result, 0.75);
  assert.equal(sheet.getCell('G77').result, 65.75); assert.equal(sheet.getCell('G78').result, 8.55);
  assert.equal(sheet.getCell('B8').dataValidation.formulae[0], 'Quote_Materials'); assert(sheet.getCell('C8').dataValidation.formulae[0].includes('INDIRECT'));
  assert(restored.definedNames.model.some(range => range.name === 'Quote_Format_0'));
  assert.equal(restored.getWorksheet('Nomenclator').state, 'hidden'); assert.equal(restored.getWorksheet('Preturi autocomplete').state, 'hidden');
  assert.equal(restored.getWorksheet('Estimare 2').getCell('B3').value, 'Al doilea produs');
  const strings = JSON.stringify(sheet.model); assert(strings.includes(data.description)); assert(strings.includes(data.items[0].description)); assert(strings.includes(data.assumptions[0]));
});
test('Excel leaves missing prices/quantities blank and preserves manual prices, even for many consumptions', async () => {
  const data = draft();
  data.items[0].rows = Array.from({ length: 26 }, (_, index) => ({ ...quick.newQuickRow('materiale'), name: `Material ${index}`, quantity: index === 0 ? null : 1, price: index === 1 ? 12.5 : null, priceSource: index === 1 ? 'manual' : 'missing' }));
  data.items[0].rows[2].name = '=HYPERLINK("https://example.com")';
  const wb = await exports.quickQuoteWorkbook(template, data, catalog, 'EUR', 5), restored = new ExcelJS.Workbook(); await restored.xlsx.load(await wb.xlsx.writeBuffer());
  const sheet = restored.getWorksheet('Estimare');
  assert.equal(sheet.getCell('D7').value, null); assert.equal(sheet.getCell('E7').result ?? '', ''); assert.equal(sheet.getCell('E8').value, 12.5);
  assert.equal(sheet.getCell('B32').value, 'Material 25'); assert.equal(sheet.getCell('B9').type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('G7').result ?? '', '');
});
test('web reference prices remain editable values with source notes in Excel, not catalogue lookup formulas', async () => {
  const data = draft(), row = data.items[0].rows[0];
  row.price = 24; row.priceSource = 'web'; row.webPrice = { price: 24, currency: 'EUR', unit: 'buc', url: 'https://supplier.example/sheet', title: 'Furnizor', vat: 'excluded', checkedAt: '2026-10-29T10:00:00Z' };
  const workbook = await exports.quickQuoteWorkbook(template, data, catalog, 'EUR', 5), restored = new ExcelJS.Workbook(); await restored.xlsx.load(await workbook.xlsx.writeBuffer());
  const cell = restored.getWorksheet('Estimare').getCell('E7'); assert.equal(cell.value, 24);
  assert(JSON.stringify(cell.note).includes('https://supplier.example/sheet'));
});
