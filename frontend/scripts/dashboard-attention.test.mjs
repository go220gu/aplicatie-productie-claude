import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function load(file, imports = {}) {
  const result = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: result, exports: result.exports, Date, Map, Set, require: name => { assert(name in imports, name); return imports[name]; },
  });
  return result.exports;
}
const week = load('lib/calendarWeek.ts'), machines = load('lib/machineCalendar.ts', { '@/lib/calendarWeek': week });
const standalone = load('lib/machineStandaloneTasks.ts', { '@/lib/machineCalendar': machines });
const { dashboardAttentionLists: lists } = load('lib/dashboardAttention.ts', { './machineCalendar': machines, './machineStandaloneTasks': standalone });
const today = '2026-11-09', tags = [{ id: 'cnc', nume: 'CNC' }, { id: 'new', nume: 'CNC Nou' }];
const order = (id, extra = {}) => ({ id, titlu: id, client: 'Client', status: 'in_lucru', termen_limita: '2026-11-08', ...extra });
const plain = value => JSON.parse(JSON.stringify(value));

test('late orders use calendar days, ignore missing/invalid/TBD dates and omit closed orders and quotations', () => {
  const rows = [order('late'), order('today', { termen_limita: today + 'T00:00:00Z' }), order('future', { termen_limita: '2026-11-10' }), order('tbd', { tip_deadline: 'tbd' }), order('missing', { termen_limita: '' }), order('bad', { termen_limita: '2026-02-31' }), ...['livrat', 'anulata', 'cotatie'].map(status => order(status, { status }))];
  assert.deepEqual(plain(lists(rows, [], [], today).late.map(row => row.id)), ['late']);
});
test('price status resolves configured names and keeps its stable legacy code', () => {
  const result = lists([order('custom', { status: 'preturi_custom' }), order('legacy', { status: 'necesar_preturi' }), order('other')], [], [], today, [{ slug: 'preturi_custom', nume: 'Necesar prețuri' }]);
  assert.deepEqual(plain(result.prices.map(row => row.id)), ['custom', 'legacy']);
});
test('problems count operations once, use exact machine ownership and retain unresolved flags on finished work', () => {
  const input = [order('job', { planificare_resurse: { CNC: { status: 'paused', problem_active: true }, CNC__second: { status: 'problem' }, 'CNC Nou__task_a': { status: 'finished', problem_active: true }, CNC__resolved: { status: 'paused', problem_active: false }, CNC__invalid: null } }), order('closed', { status: 'livrat', planificare_resurse: { CNC: { status: 'problem' } } })];
  const result = lists(input, [], [...tags, tags[0]], today).problems;
  assert.equal(result.length, 3);
  assert.equal(result.find(row => row.id.endsWith('CNC Nou__task_a')).machine, 'CNC Nou');
});
test('standalone task problems appear without creating a synthetic order link', () => {
  const record = { id: 'free', group_id: 'machine-task:cnc', text: 'Task liber', day: today, slot: 0, notes: JSON.stringify({ version: 1, details: 'Date', plan: { start: today, end: today, status: 'problem', problem_desc: 'Fără fișier' } }) };
  const result = lists([], [record, { ...record, id: 'bad', notes: 'invalid' }], tags, today).problems;
  assert.equal(result.length, 1); assert.equal(result[0].orderId, undefined); assert.equal(result[0].title, 'Task liber'); assert.equal(result[0].detail, 'Fără fișier');
});
test('procurement counts positive named rows from saved active lists, without merging different orders or units', () => {
  const rows = [{ nume: 'PVC', cantitate: 2, format: 'mp', status: 'necomandat' }, { nume: 'PVC', cantitate: '1,5', format: 'buc' }, { nume: 'Done', cantitate: 2, status: 'stoc' }, { nume: 'Ordered', cantitate: 2, status: 'comandat' }, { nume: 'Zero', cantitate: 0, status: 'necomandat' }, { nume: '', cantitate: 2, status: 'necomandat' }];
  const input = [order('one', { status_flux: { aprovizionare: 'in_curs' }, necesar_aprovizionare: JSON.stringify(rows) }), order('two', { status_flux: { aprovizionare: 'oprit' }, necesar_aprovizionare: [rows[0]] }), order('inactive', { necesar_aprovizionare: rows }), order('bad', { status_flux: { aprovizionare: 'in_curs' }, necesar_aprovizionare: 'bad json' })];
  const result = lists(input, [], [], today).supplies;
  assert.equal(result.length, 3); assert.equal(result[1].quantity, 1.5); assert.equal(result[2].orderId, 'two');
});
test('repeated order records cannot inflate counts and classification never mutates records', () => {
  const row = order('one'), input = [row, row], before = JSON.stringify(input);
  assert.equal(lists(input, [], [], today).late.length, 1); assert.equal(JSON.stringify(input), before);
});
