import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function load(file, imports = {}) {
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, crypto: globalThis.crypto, Date, Intl, URL, Set, Error });
  return compiledModule.exports;
}
const sourceTools = load('lib/quickQuoteSources.ts');
const model = load('lib/standardProducts.ts'), quick = load('lib/quickQuotes.ts', { './standardProducts': model, './quickQuoteSources': sourceTools });
const rules = load('lib/quickQuoteRules.ts', { './quickQuotes': quick }), usage = load('lib/quickQuoteUsage.ts');
const sharing = load('lib/quickQuoteRuleSharing.ts', { './quickQuoteRules': rules });
const imageTools = load('lib/quickQuoteImages.ts', { './quickQuoteUsage': usage });
const drafts = load('lib/quickQuoteDrafts.ts', { './quickQuotes': quick, './quickQuoteRules': rules, './quickQuoteUsage': usage, './quickQuoteImages': imageTools, './quickQuoteSources': sourceTools });
const plain = value => JSON.parse(JSON.stringify(value));
const options = () => ({ ...rules.DEFAULT_QUOTE_RULES, marginEnabled: true, marginPercent: 10 });

test('versioned rules JSON round-trips categories, selections and built-in options and rejects unsafe imports', () => {
  const value = { ...categorized(), marginEnabled: true, marginPercent: 15, builtinCategories: { ignoreWarehouse: 'pack' } };
  assert.deepEqual(plain(rules.importQuoteRules(rules.exportQuoteRules(value))), plain(rules.restoreQuoteRules(value)));
  for (const source of ['oops', '{}', JSON.stringify({ format: 'vertex-quote-rules', version: 2, rules: value }), ' '.repeat(100001), JSON.stringify({ format: 'vertex-quote-rules', version: 1, rules: { custom: Array(31).fill({}) } })]) assert.throws(() => rules.importQuoteRules(source));
});
test('shared rules preserve sibling user preferences and resolve live source changes without writing another user', async () => {
  const alice = 'aaaaaaaaaaaaaaa', bob = 'bbbbbbbbbbbbbbb';
  const stored = { [alice]: sharing.mergeSharedQuoteRules({ ganttCustomOrder: ['CNC'], dashboard_highlights: { x: 1 } }, categorized(), bob), [bob]: sharing.mergeSharedQuoteRules({}, categorized(), null) };
  assert.deepEqual(plain(stored[alice].ganttCustomOrder), ['CNC']); assert.equal(stored[alice].dashboard_highlights.x, 1);
  assert.equal((await sharing.resolveSharedQuoteRules(alice, async id => stored[id])).custom[0].text, categorized().custom[0].text);
  stored[bob] = sharing.mergeSharedQuoteRules(stored[bob], { ...categorized(), custom: [{ id: 'new', text: 'Regulă nouă', enabled: true }] }, null);
  assert.equal((await sharing.resolveSharedQuoteRules(alice, async id => stored[id])).custom[0].text, 'Regulă nouă');
  stored[bob] = sharing.mergeSharedQuoteRules({}, categorized(), alice);
  await assert.rejects(sharing.resolveSharedQuoteRules(alice, async id => stored[id]), /circuit/);
  await assert.rejects(sharing.resolveSharedQuoteRules(alice, async () => ({})), /publicate/);
  assert.throws(() => sharing.mergeSharedQuoteRules('broken JSON', categorized(), null));
  assert.throws(() => sharing.mergeSharedQuoteRules({}, categorized(), 'invalid/id'));
});

