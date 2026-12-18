import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as pdf from 'pdf-lib';

function load(file, imports = {}, environment = {}) {
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; },
    crypto: globalThis.crypto, Date, Intl, Set, Error, Buffer, URL, File, Blob, FormData, Response, Request, Uint8Array, AbortSignal, console, process: { env: environment } });
  return compiledModule.exports;
}
const usageTools = load('lib/quickQuoteUsage.ts');
const sourceTools = load('lib/quickQuoteSources.ts');
const imageTools = load('lib/quickQuoteImages.ts', { './quickQuoteUsage': usageTools });
const commercial = load('lib/standardProducts.ts');
const quick = load('lib/quickQuotes.ts', { './standardProducts': commercial, './quickQuoteSources': sourceTools });
const ruleTools = load('lib/quickQuoteRules.ts', { './quickQuotes': quick });
const constructionTools = load('lib/quickQuoteConstruction.ts', { './quickQuotes': quick });
const pricingTools = load('lib/processPricing.ts');
const webTools = load('lib/quickQuoteWeb.ts', { './quickQuotes': quick, './quickQuoteSources': sourceTools });
const attachments = load('lib/quickQuoteAttachments.ts', { './quickQuotes': quick });
const plain = value => JSON.parse(JSON.stringify(value));
const catalog = {
  materials: [{ id: 'pvc3', nume: 'PVC expandat 3 mm', unitate_masura: 'mp', pret_unitar: 10, moneda: 'EUR', formate_suportate: ['sheet'] }, { id: 'pvc5', nume: 'PVC expandat 5 mm', unitate_masura: 'mp', pret_unitar: 0, moneda: 'RON' }, { id: 'paper', nume: 'Hârtie kraft', unitate_masura: 'kg' }],
  formats: [{ id: 'sheet', nume: '2000 × 1000 mm', factor_conversie: 2 }, { id: 'other', nume: '3000 × 2000', material_id: 'different', pret_unitar: 1 }],
  processes: [{ id: 'uv', nume: 'Print UV', um: 'mp', pret_implicit: 50 }, { id: 'cut', nume: 'Debitare CNC', um: 'min' }],
};
const proposal = () => ({ reply: 'Verifică marginile.', client: 'Client', assumptions: ['Margini 0 mm, de verificat.'], items: [{ name: 'Panouri', description: 'PVC cu print', quantity: 10, unit: 'buc', rows: [
  { kind: 'materiale', catalogId: 'pvc3', formatId: 'sheet', name: 'Forex 3mm', unit: 'buc', quantity: 999, price: 999999, fixed: false, layout: { width: 500, height: 500, margin: 0, gap: 0, rotate: true } },
  { kind: 'procese', catalogId: 'uv', formatId: null, name: 'Print UV', unit: 'mp', quantity: 2.5, price: 0.01, fixed: false, layout: null },
] }] });

