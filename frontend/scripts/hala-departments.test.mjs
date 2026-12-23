import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
function load(file, imports) {
  const testModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: testModule, exports: testModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, Date, console });
  return testModule.exports;
}
const week = load('lib/calendarWeek.ts', {}), calendar = load('lib/machineCalendar.ts', { '@/lib/calendarWeek': week });
const helpers = load('lib/halaDepartments.ts', { './machineCalendar': calendar });
const tags = [
  { id: 'denis', nume: 'Denis P.', tip: 'persoana', user_associated: 'user-denis' },
  { id: 'dona', nume: 'Dona C.', tip: 'persoana', user_associated: 'user-dona' },
  { id: 'electrical', nume: 'Electrica', tip: 'utilaj', activ: true, linked_operators: ['denis', 'dona'] },
  { id: 'branding', nume: 'Branding', tip: 'utilaj', activ: true, linked_operators: ['denis'] },
  { id: 'branding-xl', nume: 'Branding XL', tip: 'utilaj', activ: true, linked_operators: ['dona'] },
];
const order = { id: 'order', tags_persoane: ['Denis P.', 'Dona C.'], tags_utilaje: ['Electrica', 'Branding'], planificare_resurse: {} };
test('Responsibilities are the intersection of order departments and user membership', () => {
  for (const [user, expected] of [['user-denis', ['Electrica', 'Branding']], ['user-dona', ['Electrica']]]) {
    const machines = helpers.halaUserMachines(tags, user, []);
    assert.deepEqual(Array.from(helpers.halaOrderDepartments(order, machines, tags), tag => tag.nume), expected);
  }
  assert.equal(helpers.halaOrderIncluded(order, tags, 'unrelated', []), false);
  assert.equal(helpers.halaOrderIncluded({ id: 'direct', tags_persoane: ['Denis P.'] }, tags, 'user-denis', []), true);
  assert.equal(helpers.halaUserMachines(tags, 'assigned-only', ['electrical'])[0].id, 'electrical');
  assert.equal(helpers.halaUserMachines([...tags, { id: 'retired', nume: 'Old', tip: 'utilaj', activ: false }], 'assigned-only', ['retired']).length, 0);
});
test('Expanded links and recursive person tags work, while cycles terminate', () => {
  const expanded = [{ id: 'machine', nume: 'Department', tip: 'utilaj', expand: { linked_operators: [{ id: 'person', user_associated: ['one', 'two'] }] } }];
  assert.equal(helpers.halaUserMachines(expanded, 'two', []).length, 1);
  const cyclic = [{ id: 'machine', nume: 'Cycle', tip: 'utilaj', linked_operators: ['person'] }, { id: 'person', tip: 'persoana', linked_operators: ['machine'] }];
  assert.equal(helpers.halaUserMachines(cyclic, 'nobody', []).length, 0);
});
test('Plan ownership uses the longest machine name and exposes repeated operations separately', () => {
  const planned = { id: 'order', planificare_resurse: { Branding: { status: 'running', progress: 25 }, Branding__second: { status: 'paused', progress: 50 }, 'Branding XL': { status: 'idle' } } };
  const rows = helpers.halaDepartmentRows(planned, helpers.halaUserMachines(tags, 'user-denis', []), tags);
  assert.equal(rows.length, 2); assert(rows.every(row => row.machine.nume === 'Branding'));
  assert.deepEqual(Array.from(rows, row => row.progress), [25, 50]);
});
test('Saved graph instructions and task bindings are displayed without duplicate plan rows', () => {
  const planned = { ...order, planificare_resurse: { Electrica: { status: 'running', progress: 35, start: '2026-12-07' } } };
  const view = { nodes: [{ id: 'node', machineId: 'electrical', label: 'Montaj LED', instructions: 'Verifică polaritatea', status: 'running', progress: 35, scheduled: true, problem: false, start: '2026-12-07', end: '2026-12-07', binding: { type: 'order', orderId: 'order', key: 'Electrica' } }] };
  const rows = helpers.halaDepartmentRows(planned, helpers.halaUserMachines(tags, 'user-dona', []), tags, view);
  assert.equal(rows.length, 1); assert.equal(rows[0].nodeId, 'node'); assert.equal(rows[0].instructions, 'Verifică polaritatea');
});
test('Cards render four independent mobile actions for each assigned department', () => {
  const Component = load('components/HalaDepartmentActions.tsx', {
    react: React, 'react/jsx-runtime': jsx, 'lucide-react': Object.fromEntries(['AlertTriangle', 'Check', 'Pause', 'Play', 'X'].map(name => [name, () => null])),
    '@/lib/pocketbase': { default: {} }, '@/context/WorkflowProvider': { useWorkflow: () => ({}) }, '@/lib/halaDepartments': helpers,
    '@/lib/workflowClient': {}, '@/lib/halaOperationsClient': {}, '@/lib/notifications': {}, '@/context/AppFeaturesProvider': { useAppFeature: () => true },
  }).default;
  for (const [user, buttons] of [['user-denis', 8], ['user-dona', 4]]) {
    const html = renderToStaticMarkup(React.createElement(Component, { order, machines: helpers.halaUserMachines(tags, user, []), tags, canEdit: true, onSaved() {} }));
    const body = html.split('<dialog')[0];
    assert.equal((body.match(/<button/g) || []).length, buttons);
    assert(body.includes('Electrica')); if (user === 'user-denis') assert(body.includes('Branding')); else assert(!body.includes('Branding'));
    assert(body.includes('Pornește')); assert(body.includes('Pauză')); assert(body.includes('Terminat')); assert(body.includes('Problemă'));
    assert(!body.includes('<a'), 'Actions cannot be nested inside a navigation link');
  }
});
