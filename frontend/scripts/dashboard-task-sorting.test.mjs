import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../app/panou/page.tsx', import.meta.url), 'utf8');
const start = source.indexOf("      if (taskSortMode === 'custom' && taskCustomOrder.length > 0)");
const end = source.indexOf('      // Elimină duplicate după id', start);
assert(start > 0 && end > start);
const code = ts.transpileModule(`function sort(filtered, taskSortMode, taskSortDirection, taskCustomOrder, statusDefs) { ${source.slice(start, end)} return filtered; }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const sort = vm.runInNewContext(`${code}; sort`);
const records = [
  { id: 'a', created: '2026-11-10', termen_limita: '2026-11-15', ibee_id: '90', client: 'Zulu', prioritate: 'standard', status: 'new', expand: { agent_vanzari_ref: { nume: 'Zoe' } } },
  { id: 'b', created: '2026-11-01', termen_limita: '2026-11-14', ibee_id: '100', client: 'Alpha', prioritate: 'urgent', status: 'active', expand: { agent_vanzari_ref: { nume: 'Ana' } } },
];
const ids = (mode, dir = 'asc', custom = []) => Array.from(sort(structuredClone(records), mode, dir, custom, [{ slug: 'active' }, { slug: 'new' }]), row => row.id);
test('Dashboard sorts all order-list fields in both directions', () => {
  for (const [mode, first] of [['created','b'], ['deadline','b'], ['ibee_id','a'], ['client','b'], ['agent','b'], ['prioritate','a'], ['status','b']]) {
    assert.equal(ids(mode)[0], first, mode);
    assert.deepEqual(ids(mode, 'desc'), ids(mode).reverse(), `${mode} descending`);
  }
});
test('Manual ordering remains independent of direction', () => {
  assert.deepEqual(ids('custom', 'asc', ['b','a']), ['b','a']);
  assert.deepEqual(ids('custom', 'desc', ['b','a']), ['b','a']);
});
test('Optional sorting fields do not break the dashboard', () => {
  for (const mode of ['agent', 'created', 'ibee_id', 'prioritate']) assert.equal(sort([{ id: 'empty' }, ...structuredClone(records)], mode, 'asc', [], []).length, 3);
});