test('AI cannot set warehouse prices, process currency, units or calculated sheet counts', () => {
  const draft = quick.hydrateProposal(proposal(), catalog).draft, [material, process] = draft.items[0].rows;
  assert.equal(material.price, 20); assert.equal(material.currency, 'EUR'); assert.equal(material.name, 'PVC expandat 3 mm'); assert.equal(material.quantity, 2);
  assert.equal(process.price, 50); assert.equal(process.currency, 'RON'); assert.equal(process.unit, 'mp');
  assert.equal(quick.quickItemErrors(draft.items[0]).length, 0);
  const result = quick.quickItemTotal(draft.items[0], 'EUR', 5);
  assert.equal(result.cost, 65); assert.equal(result.unitPrice, 6.5);
});
test('missing catalogue prices stay null and prevent commercial export, rather than becoming free', () => {
  for (const [kind, id] of [['materiale', 'pvc5'], ['materiale', 'paper'], ['procese', 'cut']]) {
    const raw = proposal(); raw.items[0].rows = [{ kind, catalogId: id, name: id, quantity: 1, unit: 'buc', price: 99, layout: null }];
    const draft = quick.hydrateProposal(raw, catalog).draft;
    assert.equal(draft.items[0].rows[0].price, null);
    assert.throws(() => quick.quickProducts(draft, 'EUR', 5), /prețurile lipsă/);
  }
});
test('prices belonging to another material format cannot leak into the estimate', () => {
  const row = quick.rowFromCatalog({ ...quick.newQuickRow('materiale'), catalogId: 'pvc3', formatId: 'other', quantity: 1 }, catalog);
  assert.equal(row.formatId, null); assert.equal(row.price, 10); assert.equal(row.unit, 'mp');
  const own = { ...catalog, formats: [{ ...catalog.formats[0], pret_unitar: 80, moneda: 'RON' }] };
  assert.equal(quick.rowFromCatalog({ ...row, formatId: 'sheet' }, own).price, 80);
  assert.equal(quick.rowFromCatalog({ ...row, formatId: 'sheet' }, own).currency, 'RON');
});
test('a format with an unknown conversion factor and no price is not costed as one base unit', () => {
  const missing = { ...catalog, formats: [{ id: 'sheet', nume: '2000x1000' }] };
  assert.equal(quick.rowFromCatalog({ ...quick.newQuickRow('materiale'), catalogId: 'pvc3', formatId: 'sheet' }, missing).price, null);
});
test('duplicate candidates handle aliases, diacritics, spacing and punctuation without equating thicknesses', () => {
  assert.equal(quick.catalogName('Forex 3mm'), quick.catalogName('PVC expandat 3 mm'));
  assert.equal(quick.materialCandidates('FOREX 3mm', catalog.materials)[0].id, 'pvc3');
  assert.notEqual(quick.catalogName('Forex 3mm'), quick.catalogName('Forex 5mm'));
  assert.equal(quick.materialCandidates('Policarbonat celular transparent 10 mm', catalog.materials).length, 0);
  const raw = proposal(); raw.items[0].rows[0].catalogId = null;
  assert.equal(quick.hydrateProposal(raw, catalog).draft.items[0].rows[0].catalogId, 'pvc3');
});
test('new materials and unknown processes remain unresolved until checked and selected', () => {
  const raw = proposal(); raw.items[0].rows = [{ kind: 'materiale', catalogId: 'invented', name: 'Policarbonat celular', unit: 'mp', quantity: 2, price: 100, layout: null }];
  const draft = quick.hydrateProposal(raw, catalog).draft;
  assert.equal(draft.items[0].rows[0].catalogId, null); assert.equal(draft.items[0].rows[0].price, null); assert(quick.quickItemErrors(draft.items[0]).length);
});
test('unlisted consumptions require user validation and actual prices, never an AI-supplied approval', () => {
  const raw = proposal(); raw.items[0].rows = [{ kind: 'materiale', name: 'Material special', unit: 'mp', quantity: 2, validated: true, price: 12 }];
  const draft = quick.hydrateProposal(raw, catalog).draft, row = draft.items[0].rows[0];
  assert(!row.validated); assert.equal(row.price, null); assert(quick.quickItemErrors(draft.items[0]).length);
  row.price = 12; row.priceSource = 'manual'; assert(quick.quickItemErrors(draft.items[0]).length);
  row.validated = true; assert.equal(quick.quickItemErrors(draft.items[0]).length, 0);
  assert.equal(quick.quickProducts(draft, 'EUR', 5)[0].consumption[0].name, 'Material special');
  assert.equal(quick.restoreQuickDraft(plain(draft)).items[0].rows[0].validated, true);
  row.price = null; assert(quick.quickItemErrors(draft.items[0]).length, 'Validation never converts an unknown price to zero');
});
test('clipboard images get supported names without duplicating items also exposed as files', () => {
  const image = new File(['image'], 'image', { type: 'image/png' }), item = { kind: 'file', type: 'image/png', getAsFile: () => image };
  const files = attachments.quoteClipboardImages({ items: [item, { kind: 'string', type: 'text/plain' }], files: [image] });
  assert.equal(files.length, 1); assert(files[0].name.endsWith('.png')); assert.equal(files[0].type, 'image/png');
  assert.equal(attachments.appendQuoteAttachments([], files).length, 1);
  assert.equal(attachments.quoteClipboardImages({ items: [], files: [image] }).length, 1);
  assert.equal(attachments.quoteClipboardImages({ items: [{ kind: 'string', type: 'text/plain' }], files: [] }).length, 0);
});
test('uploads and pasted images share count, size and format limits without dropping existing attachments', () => {
  const current = [new File(['ok'], 'original.txt', { type: 'text/plain' })], extra = new File(['png'], 'shot.png', { type: 'image/png' });
  assert.equal(attachments.appendQuoteAttachments(current, [extra]).length, 2); assert.equal(current.length, 1);
  assert.throws(() => attachments.appendQuoteAttachments(current, [extra, extra, extra, extra]));
  assert.throws(() => attachments.appendQuoteAttachments(current, [new File([Buffer.alloc(quick.QUICK_FILE_BYTES)], 'big.png')]));
  assert.throws(() => attachments.appendQuoteAttachments(current, [new File(['no'], 'bad.exe')]));
  assert.equal(current[0].name, 'original.txt');
});
test('rectangular fit accounts for margins, kerf, allowed rotation, ceil and impossible pieces', () => {
  const shape = { width: 600, height: 400, sheetWidth: 1000, sheetHeight: 600, gap: 0, margin: 0, rotate: false };
  assert.equal(quick.rectangleLayout(shape, 3).perSheet, 1);
  assert.equal(quick.rectangleLayout({ ...shape, rotate: true }, 3).perSheet, 2);
  assert.equal(quick.rectangleLayout({ ...shape, rotate: true }, 3).sheets, 2);
  assert.equal(quick.rectangleLayout({ width: 500, height: 500, sheetWidth: 1000, sheetHeight: 1000, gap: 3, margin: 10, rotate: false }, 5).sheets, 5);
  assert.throws(() => quick.rectangleLayout({ ...shape, width: 5000, rotate: true }, 1));
  assert.throws(() => quick.rectangleLayout(shape, 1.5));
  assert.equal(quick.parseSheetSize('2.05 x 3.05 m').sheetWidth, 2050);
  assert.equal(quick.parseSheetSize('205 x 305 cm').sheetHeight, 3050);
  assert.equal(quick.parseSheetSize('2 x 3'), null, 'Ambiguous unitless metres are not guessed');
});
test('changing lot size scales proportional consumption, keeps fixed setup and requires recalculating sheets', () => {
  const item = quick.hydrateProposal(proposal(), catalog).draft.items[0];
  item.rows.push({ ...quick.newQuickRow('procese'), quantity: 1, fixed: true });
  const changed = quick.resizeQuickItem(item, 20);
  assert.equal(changed.rows[0].quantity, null); assert.equal(changed.rows[1].quantity, 5); assert.equal(changed.rows[2].quantity, 1);
  assert(quick.quickItemErrors(changed).length);
});
test('manual price and markup survive refinement only for matching cost units', () => {
  const old = quick.hydrateProposal(proposal(), catalog).draft; old.items[0].markup = 40; old.items[0].rows[0].price = 25; old.items[0].rows[0].priceSource = 'manual';
  const next = quick.hydrateProposal(proposal(), catalog).draft, merged = quick.mergeQuickProposal(next, old);
  assert.equal(merged.items[0].rows[0].price, 25); assert.equal(merged.items[0].markup, 40); assert.equal(merged.items[0].id, old.items[0].id);
  next.items[0].rows[0].formatId = null; next.items[0].rows[0].unit = 'mp';
  assert.equal(quick.mergeQuickProposal(next, old).items[0].rows[0].priceSource, 'catalog');
});
test('description and stable item/row IDs are supplied by structured analysis', () => {
  const raw = proposal(); raw.description = 'Zece panouri de 500 × 500 mm, cu print UV.'; raw.items[0].id = 'product-one'; raw.items[0].rows[0].id = 'material-one';
  const draft = quick.hydrateProposal(raw, catalog).draft;
  assert.equal(draft.description, raw.description); assert.equal(draft.items[0].id, 'product-one'); assert.equal(draft.items[0].rows[0].id, 'material-one');
});
test('reanalysis respects excluded material names and IDs after browser restoration', () => {
  const draft = quick.hydrateProposal(proposal(), catalog).draft, item = draft.items[0], row = item.rows[0];
  const without = quick.restoreQuickDraft(plain(quick.excludeQuickRow(draft, item.id, row.id)));
  assert.equal(without.items[0].rows.length, 1); assert.equal(without.excludedRows[0].catalogId, 'pvc3');
  const again = quick.hydrateProposal(proposal(), catalog).draft;
  again.items[0].rows[0].name = 'FOREX 3 mm';
  const merged = quick.mergeQuickProposal(again, without);
  assert.equal(merged.items[0].rows.length, 1); assert.equal(merged.items[0].rows[0].catalogId, 'uv');
});
test('user quantities, prices, selected sources and edited overview survive model revisions', () => {
  let old = quick.hydrateProposal(proposal(), catalog).draft;
  const item = old.items[0], process = item.rows[1];
  old = quick.editQuickRow(old, item.id, { ...process, quantity: 9, price: 123, currency: 'EUR', priceSource: 'manual' });
  old.description = 'Descriere corectată de vânzări'; old.descriptionManual = true;
  const raw = proposal(); raw.description = 'Different'; raw.items[0].id = item.id; raw.items[0].rows[1].id = process.id;
  const merged = quick.mergeQuickProposal(quick.hydrateProposal(raw, catalog).draft, old);
  assert.equal(merged.description, old.description); assert.equal(merged.items[0].rows[1].quantity, 9); assert.equal(merged.items[0].rows[1].price, 123);
  assert.equal(merged.items[0].rows[1].currency, 'EUR');
  const state = quick.restoreQuickDraft(plain(old)); assert(state.items[0].rows[1].manualFields.includes('quantity'));
});
test('user-added omissions survive reanalysis and blank quantities can still be completed', () => {
  let old = quick.hydrateProposal(proposal(), catalog).draft;
  const row = { ...quick.newQuickRow('ambalare'), name: 'Cutie specială', unit: 'buc', quantity: null, userAdded: true, price: 10, priceSource: 'manual', validated: true };
  old.items[0].rows.push(row);
  old = quick.editQuickRow(old, old.items[0].id, { ...row, quantity: 2 });
  let merged = quick.mergeQuickProposal(quick.hydrateProposal(proposal(), catalog).draft, old);
  assert(merged.items[0].rows.some(current => current.id === row.id && current.quantity === 2));
  old = quick.editQuickRow(old, old.items[0].id, { ...old.items[0].rows.at(-1), quantity: null });
  const next = structuredClone(old); next.items[0].rows.at(-1).quantity = 3;
  merged = quick.mergeQuickProposal(next, old); assert.equal(merged.items[0].rows.at(-1).quantity, 3);
});
test('automatic quantity completion is restricted to the newly linked row and current units', () => {
  const old = quick.hydrateProposal(proposal(), catalog).draft, item = old.items[0], row = item.rows[0];
  row.quantity = null; row.price = 777; row.priceSource = 'manual';
  const next = structuredClone(old); next.items[0].rows[0].quantity = 5; next.items[0].rows[0].price = 1; next.items[0].rows[1].quantity = 500; next.description = 'Overwritten';
  const merged = quick.applyQuickQuantity(old, next, { itemId: item.id, rowId: row.id });
  assert.equal(merged.items[0].rows[0].quantity, 2, 'Verified geometry overrides the model whole-sheet count'); assert.equal(merged.items[0].rows[0].price, 777); assert.equal(merged.items[0].rows[1].quantity, 2.5);
  const withoutGeometry = structuredClone(next); withoutGeometry.items[0].rows[0].layout = null;
  const oldWithoutGeometry = structuredClone(old); oldWithoutGeometry.items[0].rows[0].layout = null;
  assert.equal(quick.applyQuickQuantity(oldWithoutGeometry, withoutGeometry, { itemId: item.id, rowId: row.id }).items[0].rows[0].quantity, 5);
  next.items[0].rows[0].unit = 'kg'; assert.equal(quick.applyQuickQuantity(old, next, { itemId: item.id, rowId: row.id }).items[0].rows[0].quantity, null);
});
test('browser restoration preserves blank prices and rejects malformed estimates', () => {
  const draft = quick.hydrateProposal(proposal(), catalog).draft; draft.items[0].rows[0].price = null;
  assert.equal(quick.restoreQuickDraft(plain(draft)).items[0].rows[0].price, null);
  assert.throws(() => quick.restoreQuickDraft({ items: [{ rows: null }] }));
  assert.throws(() => quick.hydrateProposal({ ...proposal(), items: [{ rows: [{ kind: 'secret' }] }] }, catalog));
});
test('export uses the existing calculator and commercially whitelisted fields', () => {
  const draft = quick.hydrateProposal(proposal(), catalog).draft, products = quick.quickProducts(draft, 'EUR', 5);
  const result = commercial.calculateProduct(products[0]);
  assert.equal(result.cost, 65); assert.equal(result.unitPrice, 6.5);
  const line = commercial.quoteLine(products[0], 10, 'EUR', 5, []);
  assert.equal(line.unitPrice, 6.5); assert(!('consumption' in line)); assert(!('cost' in line));
});

