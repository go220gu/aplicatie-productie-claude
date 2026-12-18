import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file, imports = {}) {
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: mod, exports: mod.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error, AbortSignal, fetch });
  return mod.exports;
}
const pricing = load('lib/standardProducts.ts');
const bnr = load('lib/bnrRate.ts');
const sources = load('lib/quickQuoteSources.ts');
const quick = load('lib/quickQuotes.ts', { './standardProducts': pricing, './quickQuoteSources': sources });
test('pricing arithmetic handles categories, constants, precedence, multiplier and final discount without implicit markup', () => {
  const groups = { materiale: 100, procese: 20, ambalare: 10 };
  assert.equal(pricing.priceByFormula(pricing.DIRECT_QUOTE_PRICING, groups), 130);
  assert.equal(pricing.priceByFormula({ expression: '(materiale + ambalare) * multiplicator + procese', multiplier: 2, discount: 10 }, groups), 216);
  assert.equal(pricing.priceByFormula({ expression: 'materiale + 2,5 * procese - 5', multiplier: 1, discount: 0 }, groups), 145);
  assert.equal(pricing.priceByFormula({ expression: '(materiale + procese) / 2', multiplier: 1, discount: 0 }, groups), 60);
  for (const expression of ['materiale / 0', 'materiale - 999', 'materiale;alert(1)', 'constructor', '2(3)', '(materiale +', 'materiale ** 2', '1e3', '']) assert.throws(() => pricing.priceByFormula({ expression, multiplier: 1, discount: 0 }, groups));
});
test('quick quote prices equal the existing commercial calculator and formula survives AI merge, lot edits and incomplete drafts', () => {
  const item = { ...quick.newQuickItem(), name: 'Test', quantity: 10, rows: [{ ...quick.newQuickRow('materiale'), name: 'PVC', quantity: 2, price: 50, currency: 'RON', priceSource: 'manual', validated: true }, { ...quick.newQuickRow('procese'), name: 'Print', quantity: 1, price: 10, currency: 'EUR', priceSource: 'manual', validated: true }] };
  assert.equal(item.markup, 0); assert.equal(quick.quickItemTotal(item, 'EUR', 5).unitPrice, 3);
  const draft = { ...quick.EMPTY_QUICK_DRAFT, pricing: { expression: 'materiale * multiplicator + procese', multiplier: 2, discount: 10 }, items: [item] };
  assert.equal(quick.quickItemTotal(item, 'EUR', 5, draft.pricing).unitPrice, 4.5);
  const product = quick.quickProducts(draft, 'EUR', 5)[0];
  assert.equal(pricing.calculateProduct(product).unitPrice, 4.5);
  assert.equal(pricing.calculateProduct(product, 20).unitPrice, 4.5);
  assert.equal(quick.mergeQuickProposal({ ...draft, pricing: undefined }, draft).pricing.expression, draft.pricing.expression);
  assert.equal(quick.restoreQuickDraft(JSON.parse(JSON.stringify(draft))).pricing.multiplier, 2);
  const partial = { ...draft, pricing: { ...draft.pricing, expression: 'materiale +' } };
  assert.equal(quick.restoreQuickDraft(partial).pricing.expression, 'materiale +');
  assert.equal(quick.quickItemTotal(item, 'EUR', 5, partial.pricing).unitPrice, null);
  assert.throws(() => quick.quickProducts(partial, 'EUR', 5));
  const old = quick.restoreQuickDraft({ ...draft, pricing: undefined, items: [{ ...item, markup: 30 }] });
  assert.equal(old.items[0].markup, 30);
});
const xml = (body = '<Rate currency="EUR">5.3416</Rate>', date = '2026-11-03') => `<?xml version="1.0"?><DataSet><Body><OrigCurrency>RON</OrigCurrency><Cube date="${date}">${body}</Cube></Body></DataSet>`;
test('BNR parser reads exact EUR publication date, unit multiplier and rejects missing or malformed rates', () => {
  assert.equal(bnr.parseBnrRate(xml()).rate, 5.3416); assert.equal(bnr.parseBnrRate(xml()).date, '2026-11-03');
  assert.equal(bnr.parseBnrRate(xml('<Rate currency="USD">4.2</Rate><Rate multiplier="100" currency="EUR">534.16</Rate>')).rate, 5.3416);
  for (const source of [xml().replace('RON', 'USD'), xml('<Rate currency="USD">4.2</Rate>'), xml('<Rate currency="EUR">0</Rate>'), xml(undefined, '2026-02-31'), '<!DOCTYPE x>' + xml(), 'x'.repeat(200001)]) assert.throws(() => bnr.parseBnrRate(source));
});
test('BNR transport uses only the official fixed URL, bounded timeout and propagates failures without a fabricated fallback rate', async () => {
  const result = await bnr.fetchBnrRate(async (url, options) => { assert.equal(url, 'https://curs.bnr.ro/nbrfxrates.xml'); assert(options.signal); assert.equal(options.redirect, 'error'); return new Response(xml()); });
  assert.equal(result.rate, 5.3416);
  await assert.rejects(bnr.fetchBnrRate(async () => new Response('unavailable', { status: 503 })));
});
