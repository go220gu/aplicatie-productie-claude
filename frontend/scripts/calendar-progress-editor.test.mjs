import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const tasks = [
  { order: { id: 'command', titlu: 'Display' }, machine: { nume: 'CNC' }, key: 'CNC', plan: { progress: 25 } },
  { order: { id: 'machine-task:zund', _standaloneTaskId: 'zund' }, machine: { nume: 'Zund' }, key: 'Zund', plan: { progress: 50 } },
];
const view = { root: 'command', target: 'command', title: 'Display', nodes: [
  { id: 'cnc', label: 'CNC', machineName: 'CNC', progress: 25, scheduled: true, binding: { type: 'order', orderId: 'command', key: 'CNC' } },
  { id: 'zund', label: 'Zund', machineName: 'Zund', progress: 50, scheduled: true, binding: { type: 'task', taskId: 'zund' } },
  { id: 'print', label: 'Epson', machineName: 'Epson', progress: 0, scheduled: false },
  { id: 'dummy', label: 'Ambalare', machineName: 'Ambalare', kind: 'dummy', dummyState: 'grey' },
] };
function load(file, imports) {
  const testModule = { exports: {} };
  const output = ts.transpileModule(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 }, reportDiagnostics: true });
  assert.equal(output.diagnostics.length, 0);
  const icon = () => null;
  const defaults = {
    react: React, 'react/jsx-runtime': jsx, 'react-dom': { createPortal: content => content },
    'lucide-react': { X: icon, Check: icon, RotateCcw: icon, TriangleAlert: icon },
    '@/components/ui/Anulare': { anunta: () => {} },
    '@/context/QuickProgressProvider': { useQuickProgress: () => ({ allowed: true }) },
    '@/context/AppFeaturesProvider': { useAppFeature: () => true, FeatureGate: ({ children }) => children },
  };
  vm.runInNewContext(output.outputText, { module: testModule, exports: testModule.exports, window: { innerWidth: 1024, innerHeight: 768 }, document: { body: {} }, require: name => { assert(name in { ...defaults, ...imports }, name); return { ...defaults, ...imports }[name]; } });
  return testModule.exports.default;
}
const ProgressEditor = load('components/CalendarProgressEditor.tsx', {
  react: { ...React, useState: initial => React.useState(initial === null ? view : initial) },
  '@/lib/workflowClient': {}, '@/lib/workflows': { orderedWorkflowNodes: nodes => nodes },
  '@/context/WorkflowProvider': { useWorkflowContext: () => null }, '@/hooks/useUnsavedChanges': { default: () => {} },
  '@/components/OperationMilestoneSlider': { default: props => React.createElement('input', { type: 'range', 'aria-label': props['aria-label'], disabled: props.disabled }) },
});
test('all workflow operations render together including unplanned machines and dummy steps, without a dropdown', () => {
  const html = renderToStaticMarkup(React.createElement(ProgressEditor, { target: 'command', operations: tasks, onOperationAction: async () => ({ changed: true }) }));
  for (const id of ['cnc', 'zund', 'print', 'dummy']) assert(html.includes(`data-progress-row="${id}"`));
  assert(html.includes('Neprogramat')); assert(!html.includes('<select'));
  assert.equal((html.match(/>Gata<\/button>/g) || []).length, 2, 'Actions match both legacy and standalone bindings');
  assert.equal((html.match(/aria-pressed="false"/g) || []).length, 2);
  assert(html.includes('aria-label="Progres Epson"'));
});
test('read-only progress remains disabled', () => {
  const html = renderToStaticMarkup(React.createElement(ProgressEditor, { target: 'command', readOnly: true, operations: tasks, onOperationAction: async () => ({ changed: true }) }));
  assert.match(html, /aria-label="Progres Epson" disabled=""/);
});
test('scheduled-only editor also shows all operations directly for users without global progress access', () => {
  const Editor = load('components/CalendarOperationEditor.tsx', {
    '@/context/QuickProgressProvider': { useQuickProgress: () => ({ allowed: false }) },
    '@/components/CalendarProgressEditor': { default: () => null },
    '@/components/OperationDependencies': { DependencyBadge: () => null, DependencySettingsButton: () => null },
    '@/components/OperatorProgressControl': { default: () => React.createElement('span', null, 'slider') },
    '@/lib/machineCalendar': { machineHasProblem: () => false, machineProgress: plan => plan.progress, machineStatus: () => ({ label: 'Programat' }) },
  });
  const html = renderToStaticMarkup(React.createElement(Editor, { tasks, target: 'command', anchor: { left: 0, bottom: 0 }, disabled: false, onClose: () => {}, onAction: async () => ({ changed: true }) }));
  assert(html.includes('CNC')); assert(html.includes('Zund')); assert(!html.includes('<select'));
  assert.equal((html.match(/slider/g) || []).length, 2);
});