const categorized = () => ({ ...rules.DEFAULT_QUOTE_RULES, categories: [{ id: 'finish', name: 'Finisare', mode: 'single', collapsed: true }, { id: 'pack', name: 'Ambalare', mode: 'multiple', collapsed: false }], custom: [
  { id: 'a', text: 'Laminare mată', enabled: true, categoryId: 'finish' },
  { id: 'b', text: 'Laminare lucioasă', enabled: false, categoryId: 'finish' },
  { id: 'c', text: 'Protecție colțuri', enabled: true, categoryId: 'pack' },
  { id: 'd', text: 'Ambalare individuală', enabled: false, categoryId: 'pack' },
] });
test('single-choice selection is exclusive within its category, multiple-choice selections remain independent', () => {
  let next = rules.setQuoteRuleEnabled(categorized(), 'b', true);
  assert.equal(next.custom.find(rule => rule.id === 'a').enabled, false);
  assert.equal(next.custom.find(rule => rule.id === 'b').enabled, true);
  assert.equal(next.custom.find(rule => rule.id === 'c').enabled, true);
  next = rules.setQuoteRuleEnabled(next, 'd', true);
  assert.equal(next.custom.filter(rule => rule.categoryId === 'pack' && rule.enabled).length, 2);
  assert.equal(next.custom.find(rule => rule.id === 'b').enabled, true);
  next = rules.setQuoteRuleEnabled(next, 'b', false);
  assert.equal(next.custom.filter(rule => rule.categoryId === 'finish' && rule.enabled).length, 0);
});
test('built-in and custom rules share category exclusivity, including moves and mode changes', () => {
  let next = rules.moveQuoteBuiltinRule({ ...categorized(), completeQuantities: true }, 'completeQuantities', 'finish');
  assert.equal(next.completeQuantities, true); assert.equal(next.custom[0].enabled, false);
  next = rules.setQuoteRuleEnabled(next, 'b', true);
  assert.equal(next.completeQuantities, false); assert.equal(next.custom[1].enabled, true);
  next = rules.moveQuoteBuiltinRule({ ...next, laborEnabled: true }, 'laborEnabled', 'finish');
  assert.equal(next.laborEnabled, true); assert.equal(next.custom[1].enabled, false);
  next = rules.moveQuoteBuiltinRule(next, 'laborEnabled', null);
  next = rules.setQuoteRuleEnabled(next, 'a', true);
  assert.equal(next.laborEnabled, true); assert.equal(next.custom[0].enabled, true);
  next.categories[0].mode = 'multiple'; next = rules.moveQuoteBuiltinRule(next, 'laborEnabled', 'finish');
  assert.equal(next.laborEnabled, true); assert.equal(next.custom[0].enabled, true);
  next.categories[0].mode = 'single'; next = rules.enforceSingleQuoteChoices(next);
  assert.equal(Number(next.laborEnabled) + next.custom.filter(rule => rule.categoryId === 'finish' && rule.enabled).length, 1);
  assert.equal(rules.restoreQuoteRules(plain(next)).builtinCategories.laborEnabled, 'finish');
});
test('moving an active rule into a single-choice category deselects its old selection without changing other categories', () => {
  const next = rules.moveQuoteRule(categorized(), 'c', 'finish');
  assert.equal(next.custom.find(rule => rule.id === 'a').enabled, false);
  assert.equal(next.custom.find(rule => rule.id === 'c').enabled, true);
  assert.equal(next.custom.find(rule => rule.id === 'c').categoryId, 'finish');
  const moved = rules.moveQuoteRule(next, 'c', null);
  assert.equal(moved.custom.find(rule => rule.id === 'c').enabled, true);
  assert.equal(moved.custom.find(rule => rule.id === 'c').categoryId, null);
});
test('category restoration persists collapse state and enforces single-choice on conflicting saved or forged payloads', () => {
  const input = categorized(); input.custom[1].enabled = true;
  const restored = rules.restoreQuoteRules(plain(input));
  assert.equal(restored.categories[0].collapsed, true);
  assert.equal(restored.custom.filter(rule => rule.categoryId === 'finish' && rule.enabled).length, 1);
  assert.equal(restored.custom[0].enabled, true);
  assert.equal(rules.activeQuoteRules(restored), 2);
  assert.equal(rules.restoreQuoteRules({ custom: [{ id: 'legacy', text: 'Regulă veche', enabled: true }] }).custom[0].categoryId, null);
  const removed = rules.restoreQuoteRules({ ...input, categories: [] });
  assert.equal(removed.custom.length, 4); assert(removed.custom.every(rule => rule.categoryId === null));
  for (const categories of [[{ id: 'x', name: 'Tip invalid', mode: 'invalid' }], [{ id: 'x', name: '', mode: 'single' }], [{ id: 'x', name: 'A', mode: 'single' }, { id: 'x', name: 'B', mode: 'multiple' }]]) assert.throws(() => rules.restoreQuoteRules({ categories }));
});
test('opening an old quote keeps the current rule library and categories while restoring valid selections', () => {
  const current = categorized(), saved = { ...rules.DEFAULT_QUOTE_RULES, custom: current.custom.map(rule => ({ id: rule.id, text: rule.text, enabled: true })) };
  const restored = rules.restoreSavedQuoteSelections(current, saved);
  assert.equal(restored.categories[0].name, 'Finisare'); assert.equal(restored.categories[0].collapsed, true);
  assert.equal(restored.custom.filter(rule => rule.categoryId === 'finish' && rule.enabled).length, 1);
  assert.equal(restored.custom.filter(rule => rule.categoryId === 'pack' && rule.enabled).length, 2);
  const source = snapshot(); source.rules = current;
  const store = storage(); drafts.saveQuoteDraft(store, 'sales', 'Cu categorii', source);
  const loaded = drafts.readQuoteDraftLibrary(store, 'sales')[0].snapshot.rules;
  assert.deepEqual(plain(loaded.categories), plain(current.categories));
  assert.equal(loaded.custom[0].categoryId, 'finish');
});
const data = () => ({ ...quick.EMPTY_QUICK_DRAFT, description: 'Descriere încă incompletă', client: '', items: [{ ...quick.newQuickItem(), id: 'one', name: 'Produs în lucru', rows: [
  { ...quick.newQuickRow('materiale'), name: 'Material', quantity: 100, unit: 'mp' },
  { ...quick.newQuickRow('procese'), name: 'Manoperă', quantity: 4, unit: 'ore' },
  { ...quick.newQuickRow('ambalare'), name: 'Cutie', quantity: 1, unit: 'buc' },
  { ...quick.newQuickRow('materiale'), name: 'Necunoscut', quantity: null },
] }] });
test('rules validate percentages, whole workforce counts and reusable custom entries', () => {
  assert.equal(rules.activeQuoteRules(rules.restoreQuoteRules(null)), 0);
  for (const value of [{ marginPercent: -1 }, { marginPercent: Infinity }, { marginPercent: 1001 }, { laborPeople: 0 }, { laborPeople: 1.5 }, { custom: Array(31).fill({}) }, { custom: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] }]) assert.throws(() => rules.restoreQuoteRules(value));
  const config = rules.restoreQuoteRules({ ...options(), ignoreWarehouse: true, completeQuantities: true, laborEnabled: true, laborPeople: 3, custom: [{ id: 'one', text: 'Protecție pentru transport', enabled: true }, { id: 'two', text: 'Inactivă', enabled: false }] });
  assert.equal(rules.activeQuoteRules(config), 5); assert.equal(config.custom.length, 2);
  const instructions = rules.quoteRuleInstructions(config);
  assert(instructions.includes('3 persoane')); assert(instructions.includes('NETE')); assert(instructions.includes('COMPLETEAZĂ TOATE')); assert(instructions.includes('IGNORĂ MAGAZIA'));
});
test('material reserve is applied once, rounded appropriately and removed or replaced without compounding', () => {
  const original = data(), first = rules.applyQuoteMargins(original, options()), again = rules.applyQuoteMargins(first, options());
  assert.equal(first.items[0].rows[0].quantity, 110); assert.equal(first.items[0].rows[1].quantity, 4);
  assert.equal(first.items[0].rows[2].quantity, 2); assert.equal(first.items[0].rows[3].quantity, null);
  assert.deepEqual(plain(first), plain(again));
  const changed = rules.applyQuoteMargins(first, { ...options(), marginPercent: 20 }); assert.equal(changed.items[0].rows[0].quantity, 120);
  const removed = rules.applyQuoteMargins(changed, { ...options(), marginEnabled: false }); assert.equal(removed.items[0].rows[0].quantity, 100);
  assert.equal(original.items[0].rows[0].quantity, 100);
});
test('reserve survives restoration and lot resizing; manual edits become final quantities', () => {
  const first = rules.applyQuoteMargins(data(), options()), restored = quick.restoreQuickDraft(plain(first));
  assert.equal(rules.stripQuoteMargins(restored).items[0].rows[0].quantity, 100);
  const resized = { ...restored, items: [quick.resizeQuickItem(restored.items[0], 2)] };
  assert.equal(resized.items[0].rows[0].quantity, 220); assert.equal(rules.stripQuoteMargins(resized).items[0].rows[0].quantity, 200);
  const edited = quick.editQuickRow(restored, 'one', { ...restored.items[0].rows[0], quantity: 115 });
  assert.equal(edited.items[0].rows[0].estimateMargin, undefined);
  assert.equal(rules.applyQuoteMargins(edited, options()).items[0].rows[0].quantity, 115);
  const manuallyLinked = { ...restored.items[0].rows[0], manualFields: ['source'] };
  const priceOnly = quick.editQuickRow(restored, 'one', { ...manuallyLinked, price: 45, priceSource: 'manual' });
  assert.equal(rules.stripQuoteMargins(priceOnly).items[0].rows[0].quantity, 100, 'Editing only price keeps the reserve provenance');
});
test('geometry remains exportable when the material reserve adds sheets, but rejects an unrelated count', () => {
  const original = data(), item = original.items[0]; item.quantity = 10;
  item.rows = [{ ...item.rows[0], catalogId: 'pvc', formatId: 'sheet', unit: 'buc', price: 10, layout: { width: 500, height: 500, sheetWidth: 2000, sheetHeight: 1000, margin: 0, gap: 0, rotate: true }, quantity: 2 }];
  const adjusted = rules.applyQuoteMargins(original, options());
  assert.equal(adjusted.items[0].rows[0].quantity, 2); assert.equal(quick.quickItemErrors(adjusted.items[0]).length, 0);
  adjusted.items[0].rows[0].quantity = 4; assert(quick.quickItemErrors(adjusted.items[0]).length > 0);
});
const snapshot = () => ({ draft: data(), history: [], currency: 'EUR', rate: 5, costs: { total: 1.25, requests: 20, unknown: 1 }, rules: { ...options(), custom: [{ id: 'transport', text: 'Protecție transport', enabled: true }] }, prompt: 'Mesaj încă netrimis' });
test('named drafts preserve image metadata and costs without storing base64 binaries in localStorage', () => {
  const source = snapshot();
  source.images = [{ id: 'image-1', prompt: 'Stand', size: '1024x1024', quality: 'low', productId: 'one', includePdf: true, createdAt: '2026-11-03T10:00:00Z', dataUrl: 'data:image/jpeg;base64,DO_NOT_STORE' }];
  source.history = [{ role: 'assistant', text: 'Imagine generată', imageId: 'image-1', usage: imageTools.quoteImageUsage({ usage: { input_tokens: 50, input_tokens_details: { text_tokens: 10, image_tokens: 40 }, output_tokens: 50 } }) }];
  const restored = drafts.restoreQuoteSnapshot(source);
  assert.equal(restored.images[0].includePdf, true); assert.equal(restored.images[0].productId, 'one'); assert.equal(restored.history[0].imageId, 'image-1');
  assert(!JSON.stringify(restored).includes('DO_NOT_STORE')); assert.equal(restored.costs.total, 1.25);
  const store = storage(); drafts.saveQuoteDraft(store, 'sales', 'Cu imagine', source);
  assert.equal(drafts.readQuoteDraftLibrary(store, 'sales')[0].snapshot.images[0].id, 'image-1');
  assert.equal(imageTools.restoreQuoteImages([...source.images, ...source.images]).length, 1);
  assert.equal(imageTools.quoteImageUsage({ usage: { input_tokens: 50, input_tokens_details: { text_tokens: 10, image_tokens: 30 }, output_tokens: 50 } }).estimatedUsd, null);
});
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; };
test('named incomplete drafts preserve blanks, prompt, costs and rules independently per project and user', () => {
  const store = storage(), first = drafts.saveQuoteDraft(store, 'sales', 'Proiect incomplet', snapshot());
  drafts.saveQuoteDraft(store, 'sales', 'Alt proiect', { ...snapshot(), prompt: 'Alt mesaj' });
  const library = drafts.readQuoteDraftLibrary(store, 'sales'); assert.equal(library.length, 2);
  const saved = library.find(entry => entry.id === first.id).snapshot;
  assert.equal(saved.draft.items[0].rows[0].price, null); assert.equal(saved.draft.items[0].rows[3].quantity, null);
  assert.equal(saved.prompt, 'Mesaj încă netrimis'); assert.equal(saved.costs.total, 1.25); assert.equal(saved.costs.requests, 20); assert.equal(saved.rules.custom[0].text, 'Protecție transport');
  assert.equal(drafts.readQuoteDraftLibrary(store, 'other').length, 0);
  drafts.saveQuoteDraft(store, 'sales', 'Actualizat', snapshot(), first.id); assert.equal(drafts.readQuoteDraftLibrary(store, 'sales').length, 2);
  drafts.deleteQuoteDraft(store, 'sales', first.id); assert.equal(drafts.readQuoteDraftLibrary(store, 'sales').length, 1);
});
test('quota failures or corrupted draft libraries never overwrite saved projects', () => {
  const store = storage(); drafts.saveQuoteDraft(store, 'sales', 'Original', snapshot());
  const before = store.getItem(drafts.quoteDraftLibraryKey('sales'));
  assert.throws(() => drafts.saveQuoteDraft({ ...store, setItem: () => { throw new Error('QuotaExceededError'); } }, 'sales', 'Nou', snapshot()));
  assert.equal(store.getItem(drafts.quoteDraftLibraryKey('sales')), before);
  store.setItem(drafts.quoteDraftLibraryKey('sales'), '{broken');
  assert.throws(() => drafts.saveQuoteDraft(store, 'sales', 'Nou', snapshot())); assert.equal(store.getItem(drafts.quoteDraftLibraryKey('sales')), '{broken');
});