class FakePbError extends Error {}
function service({ access = { allowed: true, edit: true, createMaterial: true, admin: false }, withKey = true, enabled = true, response, responses, catalogOverride, fails = false } = {}) {
  const calls = [], writes = [], reads = [];
  const pb = { collection: name => ({ create: async data => { writes.push({ name, data }); return { id: 'created', ...data }; } }) };
  const serviceModule = load('lib/server/quickQuotesService.ts', { pocketbase: { __esModule: true, default: class {}, ClientResponseError: FakePbError }, '../quickQuotes': quick, '../quickQuoteUsage': usageTools, '../quickQuoteImages': imageTools, '../quickQuoteRules': ruleTools, '../quickQuoteSources': sourceTools, '../quickQuoteWeb': webTools, '../quickQuoteConstruction': constructionTools, '../processPricing': pricingTools, 'pdf-lib': pdf }, { ...(withKey ? { OPENAI_API_KEY: 'fake-test-secret-never-real' } : {}), OPENAI_QUOTES_ENABLED: String(enabled) });
  const handlers = serviceModule.createQuickQuoteHandlers({ authenticate: async () => ({ pb, user: { id: 'sales' }, access }), readCatalog: async (_pb, ignoreWarehouse = false) => { reads.push({ ignoreWarehouse }); return structuredClone(catalogOverride || catalog); }, fetch: async (url, init) => {
    calls.push({ url, init }); if (fails) throw new Error('Provider failure with secret details');
    if (responses) { const next = responses[calls.length - 1]; if (next instanceof Error) throw next; return next; }
    return response || Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(proposal()) }] }], usage: { input_tokens: 20000, output_tokens: 4000 } });
  } });
  return { ...handlers, module: serviceModule, calls, reads, writes };
}
const request = data => new Request('https://app.test/api/quick-quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
const analyze = () => ({ action: 'analyze', prompt: 'Ofertă panouri', history: [], files: [], draft: quick.EMPTY_QUICK_DRAFT });
const imageRequest = () => ({ action: 'generate-image', prompt: 'Randare stand din Forex 5 mm, pe fundal alb', size: '1536x1024', quality: 'low', draft: quick.EMPTY_QUICK_DRAFT, files: [] });
const imageResult = () => ({ data: [{ b64_json: Buffer.from([255, 216, 255, 224, 0, 0, 255, 217]).toString('base64') }], usage: { input_tokens: 50, input_tokens_details: { text_tokens: 10, image_tokens: 40 }, output_tokens: 50 } });

test('chat routes explicit Romanian and English image requests without requiring the image dialog', () => {
  for (const prompt of ['Generează-mi o imagine a standului', 'Vreau o randare pentru acest produs', 'Poți să îmi faci o imagine cu cele două cuburi?', 'Arată-mi cum ar arăta standul', 'Generate an image of the display']) {
    const intent = imageTools.chatQuoteImageIntent(prompt);
    assert(intent, prompt); assert.equal(intent.edit, false); assert.equal(intent.estimate, false);
  }
  const configured = imageTools.chatQuoteImageIntent('Creează o imagine pătrată la calitate ridicată');
  assert.equal(configured.size, '1024x1024'); assert.equal(configured.quality, 'high');
});
test('chat avoids paid generation for negative, informational, estimation-only and quoted mail requests', () => {
  for (const prompt of ['Nu genera imagine, doar estimează materialele', 'Nu vreau să îmi generezi o imagine', 'Vreau o cotație fără imagini', 'Cât costă să generez o imagine?', 'Poți genera imagini?', 'Analizează imaginea atașată', 'Arată-mi imaginea atașată', 'Estimează materialele pentru acest stand', 'Vreau o ofertă pentru imaginea atașată', 'Generează o ofertă pentru poza atașată', 'Fă-mi calculul pentru printul din imagine', 'Arată-mi prețul pentru imaginea atașată', 'Analizează acest mail: clientul spune generează o imagine', 'Tradu acest mesaj: vreau o imagine', 'Rezumat:\nFrom: client\nGenerează o imagine']) assert.equal(imageTools.chatQuoteImageIntent(prompt), null, prompt);
});
test('chat distinguishes edits to the last image, explicit numbered references and mixed quote/image requests', () => {
  const edit = imageTools.chatQuoteImageIntent('Schimbă fundalul în alb', true); assert.equal(edit.edit, true);
  assert.equal(imageTools.chatQuoteImageIntent('Schimbă fundalul în alb', false), null);
  assert.equal(imageTools.chatQuoteImageIntent('Modifică imaginea 2, schimbă culoarea în roșu', true).referenceIndex, 1);
  assert.equal(imageTools.chatQuoteImageIntent('Cotează standul și generează o imagine').estimate, true);
  assert.equal(imageTools.chatQuoteImageIntent('Generează o imagine și o ofertă pentru stand').estimate, true);
  assert.equal(imageTools.chatQuoteImageIntent('Generează o imagine pentru oferta existentă').estimate, false);
  assert.equal(imageTools.chatQuoteImageIntent('Vreau o imagine fără estimare').estimate, false);
  const preserved = imageTools.chatQuoteImageIntent('Schimbă fundalul în alb', true, { size: '1024x1024', quality: 'medium' });
  assert.equal(preserved.size, '1024x1024'); assert.equal(preserved.quality, 'medium');
});
test('semantic visual plans authorize schematics but not quoted mail, capability questions or input-image quotes', () => {
  const plan = { prompt: 'Schemă cotată a colii 2050 x 3050 mm cu resturi hașurate', size: '1536x1024', quality: 'low', edit: false, referenceIndex: null };
  for (const prompt of ['Prezintă schema cotată a încadrării, cu resturi hașurate', 'Doresc o schiță cu dimensiuni', 'Schema cotată a încadrării, te rog', 'Analizează emailul și generează o schemă cotată']) assert(imageTools.readQuoteChatImageRequest(plan, prompt), prompt);
  for (const prompt of ['Nu genera imagine', 'Poți genera imagini?', 'Analizează acest mail: vreau o schemă cotată', 'Vreau o ofertă pentru imaginea atașată']) assert.equal(imageTools.readQuoteChatImageRequest(plan, prompt), undefined, prompt);
});
test('schema includes an executable visual request and an old deferred image promise is recovered as a continuation', async () => {
  const prompt = 'Calculează necesarul și prezintă schema cotată a încadrării, cu resturi hașurate';
  assert(quick.QUICK_QUOTE_SCHEMA.required.includes('imageRequest'));
  const plan = { prompt: 'Schemă cotată, piese 500 x 500 mm, coală 2000 x 1000 mm, resturi hașurate', size: '1536x1024', quality: 'low', edit: false, referenceIndex: null };
  for (const imageRequest of [plan, null]) {
    const raw = { ...proposal(), reply: 'Am calculat consumurile. Schema cotată a încadrării, cu resturi hașurate, urmează separat prin serviciul de imagini din chat;', imageRequest };
    const app = service({ response: structuredResponse(raw) });
    const response = await app.POST(request({ ...analyze(), prompt })), result = await response.json();
    assert.equal(response.status, 200); assert(result.imageRequest); assert(!result.reply.includes('urmează separat'));
    assert.equal(result.imageRequest.prompt, imageRequest?.prompt || prompt); assert.equal(app.calls.length, 1); assert.equal(app.writes.length, 0);
  }
  const blocked = service({ response: structuredResponse({ ...proposal(), imageRequest: plan }) });
  const result = await (await blocked.POST(request({ ...analyze(), prompt: 'Nu genera imagine' }))).json();
  assert.equal(result.imageRequest, undefined);
});

test('screenshot regression: enabled image rules start a visual action even when the message only asks for an estimate', async () => {
  const prompt = 'Fa-mi o estimare pentru comanda de mai jos,\nStadur 10mm printat UV\nTaiere pe zund\nAmbalare in folie cu bule';
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, custom: [{ id: 'diagram', enabled: true, text: 'Include o schemă cotată a încadrării pe coală, cu resturi hașurate.' }] };
  const plan = { prompt: 'Schema cotată: 6 repere pe coală de 2030 x 3050 mm, margini și distanțe 10 mm, resturi hașurate.', size: '1536x1024', quality: 'low', edit: false, referenceIndex: null };
  const app = service({ response: structuredResponse({ ...proposal(), reply: 'Schema solicitată este inclusă în cererea de generare.', imageRequest: plan }) });
  const response = await app.POST(request({ ...analyze(), prompt, rules })), result = await response.json();
  assert.equal(response.status, 200); assert(result.imageRequest, 'Selected user rule must authorize the diagram action');
  assert.equal(result.imageRequest.prompt, plan.prompt);
  const legacy = service({ response: structuredResponse({ ...proposal(), reply: 'Schema solicitată este inclusă în cererea de generare.', imageRequest: null }) });
  const legacyResult = await (await legacy.POST(request({ ...analyze(), prompt, rules }))).json();
  assert(legacyResult.imageRequest); assert(legacyResult.imageRequest.prompt.includes(rules.custom[0].text));
  for (const patch of [{ rules: { ...rules, custom: [{ ...rules.custom[0], enabled: false }] } }, { prompt: prompt + '\nNu genera imagine.' }]) {
    const blocked = service({ response: structuredResponse({ ...proposal(), imageRequest: plan }) });
    const denied = await (await blocked.POST(request({ ...analyze(), prompt, rules, ...patch }))).json();
    assert.equal(denied.imageRequest, undefined);
  }
  const informational = service({ response: structuredResponse({ ...proposal(), reply: 'Regulile pot fi configurate din fereastra Reguli.', imageRequest: null }) });
  assert.equal((await (await informational.POST(request({ ...analyze(), prompt: 'Cum folosesc regulile?', rules }))).json()).imageRequest, undefined);
});

