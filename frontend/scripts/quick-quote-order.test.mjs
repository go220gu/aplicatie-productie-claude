import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
function load(file, imports = {}) { const mod = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, { module: mod, exports: mod.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error }); return mod.exports; }
const products = load('lib/standardProducts.ts'), sources = load('lib/quickQuoteSources.ts');
const quick = load('lib/quickQuotes.ts', { './standardProducts': products, './quickQuoteSources': sources });
const bridge = load('lib/quickQuoteOrder.ts', { './quickQuotes': quick });
const rules = load('lib/quickQuoteRules.ts', { './quickQuotes': quick });
const plain = value => JSON.parse(JSON.stringify(value));
const fixture = () => {
  const row = { ...quick.newQuickRow('materiale'), name: 'Forex 5 mm', catalogId: 'mat', formatId: 'sheet', quantity: 1, price: null, unit: 'buc', layout: { width: 500, height: 500, sheetWidth: 2050, sheetHeight: 3050, margin: 0, gap: 0, rotate: true, piecesPerProduct: 6 }, estimateMargin: { base: 12, percent: 15, basis: 'pieces' } };
  const item = { ...quick.newQuickItem(), name: 'Două cuburi', description: 'Descriere scurtă.\n\nDetaliu tehnic de verificat.', quantity: 2, rows: [row, { ...quick.newQuickRow('procese'), name: 'Print UV', price: 10, quantity: 3, currency: 'RON' }, { ...quick.newQuickRow('ambalare'), name: 'Folie', quantity: null }] };
  return { ...quick.EMPTY_QUICK_DRAFT, client: 'Client Test', clientRef: 'ccccccccccccccc', description: 'Lucrare generală', assumptions: ['Verificare îmbinări'], items: [item, { ...quick.newQuickItem(), name: 'Produs fără tiraj', quantity: null, rows: [] }] };
};
const catalog = { materials: [], processes: [], formats: [{ id: 'sheet', nume: '2050 x 3050 mm' }] };
const transfer = () => bridge.prepareQuoteOrder(fixture(), 'uuuuuuuuuuuuuuu', 5.1, catalog);
test('client relation survives drafts and reanalysis, but no relation is invented from a matching text', () => {
  const draft = fixture(), restored = quick.restoreQuickDraft(draft);
  assert.equal(restored.clientRef, draft.clientRef);
  assert.equal(quick.mergeQuickProposal({ ...draft, client: 'Model changed client', clientRef: undefined }, draft).client, draft.client);
  assert.equal(quick.mergeQuickProposal({ ...draft, clientRef: undefined }, draft).clientRef, draft.clientRef);
  assert.throws(() => bridge.prepareQuoteOrder({ ...draft, clientRef: undefined }, 'user', 5, catalog), /clientul/);
});
test('transfer is user-bound and retains stable IDs across reload without requiring completed prices', () => {
  const data = transfer(), values = new Map(), storage = { setItem: (key, value) => values.set(key, value), getItem: key => values.get(key) };
  bridge.storeQuoteOrder(storage, data);
  const restored = bridge.readQuoteOrder(storage, data.userId, data.id);
  assert.deepEqual(plain(restored), plain(data));
  assert.throws(() => bridge.readQuoteOrder(storage, 'anotheruser', data.id));
  const broken = { ...data, records: [data.records[0], data.records[0]] };bridge.storeQuoteOrder(storage, broken);assert.throws(() => bridge.readQuoteOrder(storage, data.userId, data.id));
});
test('existing order defaults pick the linked agent, configured statuses, standard priority and local calendar day', () => {
  const data = transfer(), now = new Date(2026, 10, 4, 21, 15);
  const result = bridge.quoteOrderDefaults(data, [{ nume: 'Necesar prețuri', slug: 'necesar_preturi' }], [{ nume: 'Standard', slug: 'medie' }], [{ id: 'agent', user_account: data.userId }], now);
  assert.equal(result.agentId, 'agent');assert.equal(result.status, 'necesar_preturi');assert.equal(result.priority, 'medie');
  assert.equal(result.deadline.getDate(), 4);assert.equal(result.deadline.getHours(), 0);
  assert.equal(result.lines[0].cantitate, 2);assert.equal(result.lines[1].cantitate, 1);assert(!result.lines[0].descriere.includes('Detaliu tehnic'));assert(result.details.includes('Detaliu tehnic'));
  assert.equal(bridge.quoteOrderDefaults(data, [], [], []).agentId, '');assert.equal(bridge.quoteOrderDefaults(data, [], [], []).status, '');
});
test('each product gets an estimate with unchanged lot consumption, formats, null prices, currency and no repeated reserve', () => {
  const data = transfer(), records = bridge.quoteOrderEstimates(data), row = records[0].estimate.json_materiale[0];
  assert.equal(records.length, 2);assert.equal(row.cantitate_necesara, 1);assert.equal(row.pret_unitar, null);assert.equal(row.total_cost, null);assert.equal(row.format, '2050 x 3050 mm');
  assert.equal(row.layout.piecesPerProduct, 6);assert.equal(row.estimate_margin.percent, 15);assert.equal(records[0].estimate.setari_financiare.marja, 0);
  assert.equal(records[0].estimate.json_procese[0].moneda, 'RON');assert.equal(records[0].estimate.json_procese[0].total_cost, 30);
  assert.equal(records[0].estimate.json_ambalare[0].cantitate_necesara, null);assert.equal(records[1].article.tiraj, 1);
});
function dbFixture({ failChild = false, lostReply = false, denyRead = false } = {}) {
  const records = new Map(), writes = []; let failed = false;
  const db = { collection: name => ({ getOne: async id => { if (denyRead) throw Object.assign(Error('Forbidden'), { status: 403 }); const row = records.get(`${name}/${id}`);if (!row) throw Object.assign(Error('Not found'), { status: 404 });return row; },
    create: async data => { writes.push({ name, data });if (failChild && name === 'estimari' && !failed) { failed = true;throw Error('Transient failure'); } const key = `${name}/${data.id}`;assert(!records.has(key), 'No duplicate create');records.set(key, plain(data));if (lostReply && name === 'comenzi') throw Error('Lost reply');return plain(data); },
    update: async (id, data) => { records.set(`${name}/${id}`, plain(data)); return plain(data); } }) };
  return { db, records, writes };
}
test('partial transfer retries reuse the created order and articles, including edits made before retry', async () => {
  const data = transfer(), state = dbFixture({ failChild: true }), order = { client_ref: data.draft.clientRef, titlu: 'Prima versiune', elemente_oferta: [{ denumire: 'Cub' }] };
  await assert.rejects(bridge.saveQuoteOrder(state.db, data, order), /nu se va crea/);
  assert.equal(state.records.size, 2);
  await bridge.saveQuoteOrder(state.db, data, { ...order, titlu: 'Titlu corectat' });
  assert.equal(state.records.size, 5);assert.equal(state.writes.filter(w => w.name === 'comenzi').length, 1);
  assert.equal(state.records.get(`comenzi/${data.id}`).titlu, 'Titlu corectat');assert.equal(state.records.get(`comenzi/${data.id}`).curs_la_data_comenzii, 5.1);
});
test('lost create reply is recovered and access errors or unrelated order IDs never cause blind writes', async () => {
  const data = transfer(), order = { client_ref: data.draft.clientRef, elemente_oferta: [{ denumire: 'Cub' }] }, recovered = dbFixture({ lostReply: true });
  await bridge.saveQuoteOrder(recovered.db, data, order);assert.equal(recovered.records.size, 5);
  const denied = dbFixture({ denyRead: true });await assert.rejects(bridge.saveQuoteOrder(denied.db, data, order));assert.equal(denied.writes.length, 0);
  const unrelated = dbFixture();unrelated.records.set(`comenzi/${data.id}`, { id: data.id, client_ref: data.draft.clientRef, elemente_oferta: [] });
  await assert.rejects(bridge.saveQuoteOrder(unrelated.db, data, order), /alte date/);assert.equal(unrelated.writes.length, 0);
});
test('no-material-prices policy clears warehouse/web/manual material prices while preserving processes and geometry', () => {
  const draft = fixture();draft.items[0].rows[0].price = 99;draft.items[0].rows[0].priceSource = 'catalog';
  for (const options of [{ ...rules.DEFAULT_QUOTE_RULES, noMaterialPrices: true }, { ...rules.DEFAULT_QUOTE_RULES, custom: [{ id: 'custom', text: 'Nu pune prețuri la nici un material.', enabled: true }] }]) {
    const result = rules.applyQuotePricePolicy(draft, options);assert.equal(result.items[0].rows[0].price, null);assert.equal(result.items[0].rows[1].price, 10);assert.equal(result.items[0].rows[0].quantity, 1);assert.equal(result.items[0].rows[0].formatId, 'sheet');
  }
  assert.equal(rules.quoteOmitsMaterialPrices({ ...rules.DEFAULT_QUOTE_RULES, custom: [{ id: 'x', text: 'Nu ignora prețurile materialelor.', enabled: true }] }), false);
});
test('classic order estimation table renders missing prices blank and distinguishes an explicit zero without crashing', () => {
  const tableModule = load('app/comenzi/[id]/estimari/TabProiectare.tsx', { 'next/image': {__esModule:true,default:'img'}, 'next/link': {__esModule:true,default:'a'}, react: React, 'react/jsx-runtime': jsxRuntime, 'lucide-react': icons, xlsx: {}, exceljs: {}, '@/components/ui/SearchableSelect': { __esModule: true, default: () => null }, '@/components/AddMaterialToMagazieModal': { __esModule: true, default: () => null }, '@/lib/magazieFormate': { formatNamesMatch: () => false }, '@/components/LinkAchizitieModal': { __esModule: true, default: () => null } });
  const row = bridge.quoteOrderEstimates(transfer())[0].estimate.json_materiale[0];
  const props = { title: 'Materiale', type: 'materiale', rows: [row], optionsMain: [], optionsSecondary: () => [], color: 'blue', currencyState: 'EUR', stocMateriale: [], onUpdateRow: () => {}, onAddRow: () => {}, onRemoveRow: () => {}, setCurrencyState: () => {} };
  let html = renderToStaticMarkup(React.createElement(tableModule.TableSection, props));
  assert(/id="materiale-row-0-pret_unitar"[^>]*value=""/.test(html));assert(html.includes('—'));assert(!html.includes('NaN'));
  html = renderToStaticMarkup(React.createElement(tableModule.TableSection, { ...props, rows: [{ ...row, pret_unitar: 0, total_cost: 0 }] }));
  assert(/id="materiale-row-0-pret_unitar"[^>]*value="0"/.test(html));
});
