import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const rad = path.resolve(import.meta.dirname, '..'), module = new Map();
const incarca = f => { const p = path.join(rad, f); if (module.has(p)) return module.get(p); const m = { exports: {} }; module.set(p, m.exports); const cod = ts.transpileModule(fs.readFileSync(p, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText; vm.runInNewContext(cod, { module: m, exports: m.exports, require: n => incarca(path.relative(rad, path.resolve(path.dirname(p), n)) + '.ts') }); return m.exports; };
const { CAPITOLE, FLUX, ROLURI_GHID, CAPITOL_GHID, cautaGhid } = incarca('lib/ghid.ts'), { pageTours } = incarca('lib/pageTours.ts'), { TUTORIAL_VERSIONS, ...modele } = incarca('lib/guidedTours.ts'), { fieldTours } = incarca('lib/fieldTours.ts'), { DETALII_GHID, cuDetalii } = incarca('lib/detaliiGhiduri.ts');
const surse = [], aduna = d => { for (const x of fs.readdirSync(path.join(rad, d), { withFileTypes: true })) { const p = path.join(d, x.name); if (x.isDirectory()) aduna(p); else if (/\.tsx$/.test(x.name)) surse.push(fs.readFileSync(path.join(rad, p), 'utf8')); } }; aduna('app'); aduna('components'); const tot = surse.join('\n');
const DA = { readOnly: false, searchShortcut: 'x', embedded: true, canOpenContext: true, articlePreview: true, history: false, filtersHidden: false, canSchedule: true, newOrder: false, surveyOrder: false, expanded: true, orderedEnabled: true, receiptsEnabled: true, canReceive: true, canInvoice: true, showIgnored: false, editing: false, machineLocked: false, hasMachine: true, dependenciesEnabled: true, milestonesEnabled: true };
const toate = { ...pageTours, ...fieldTours, ...Object.fromEntries(['calendar', 'orders', 'orderSheet', 'procurement', 'orderedMaterials', 'warehouse', 'operator'].map(id => [id, modele[`${id}Tour`](DA)])) };

test('manualul trimite numai la capitole și pagini care există', () => {
  const id = new Set(CAPITOLE.map(c => c.id)); assert.equal(id.size, CAPITOLE.length);
  for (const f of FLUX) assert.ok(id.has(f.capitol), f.id);
  for (const r of ROLURI_GHID) { assert.ok(r.pasi.length >= 3); for (const c of r.capitole) assert.ok(id.has(c), `${r.id}: ${c}`); }
  for (const c of CAPITOLE) { assert.ok(c.pasi.length >= 2 && c.rezumat, c.id); if (c.href) assert.ok(fs.existsSync(path.join(rad, 'app', c.href, 'page.tsx')), c.href); }
});
test('fiecare ghid are capitolul lui și fiecare ghid înregistrat există', () => {
  assert.deepEqual(Object.keys(toate).sort(), Object.keys(TUTORIAL_VERSIONS).sort());
  for (const t of Object.keys(toate)) assert.ok(CAPITOLE.some(c => c.id === CAPITOL_GHID[t]), t);
});
test('paginile chiar pornesc ghidul lor, iar ancorele sunt în pagini', () => {
  for (const [id, t] of Object.entries(pageTours)) {
    assert.ok(tot.includes(`ghid="${id}"`) || tot.includes(`GhidPagina id="${id}"`) || (id === 'request' && tot.includes(`'request'`)), `${id} nu este pornit de nicio pagină`);
    for (const p of t.steps) for (const s of p.selectors) for (const [, a] of s.matchAll(/data-tour="([^"]+)"/g)) assert.ok(tot.includes(`data-tour="${a}"`) || tot.includes(`ancora="${a}"`), `${id}/${p.id}: ${a}`);
  }
});
test('amănuntele se leagă de pași existenți și nu îi repetă', () => {
  for (const cheie of Object.keys(DETALII_GHID)) { const [t, p] = cheie.split('/'); const pas = toate[t]?.steps.find(x => x.id === p); assert.ok(pas, cheie); assert.ok(!DETALII_GHID[cheie].includes(pas.description)); }
  assert.ok(cuDetalii(toate.calendar).steps.find(p => p.id === 'entry').points.some(x => x.includes('doar când apeși „Livrat”')));
});
test('căutarea ignoră diacriticele și pune întâi titlurile', () => {
  assert.equal(cautaGhid('magazie')[0].id, 'magazie'); assert.ok(cautaGhid('oferta revizie').some(c => c.id === 'oferte')); assert.equal(cautaGhid('zzzqqq').length, 0); assert.equal(cautaGhid('  ').length, CAPITOLE.length);
});