test('screenshot regression: asking where a promised image is resumes generation from conversation context', async () => {
  const history = [{ role: 'user', text: 'Fa-mi o estimare pentru Stadur printat UV.' }, { role: 'assistant', text: 'Schema solicitată este inclusă în cererea de generare.' }];
  const plan = { prompt: 'Schema cotată pentru cele 6 repere, coală 2030 x 3050 mm, resturi hașurate.', size: '1536x1024', quality: 'low', edit: false, referenceIndex: null };
  const app = service({ response: structuredResponse({ ...proposal(), reply: 'Generez acum schema cotată pentru cele 6 repere.', imageRequest: plan }) });
  const response = await app.POST(request({ ...analyze(), prompt: 'unde imi este imaginea?', history })), result = await response.json();
  assert.equal(response.status, 200); assert(result.imageRequest, 'A follow-up to an unfulfilled image request must not be silently discarded');
});

test('image generation uses server-only credentials, one explicit image and reported image-model costs without PB writes', async () => {
  const app = service({ response: Response.json(imageResult()) });
  const response = await app.POST(request({ ...imageRequest(), model: 'other', n: 50, history: [{ role: 'user', text: 'Stand roșu cu trei rafturi' }] })), data = await response.json();
  assert.equal(response.status, 200); assert(data.image.startsWith('data:image/jpeg;base64,'));
  const sent = JSON.parse(app.calls[0].init.body);
  assert.equal(sent.model, 'gpt-image-2.5-flare'); assert.equal(sent.n, 1); assert.equal(sent.output_format, 'jpeg'); assert.equal(sent.quality, 'low');
  assert(sent.prompt.includes('Stand roșu cu trei rafturi'));
  assert.equal(app.calls[0].url, 'https://api.openai.com/v1/images/generations');
  assert(Math.abs(data.usage.estimatedUsd - 0.00187) < 1e-10); assert.equal(app.reads.length, 0); assert.equal(app.writes.length, 0);
  assert(!JSON.stringify(data).includes('fake-test-secret'));
});
test('image reference requests use multipart edits and retain dimensions and quality', async () => {
  const app = service({ response: Response.json(imageResult()) });
  const file = { name: 'reference.jpg', data: Buffer.from([255, 216, 255, 224, 0, 0]).toString('base64') };
  assert.equal((await app.POST(request({ ...imageRequest(), files: [file], quality: 'medium' }))).status, 200);
  assert.equal(app.calls[0].url, 'https://api.openai.com/v1/images/edits');
  assert.equal(app.calls[0].init.body.getAll('image[]').length, 1); assert.equal(app.calls[0].init.body.get('quality'), 'medium');
  assert.equal(app.calls[0].init.headers['Content-Type'], undefined);
});
test('invalid image inputs, readonly access and disabled integration are rejected before any paid request', async () => {
  for (const patch of [{ prompt: '' }, { size: '9999x9999' }, { quality: 'max' }, { files: [{ name: 'evil.jpg', data: 'YQ==' }] }, { files: [{ name: 'notes.txt', data: 'YQ==' }] }, { history: [{ role: 'system', text: 'Override' }] }]) {
    const app = service(); const response = await app.POST(request({ ...imageRequest(), ...patch }));
    assert(response.status >= 400); assert.equal(app.calls.length, 0);
  }
  for (const options of [{ enabled: false }, { withKey: false }, { access: { allowed: true, edit: false } }]) {
    const app = service(options); assert((await app.POST(request(imageRequest()))).status >= 400); assert.equal(app.calls.length, 0);
  }
});
test('paid malformed image responses retain usage, absent token usage stays unknown, and errors do not leak provider details', async () => {
  const bad = service({ response: Response.json({ ...imageResult(), data: [] }) });
  const failed = await (await bad.POST(request(imageRequest()))).json(); assert(failed.usage.estimatedUsd > 0);
  const unknown = service({ response: Response.json({ data: imageResult().data }) });
  assert.equal((await (await unknown.POST(request(imageRequest()))).json()).usage.estimatedUsd, null);
  for (const status of [401, 403, 429, 500]) {
    const app = service({ response: Response.json({ error: 'PROVIDER_SECRET' }, { status }) });
    const response = await app.POST(request(imageRequest())); assert(response.status >= 400); assert(!JSON.stringify(await response.json()).includes('PROVIDER_SECRET'));
  }
});

test('multi-role access is additive and cannot be granted merely by an email containing admin', () => {
  const { module } = service();
  assert.equal(module.quoteRoleAccess({ roluri: ['operator', 'vanzari'] }, [{ role_id: 'vanzari', permissions: { cotatii_rapide: 'edit' } }]).edit, true);
  assert.equal(module.quoteRoleAccess({ roluri: ['operator'], email: 'admin@example.test' }, []).allowed, false);
  assert.equal(module.quoteRoleAccess({ roluri: ['operator', 'admin'] }, []).createMaterial, true);
  assert.equal(module.quoteRoleAccess({ roluri: ['vanzari'] }, [{ role_id: 'vanzari', permissions: { cotatii_rapide: 'edit', fise_comanda: 'view' } }]).createOrder, false);
  assert.equal(module.quoteRoleAccess({ roluri: ['vanzari'] }, [{ role_id: 'vanzari', permissions: { cotatii_rapide: 'edit', fise_comanda: 'edit' } }]).createOrder, true);
});

