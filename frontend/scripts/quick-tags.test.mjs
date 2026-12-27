import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../lib/quickTags.ts', import.meta.url), 'utf8');
const lib = {};
new Function('exports', ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText)(lib);
const tags = [
  { nume: 'Print', tip: 'utilaj' }, { nume: 'Paul', tip: 'persoana' },
  { nume: 'Proiectare', category: 'utilaj' }, { nume: 'Proiect', tip: 'comanda' },
  { nume: 'Polizare', tip: 'utilaj', activ: false },
];
const options = (kind, input, existing = []) => lib.quickTagOptions(tags, kind, input, existing);

test('quick tags default to departments and keep the original PocketBase fields', () => {
  assert.equal(lib.tagField(lib.defaultTagKind), 'tags_utilaje');
  assert.equal(lib.tagField('persoana'), 'tags_persoane');
  assert.deepEqual(options(lib.defaultTagKind, 'p').suggestions, ['Print', 'Proiectare']);
  assert.deepEqual(options('persoana', 'p').suggestions, ['Paul']);
});
test('typed names cannot move a person to a department or the reverse', () => {
  assert.equal(options('utilaj', ' Paul ').value, '');
  assert.equal(options('persoana', 'print').value, '');
  assert.equal(options('utilaj', 'Proiect').value, '');
  assert.equal(options('utilaj', 'Polizare').value, '');
  assert.equal(options('utilaj', ' print ').value, 'Print');
  assert.equal(options('persoana', '  Dana ').value, 'Dana');
  assert.equal(options('utilaj', '  ').value, '');
});
test('duplicates are excluded and same-name tags retain their own category', () => {
  assert.equal(options('utilaj', 'Print', ['PRINT']).duplicate, true);
  assert.deepEqual(options('utilaj', 'p', ['PRINT']).suggestions, ['Proiectare']);
  const mixed = [...tags, { nume: 'Paul', tip: 'utilaj' }];
  for (const kind of ['persoana', 'utilaj']) {
    assert.equal(lib.quickTagOptions(mixed, kind, 'paul', []).value, 'Paul');
  }
});