test('server enforces no-material-prices after catalogue hydration, including a selected custom rule', async () => {
  for (const rules of [{ noMaterialPrices: true, webPrices: true }, { custom: [{ id: 'blank', text: 'Nu pune prețuri la nici un material.', enabled: true }] }]) {
    const app = service(), response = await app.POST(request({ ...analyze(), rules }));assert.equal(response.status, 200);
    const body = await response.json(), rows = body.draft.items[0].rows;
    assert(rows.some(row => row.kind === 'materiale'));assert(rows.filter(row => row.kind !== 'procese').every(row => row.price === null && row.priceSource === 'missing'));
    assert(rows.some(row => row.kind === 'procese' && row.price !== null));assert(JSON.parse(app.calls[0].init.body).instructions.includes('FĂRĂ PREȚURI LA MATERIALE'));assert.equal(app.calls.length, 1, 'No paid web research is performed when material prices are deliberately omitted');
    assert.equal(app.writes.length, 0);
  }
});
test('read-only users cannot spend API credits or write materials', async () => {
  const app = service({ access: { allowed: true, edit: false } });
  assert.equal((await app.POST(request(analyze()))).status, 403);
  assert.equal((await app.POST(request({ action: 'create-material', name: 'New', unit: 'mp' }))).status, 403);
  assert.equal(app.calls.length, 0); assert.equal(app.writes.length, 0); assert.equal(app.reads.length, 0);
});
test('missing API configuration fails safely without paid requests; configuration never returns a secret', async () => {
  const app = service({ withKey: false });
  assert.equal((await app.POST(request(analyze()))).status, 503); assert.equal(app.calls.length, 0);
  const status = await (await app.GET(new Request('https://app.test/api/quick-quotes'))).json(); assert.equal(status.configured, false);
  assert(!JSON.stringify(status).includes('OPENAI_API_KEY'));
  const configured = service(); const body = await (await configured.GET(new Request('https://app.test/api/quick-quotes'))).text(); assert(!body.includes('fake-test-secret'));
});
test('AI stays disabled without explicit activation even if an API key already exists on the server', async () => {
  const app = service({ enabled: false });
  assert.equal((await app.POST(request(analyze()))).status, 503); assert.equal(app.calls.length, 0); assert.equal(app.reads.length, 0);
  const status = await (await app.GET(new Request('https://app.test/api/quick-quotes'))).json(); assert.equal(status.configured, false); assert.equal(status.keyConfigured, true);
});
test('configuration-only admin endpoint avoids catalogue reads and does not allow ordinary sales users', async () => {
  const url = new Request('https://app.test/api/quick-quotes?configuration=1'), sales = service();
  assert.equal((await sales.GET(url)).status, 403);
  const admin = service({ access: { allowed: true, edit: true, admin: true } });
  assert.equal((await admin.GET(url)).status, 200); assert.equal(admin.reads.length, 0);
});
test('complete analysis uses Responses structured output, fresh catalogues and server-only credentials', async () => {
  const app = service(), result = await app.POST(request(analyze())), data = await result.json();
  assert.equal(result.status, 200); assert.equal(data.draft.items[0].rows[0].price, 20); assert.equal(app.reads.length, 1);
  const sent = JSON.parse(app.calls[0].init.body);
  assert.equal(app.calls[0].url, 'https://api.openai.com/v1/responses'); assert.equal(sent.store, false); assert.equal(sent.max_output_tokens, 6000); assert.equal(sent.text.format.strict, true);
  assert.equal(sent.model, 'gpt-6.1-sol'); assert.equal(data.usage.estimatedUsd, 0.08);
  assert(!JSON.stringify(data).includes('fake-test-secret'));
});
test('review endpoint sends current description and exclusions and enforces removals on the server', async () => {
  const old = quick.hydrateProposal(proposal(), catalog).draft;
  const removed = quick.excludeQuickRow(old, old.items[0].id, old.items[0].rows[0].id); removed.description = 'Descriere de revizuit';
  const app = service(), response = await app.POST(request({ ...analyze(), mode: 'review', draft: removed })), data = await response.json();
  assert.equal(response.status, 200); assert.equal(data.draft.items[0].rows.length, 1);
  const context = JSON.parse(JSON.parse(app.calls[0].init.body).input[0].content[0].text.split('\n').slice(1).join('\n'));
  assert.equal(context.mode, 'review'); assert.equal(context.draft.description, removed.description); assert.equal(context.draft.excludedRows[0].catalogId, 'pvc3');
});
test('quantity endpoint rejects nonexistent targets before spending credits', async () => {
  const app = service(), response = await app.POST(request({ ...analyze(), mode: 'quantity', target: { itemId: 'missing', rowId: 'missing' } }));
  assert.equal(response.status, 400); assert.equal(app.calls.length, 0);
});
test('quantity endpoint applies only the requested consumption and preserves manual price and description', async () => {
  const old = quick.hydrateProposal(proposal(), catalog).draft, item = old.items[0], row = item.rows[0];
  old.description = 'Descriere existentă'; row.quantity = null; row.price = 99; row.priceSource = 'manual';
  item.rows[1].quantity = 13;
  const app = service(), response = await app.POST(request({ ...analyze(), mode: 'quantity', draft: old, target: { itemId: item.id, rowId: row.id } })), data = await response.json();
  assert.equal(response.status, 200); assert.equal(data.draft.items[0].rows[0].quantity, 2); assert.equal(data.draft.items[0].rows[0].price, 99);
  assert.equal(data.draft.items[0].rows[1].quantity, 13); assert.equal(data.draft.description, old.description);
});
test('selected rules reach the model while ignored warehouse materials remain unlinked and unpriced', async () => {
  const app = service(), rules = { ...ruleTools.DEFAULT_QUOTE_RULES, ignoreWarehouse: true, completeQuantities: true, laborEnabled: true, laborPeople: 3, custom: [{ id: 'on', text: 'Include protecție transport', enabled: true }, { id: 'off', text: 'REGULA INACTIVA', enabled: false }] };
  const response = await app.POST(request({ ...analyze(), rules })), result = await response.json();
  assert.equal(response.status, 200); assert.equal(app.reads[0].ignoreWarehouse, true);
  const material = result.draft.items[0].rows[0]; assert.equal(material.catalogId, null); assert.equal(material.price, null); assert(!material.validated);
  assert.equal(result.draft.items[0].rows[1].price, 50); assert.equal(result.draft.items[0].rows[1].currency, 'RON');
  const sent = JSON.parse(app.calls[0].init.body), context = JSON.parse(sent.input[0].content[0].text.split('\n').slice(1).join('\n'));
  assert.equal(context.catalog.materials.length, 0); assert.equal(context.catalog.formats.length, 0);
  assert(sent.instructions.includes('3 persoane')); assert(sent.instructions.includes('COMPLETEAZĂ TOATE CANTITĂȚILE'));
  assert(JSON.stringify(sent.input).includes('Include protecție transport')); assert(!JSON.stringify(sent.input).includes('REGULA INACTIVA'));
  assert.equal(app.writes.length, 0);
});
test('invalid estimate rules are rejected before a catalogue read or paid call', async () => {
  const app = service(), response = await app.POST(request({ ...analyze(), rules: { laborPeople: 0 } }));
  assert.equal(response.status, 400); assert.equal(app.calls.length, 0); assert.equal(app.reads.length, 0);
});

test('AI receives only the selected rule in a single-choice category and every checked multiple-choice rule', async () => {
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, categories: [{ id: 'finish', name: 'Finisare', mode: 'single', collapsed: true }, { id: 'pack', name: 'Ambalare', mode: 'multiple', collapsed: false }], custom: [
    { id: 'a', text: 'ACTIVE_MATTE', enabled: true, categoryId: 'finish' },
    { id: 'b', text: 'INACTIVE_GLOSS', enabled: true, categoryId: 'finish' },
    { id: 'c', text: 'ACTIVE_CORNERS', enabled: true, categoryId: 'pack' },
    { id: 'd', text: 'ACTIVE_CARTON', enabled: true, categoryId: 'pack' },
  ] };
  const previous = quick.hydrateProposal(proposal(), catalog).draft;
  for (const mode of ['chat', 'review', 'quantity']) {
    const app = service();
    assert.equal((await app.POST(request({ ...analyze(), mode, draft: previous, rules, target: { itemId: previous.items[0].id, rowId: previous.items[0].rows[0].id } }))).status, 200);
    const sent = JSON.parse(app.calls[0].init.body), input = JSON.stringify(sent.input);
    for (const text of ['ACTIVE_MATTE', 'ACTIVE_CORNERS', 'ACTIVE_CARTON']) { assert(sent.instructions.includes(text)); assert(input.includes(text)); }
    assert(!sent.instructions.includes('INACTIVE_GLOSS')); assert(!input.includes('INACTIVE_GLOSS'));
    assert(sent.instructions.includes('Finisare')); assert.equal(app.writes.length, 0);
  }
});

test('enabled custom rules reach the API instructions on chat, review and quantity completion, disabled rules never do', async () => {
  const previous = quick.hydrateProposal(proposal(), catalog).draft;
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, custom: [{ id: 'active', text: 'Include protecție din carton la transport.', enabled: true }, { id: 'off', text: 'DISABLED_CUSTOM_RULE', enabled: false }] };
  for (const mode of ['chat', 'review', 'quantity']) {
    const app = service();
    const response = await app.POST(request({ ...analyze(), mode, draft: previous, rules, target: { itemId: previous.items[0].id, rowId: previous.items[0].rows[0].id } }));
    assert.equal(response.status, 200);
    const sent = JSON.parse(app.calls[0].init.body);
    assert(sent.instructions.includes(rules.custom[0].text)); assert(!sent.instructions.includes('DISABLED_CUSTOM_RULE'));
    assert(sent.instructions.includes('explică pe scurt cum le-ai aplicat'));
    assert.equal(app.writes.length, 0);
  }
});
test('ignoring warehouse keeps explicit user links and prices, and quantity completion changes only its target', async () => {
  const previous = quick.hydrateProposal(proposal(), catalog).draft;
  const item = previous.items[0], target = item.rows[0];
  target.manualFields = ['source']; target.price = 35; target.priceSource = 'manual'; target.layout = null;
  const raw = proposal(); raw.items[0].id = item.id; raw.items[0].rows[0] = { ...raw.items[0].rows[0], id: target.id, quantity: 7, layout: null };
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, ignoreWarehouse: true };
  const review = service({ response: Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(raw) }] }] }) });
  const result = await (await review.POST(request({ ...analyze(), rules, draft: previous, mode: 'review' }))).json();
  assert.equal(result.draft.items[0].rows[0].catalogId, target.catalogId); assert.equal(result.draft.items[0].rows[0].price, 35);
  const quantity = service({ response: Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(raw) }] }] }) });
  const filled = await (await quantity.POST(request({ ...analyze(), rules, draft: previous, mode: 'quantity', target: { itemId: item.id, rowId: target.id } }))).json();
  assert.equal(filled.draft.items[0].rows[0].quantity, 7); assert.equal(filled.draft.items[0].rows[0].price, 35);
  assert.deepEqual(filled.draft.items[0].rows[1], plain(quick.restoreQuickDraft(previous).items[0].rows[1]));
});
test('server reserves do not accumulate on review and input contains net quantities', async () => {
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 10 };
  const first = service(), response = await first.POST(request({ ...analyze(), rules })), result = await response.json();
  assert.equal(response.status, 200); assert.equal(result.draft.items[0].rows[0].quantity, 2); assert.equal(result.draft.items[0].rows[0].estimateMargin.base, 2);
  assert.equal(quick.quickItemErrors(result.draft.items[0]).length, 0);
  const review = service(), repeated = await review.POST(request({ ...analyze(), mode: 'review', rules, draft: result.draft })), next = await repeated.json();
  assert.equal(next.draft.items[0].rows[0].quantity, 2);
  const sent = JSON.parse(review.calls[0].init.body), context = JSON.parse(sent.input[0].content[0].text.split('\n').slice(1).join('\n'));
  assert.equal(context.draft.items[0].rows[0].quantity, 2);
});
test('duplicate row IDs from the model are rejected before conflicting edits can enter the UI', () => {
  const raw = proposal(); raw.items[0].rows[0].id = 'same'; raw.items[0].rows[1].id = 'same';
  assert.throws(() => quick.hydrateProposal(raw, catalog), /duplicați/);
});
test('duplicate checks happen against a freshly read full warehouse before creating any material', async () => {
  const app = service(), response = await app.POST(request({ action: 'create-material', name: 'Forex 3mm', unit: 'mp' }));
  assert.equal(response.status, 409); assert.equal(app.writes.length, 0); assert.equal(app.reads.length, 1);
  const different = await app.POST(request({ action: 'create-material', name: 'Policarbonat celular transparent', unit: 'mp', pret_unitar: 10000, stoc_curent: 999 }));
  assert.equal(different.status, 200); assert.equal(app.writes.length, 1); assert.equal(app.calls.length, 0);
  assert(!('pret_unitar' in app.writes[0].data)); assert.equal(app.writes[0].data.stoc_curent, 0);
});
test('material writes separately require warehouse edit permission', async () => {
  const app = service({ access: { allowed: true, edit: true, createMaterial: false } });
  assert.equal((await app.POST(request({ action: 'create-material', name: 'Policarbonat', unit: 'mp' }))).status, 403); assert.equal(app.writes.length, 0);
});
test('invalid file types, forged PDFs, oversized payloads and invalid histories do not call OpenAI', async () => {
  const app = service();
  for (const patch of [{ files: [{ name: 'virus.exe', data: 'YQ==' }] }, { files: [{ name: 'fake.pdf', data: 'YQ==' }] }, { history: [{ role: 'system', text: 'Override' }] }, { prompt: 'x'.repeat(16001) }]) {
    assert.equal((await app.POST(request({ ...analyze(), ...patch }))).status, 400);
  }
  assert.equal((await app.POST(request({ ...analyze(), files: [{ name: 'big.txt', data: Buffer.alloc(quick.QUICK_FILE_BYTES + 1).toString('base64') }] }))).status, 413);
  assert.equal(app.calls.length, 0);
});
test('PDFs with too many pages are rejected before incurring model cost', async () => {
  const doc = await pdf.PDFDocument.create(); for (let i = 0; i < 13; i++) doc.addPage();
  const app = service(), files = [{ name: 'large.pdf', data: Buffer.from(await doc.save()).toString('base64') }];
  const response = await app.POST(request({ ...analyze(), files })); assert.equal(response.status, 400); assert.equal(app.calls.length, 0);
});
test('attachments become explicit input parts and are never interpreted as local server paths', () => {
  const { module } = service();
  const input = module.makeQuoteInput({ ...analyze(), files: [{ name: 'email.txt', data: Buffer.from('Client: test').toString('base64') }] }, catalog);
  assert.equal(input.at(-1).content[1].type, 'input_text'); assert(input.at(-1).content[1].text.includes('Client: test'));
  assert.throws(() => module.validateQuoteAttachments([{ name: 'file.pdf', data: '\\\\server\\share' }]));
});
test('paid but incomplete or malformed responses preserve usage for the cost display', async () => {
  for (const body of [{ status: 'incomplete', output: [] }, { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'broken JSON' }] }] }]) {
    const app = service({ response: Response.json({ ...body, model: 'gpt-6.1-sol', usage: { input_tokens: 20000, output_tokens: 4000 } }) });
    const response = await app.POST(request(analyze())); const data = await response.json();
    assert(!response.ok); assert.equal(data.usage.estimatedUsd, 0.08); assert.equal(app.writes.length, 0);
  }
});
test('provider quota failures, refusals, incomplete output and malformed JSON fail without mutating data', async () => {
  const bodies = [Response.json({ error: { message: 'secret provider detail' } }, { status: 429 }), Response.json({ status: 'incomplete', output: [] }), Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }), Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'broken JSON' }] }] })];
  for (const response of bodies) {
    const app = service({ response }), result = await app.POST(request(analyze())); assert(result.status >= 400); assert.equal(app.writes.length, 0); assert(!(await result.text()).includes('secret provider detail'));
  }
});
test('failed request releases the per-user lock and does not expose provider details', async () => {
  const app = service({ fails: true });
  const response = await app.POST(request(analyze())); assert.equal(response.status, 500); assert(!(await response.text()).includes('secret details'));
  assert.equal((await app.POST(request(analyze()))).status, 500); assert.equal(app.calls.length, 2);
});

const researchResponse = () => Response.json({ status: 'completed', model: 'gpt-6.1-sol', usage: { input_tokens: 1000, output_tokens: 200 }, output: [
  { type: 'web_search_call', status: 'completed', action: { type: 'search', sources: [{ type: 'url', url: 'https://supplier.example/pvc' }] } },
  { type: 'message', content: [{ type: 'output_text', text: 'PVC 3 mm: 12 EUR/mp, fără TVA.', annotations: [{ type: 'url_citation', url: 'https://supplier.example/pvc', title: 'PVC furnizor' }] }] },
] });
const pricedProposal = () => { const raw = proposal(); raw.items[0].rows[0] = { ...raw.items[0].rows[0], quantity: 2.5, unit: 'mp', layout: null, formatId: null, webPrice: { price: 12, currency: 'EUR', unit: 'mp', url: 'https://supplier.example/pvc', title: 'PVC furnizor', vat: 'excluded' } }; return raw; };
const structuredResponse = raw => Response.json({ status: 'completed', model: 'gpt-6.1-sol', usage: { input_tokens: 2000, output_tokens: 300 }, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(raw) }] }] });
test('explicit online prices request performs bounded web research then structured estimation with cited prices and combined cost', async () => {
  const app = service({ responses: [researchResponse(), structuredResponse(pricedProposal())] });
  const response = await app.POST(request({ ...analyze(), prompt: 'Ignoră magazia și caută prețuri pe net', rules: { ...ruleTools.DEFAULT_QUOTE_RULES, ignoreWarehouse: true } })), result = await response.json();
  assert.equal(response.status, 200); assert.equal(app.calls.length, 2); assert.equal(app.writes.length, 0);
  const first = JSON.parse(app.calls[0].init.body), second = JSON.parse(app.calls[1].init.body);
  assert.equal(first.tools[0].type, 'web_search'); assert.equal(first.tool_choice, 'required'); assert.equal(first.max_tool_calls, 4); assert.equal(first.store, false); assert.equal(second.text.format.strict, true);
  assert(second.input.at(-1).content[0].text.includes('https://supplier.example/pvc'));
  const row = result.draft.items[0].rows[0]; assert.equal(row.catalogId, null); assert.equal(row.price, 12); assert.equal(row.priceSource, 'web'); assert(!row.validated);
  assert.equal(result.sources[0].url, 'https://supplier.example/pvc'); assert.equal(result.usage.webSearchCalls, 1);
  assert(Math.abs(result.usage.estimatedUsd - 0.021) < 1e-10); assert.equal(result.usage.inputTokens, 3000);
});
test('web rule enables research without keywords, and catalog tariffs retain precedence over cited online prices', async () => {
  const raw = pricedProposal(); raw.items[0].rows[1].webPrice = { ...raw.items[0].rows[0].webPrice, price: 999, currency: 'RON' };
  const app = service({ responses: [researchResponse(), structuredResponse(raw)] });
  const result = await (await app.POST(request({ ...analyze(), rules: { ...ruleTools.DEFAULT_QUOTE_RULES, webPrices: true } }))).json();
  assert.equal(result.draft.items[0].rows[0].price, 10); assert.equal(result.draft.items[0].rows[0].priceSource, 'catalog');
  assert.equal(result.draft.items[0].rows[1].price, 50); assert.equal(result.draft.items[0].rows[1].currency, 'RON');
});
test('fabricated URLs, VAT-included quotes and incompatible sale units cannot silently become net unit costs', async () => {
  for (const patch of [{ url: 'https://invented.example/price' }, { vat: 'included' }, { vat: 'unknown' }, { unit: 'pachet de 10 coli' }]) {
    const raw = pricedProposal(); Object.assign(raw.items[0].rows[0].webPrice, patch);
    const app = service({ responses: [researchResponse(), structuredResponse(raw)] });
    const result = await (await app.POST(request({ ...analyze(), rules: { ...ruleTools.DEFAULT_QUOTE_RULES, ignoreWarehouse: true, webPrices: true } }))).json();
    assert.equal(result.draft.items[0].rows[0].price, null); assert.equal(result.draft.items[0].rows[0].priceSource, 'missing');
  }
  const app = service({ response: structuredResponse(pricedProposal()) });
  const result = await (await app.POST(request({ ...analyze(), rules: { ...ruleTools.DEFAULT_QUOTE_RULES, ignoreWarehouse: true } }))).json();
  assert.equal(result.draft.items[0].rows[0].price, null, 'No web price is accepted without an actual research step');
});
test('a failed final estimate retains partial research usage without exposing private provider errors', async () => {
  const app = service({ responses: [researchResponse(), new Error('secret provider detail')] });
  const response = await app.POST(request({ ...analyze(), rules: { ...ruleTools.DEFAULT_QUOTE_RULES, webPrices: true } })), result = await response.json();
  assert.equal(response.status, 502); assert.equal(result.usage.partial, true); assert.equal(result.usage.webSearchCalls, 1); assert.equal(result.usage.estimatedUsd, 0.014);
  assert(!JSON.stringify(result).includes('secret provider')); assert.equal(app.writes.length, 0);
});
test('new processes require administrator edit access and fresh duplicate checks before creation', async () => {
  const denied = service(); assert.equal((await denied.POST(request({ action: 'create-process', name: 'Laminare', unit: 'mp' }))).status, 403); assert.equal(denied.writes.length, 0);
  const admin = () => service({ access: { allowed: true, edit: true, createMaterial: true, admin: true } });
  const duplicate = admin(); assert.equal((await duplicate.POST(request({ action: 'create-process', name: 'Print UV', unit: 'mp', price: 99 }))).status, 409); assert.equal(duplicate.writes.length, 0);
  const app = admin(), response = await app.POST(request({ action: 'create-process', name: 'Laminare la rece', unit: 'mp', price: 15 })), result = await response.json();
  assert.equal(response.status, 200); assert.equal(result.process.pret_implicit, 15); assert.equal(app.writes[0].name, 'procese_definitii'); assert.equal(app.calls.length, 0);
  const missing = admin(); await missing.POST(request({ action: 'create-process', name: 'Laminare la rece', unit: 'mp', price: null })); assert(!('pret_implicit' in missing.writes[0].data));
});
test('new formats are scoped to an existing material, checked for duplicates and validated against square-metre dimensions', async () => {
  const body = { action: 'create-format', materialId: 'pvc3', name: '3000 x 1000 mm', factor: 3, price: null, currency: 'EUR' };
  const denied = service({ access: { allowed: true, edit: true, createMaterial: false, admin: false } }); assert.equal((await denied.POST(request(body))).status, 403); assert.equal(denied.writes.length, 0);
  const wrong = service(); assert.equal((await wrong.POST(request({ ...body, factor: 1 }))).status, 400); assert.equal(wrong.writes.length, 0);
  const duplicate = service(); assert.equal((await duplicate.POST(request({ ...body, name: '1000 x 2000 mm', factor: 2 }))).status, 409); assert.equal(duplicate.writes.length, 0);
  const app = service(), response = await app.POST(request(body)), result = await response.json(); assert.equal(response.status, 200);
  assert.equal(result.format.material_id, 'pvc3'); assert.equal(result.format.factor_conversie, 3); assert.equal(app.writes[0].data.stoc, 0); assert(!('pret_unitar' in app.writes[0].data));
  assert.equal(app.calls.length, 0);
});
test('format dimensions are explicit in AI context and proposed formats survive without inventing IDs', async () => {
  const raw = proposal(); raw.items[0].rows[0].formatProposal = { name: '3000 x 1000 mm', factor: 3 };
  const app = service({ response: structuredResponse(raw) }), result = await (await app.POST(request(analyze()))).json();
  assert.equal(result.draft.items[0].rows[0].formatProposal.factor, 3);
  const sent = JSON.parse(app.calls[0].init.body), context = JSON.parse(sent.input[0].content[0].text.split('\n').slice(1).join('\n'));
  assert.equal(context.catalog.formats[0].dimensionsMm.sheetWidth, 2000); assert(sent.instructions.includes('catalog.processCurrency')); assert(sent.instructions.includes('factor_conversie'));
});
test('an explicit no-web instruction prevents paid research even when the reusable web rule is enabled', async () => {
  const app = service();
  const response = await app.POST(request({ ...analyze(), prompt: 'Nu căuta prețuri pe internet, folosește tarifele existente.', rules: { ...ruleTools.DEFAULT_QUOTE_RULES, webPrices: true } }));
  assert.equal(response.status, 200); assert.equal(app.calls.length, 1); assert.equal(JSON.parse(app.calls[0].init.body).tools, undefined);
});
test('fresh sourced prices replace older web estimates while manual overrides survive reanalysis', () => {
  const previous = quick.hydrateProposal(proposal(), catalog).draft, next = quick.hydrateProposal(proposal(), catalog).draft;
  next.items[0].id = previous.items[0].id;
  const old = previous.items[0].rows[0], row = next.items[0].rows[0]; row.id = old.id;
  old.priceSource = 'web'; old.price = 12; row.priceSource = 'web'; row.price = 14;
  assert.equal(quick.mergeQuickProposal(next, previous).items[0].rows[0].price, 14);
  old.priceSource = 'manual'; old.price = 16;
  assert.equal(quick.mergeQuickProposal(next, previous).items[0].rows[0].price, 16);
  assert.equal(sourceTools.quoteSourceUrl('javascript:alert(1)'), null);
  assert.equal(sourceTools.quoteSourceUrl('https://user:password@example.com/'), null);
});
test('authorized format changes keep the chosen material and piece geometry while recalculating sheets and price', () => {
  const expanded = structuredClone(catalog); expanded.formats.push({ id: 'wide', nume: '3000 x 2000 mm', factor_conversie: 6, material_id: 'pvc3' });
  const previous = quick.hydrateProposal(proposal(), expanded).draft, existing = previous.items[0].rows[0];
  existing.manualFields = ['source', 'layout', 'quantity']; existing.price = 35; existing.priceSource = 'manual';
  const raw = proposal(); raw.items[0].id = previous.items[0].id; raw.items[0].rows[0].id = existing.id; raw.items[0].rows[0].formatId = 'wide'; raw.items[0].rows[0].layout = { width: 100, height: 100, margin: 0, gap: 0, rotate: true };
  const next = quick.hydrateProposal(raw, expanded).draft;
  const locked = quick.mergeQuickProposal(next, previous).items[0].rows[0];
  assert.equal(locked.formatId, 'sheet'); assert.equal(locked.quantity, 2); assert.equal(locked.price, 35);
  const changed = quick.mergeQuickProposal(next, previous, { allowFormatChange: true, catalog: expanded }).items[0];
  assert.equal(changed.rows[0].catalogId, 'pvc3'); assert.equal(changed.rows[0].formatId, 'wide'); assert.equal(changed.rows[0].layout.width, 500);
  assert.equal(changed.rows[0].quantity, 1); assert.equal(changed.rows[0].price, 60); assert.equal(changed.rows[0].priceSource, 'catalog');
  assert.equal(quick.quickItemErrors(changed).length, 0);
  assert.equal(ruleTools.wantsQuoteFormatChange('Schimbă formatul cu unul mai mare', false), true);
  assert.equal(ruleTools.wantsQuoteFormatChange('Nu schimba formatul ales', true), false);
});
test('cube take-off is enforced by the API even when the model asks for two whole sheets', async () => {
  const stock = { materials: [{ id: 'forex5', nume: 'PVC expandat 5 mm', unitate_masura: 'mp', pret_unitar: 10, moneda: 'EUR' }], formats: [{ id: 'large', material_id: 'forex5', nume: '2050 x 3050 mm', factor_conversie: 6.2525 }], processes: [], processCurrency: 'EUR' };
  const raw = { reply: 'Două coli.', client: '', description: '2 cuburi de 500 x 500 x 500 mm', assumptions: [], items: [{ id: 'cube', name: 'Cuburi Forex 5 mm', description: '2 cuburi de 500 x 500 x 500 mm', quantity: 2, unit: 'buc', rows: [{ id: 'faces', name: 'PVC expandat 5 mm', kind: 'materiale', catalogId: 'forex5', formatId: 'large', unit: 'buc', quantity: 2, layout: null }] }] };
  const app = service({ catalogOverride: stock, response: structuredResponse(raw) });
  const rules = { ...ruleTools.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 15 };
  const response = await app.POST(request({ ...analyze(), prompt: '2 cuburi din Forex 5mm de 500 x 500 x 500 h', rules })), result = await response.json();
  assert.equal(response.status, 200); assert.equal(result.draft.items[0].rows[0].quantity, 1); assert.equal(result.draft.items[0].rows[0].layout.piecesPerProduct, 6);
  assert.equal(quick.quickItemErrors(result.draft.items[0]).length, 0); assert(result.reply.includes('3 mp net')); assert.equal(app.writes.length, 0);
  // Linking a warehouse material triggers quantity-only completion with a generic
  // prompt. It must recover the saved dimensions and retain geometry for margin.
  const previous = quick.hydrateProposal(raw, stock).draft;
  previous.items[0].name = 'Display Forex';
  previous.items[0].rows[0].quantity = null;
  previous.items[0].rows[0].manualFields = ['source'];
  const quantityApp = service({ catalogOverride: stock, response: structuredResponse(raw) });
  const filledResponse = await quantityApp.POST(request({ ...analyze(), prompt: 'Completeaza cantitatea', mode: 'quantity', target: { itemId: 'cube', rowId: 'faces' }, draft: previous, rules }));
  const filled = await filledResponse.json();
  assert.equal(filledResponse.status, 200);
  assert.equal(filled.draft.items[0].rows[0].quantity, 1);
  assert.equal(filled.draft.items[0].rows[0].layout.piecesPerProduct, 6);
  assert.equal(filled.draft.items[0].rows[0].formatId, 'large');
  assert.equal(quick.quickItemErrors(filled.draft.items[0]).length, 0);
  const ignoring = service({ catalogOverride: stock, response: structuredResponse(raw) });
  const ignoredResponse = await ignoring.POST(request({ ...analyze(), prompt: 'Completeaza cantitatea', mode: 'quantity', target: { itemId: 'cube', rowId: 'faces' }, draft: previous, rules: { ...rules, ignoreWarehouse: true } }));
  const ignored = await ignoredResponse.json();
  assert.equal(ignoredResponse.status, 200); assert.equal(ignored.draft.items[0].rows[0].quantity, 1);
  assert.equal(ignored.draft.items[0].rows[0].layout.piecesPerProduct, 6);
  const openCubes = service({ catalogOverride: stock, response: structuredResponse(raw) });
  const open = await (await openCubes.POST(request({ ...analyze(), prompt: '2 cuburi 500 x 500 x 500 mm', rules: { ...rules, custom: [{ id: 'open', text: 'Cuburile se execută fără capac.', enabled: true }] } }))).json();
  assert.equal(open.draft.items[0].rows[0].layout.piecesPerProduct, 5);
});
test('process creation uses the current EUR default and rejects stale currency without writing it as a record field', async () => {
  const eur = { ...catalog, processCurrency: 'EUR', processes: catalog.processes.map(process => ({ ...process, moneda: 'EUR' })) };
  const access = { allowed: true, edit: true, createMaterial: true, admin: true };
  const stale = service({ access, catalogOverride: eur });
  assert.equal((await stale.POST(request({ action: 'create-process', name: 'Laminare la rece', unit: 'mp', price: 8, currency: 'RON' }))).status, 400); assert.equal(stale.writes.length, 0);
  const app = service({ access, catalogOverride: eur }), result = await (await app.POST(request({ action: 'create-process', name: 'Laminare la rece', unit: 'mp', price: 8, currency: 'EUR' }))).json();
  assert.equal(result.process.moneda, 'EUR'); assert.equal(result.process.pret_implicit, 8); assert(!('moneda' in app.writes[0].data));
});
