import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';

function load(path, imports = {}, globals = {}) {
  const compiledModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, AbortController, AbortSignal, setTimeout, clearTimeout, FormData, ...globals });
  return compiledModule.exports;
}
const helper = load('../lib/requestTimeout.ts');
const features = load('../lib/appFeatures.ts');
const imports = { react: React, 'react/jsx-runtime': jsxRuntime, '@/lib/pocketbase': { default: { authStore: { token: 'fixture-only' } } }, '@/context/AuthProvider': {}, '@/lib/appFeatures': features, '@/lib/appFeatureRuntime': {}, '@/lib/requestTimeout': helper };
// The provider imports these for React effects outside requestAppFeatures.
Object.assign(imports, {
  '@/lib/settingsRefresh': {},
  '@/lib/runtimeUiSettings': {},
  '@/lib/uiTypography': {},
});
const caller = () => new AbortController();

test('reproduces the old pre-fetch failure when AbortSignal.any is absent, while the patched request succeeds', async () => {
  const legacy = { timeout: AbortSignal.timeout.bind(AbortSignal) }; let calls = 0;
  const globals = { AbortSignal: legacy, fetch: async (url, options) => { calls++; assert.equal(url, '/api/app-features'); assert(options.signal instanceof AbortSignal); return { ok: true, status: 200, json: async () => ({ flags: {}, revision: 1, canManage: false }) }; } };
  // Exact request construction used before this fix; no browser fetch can occur.
  assert.throws(() => vm.runInNewContext("fetch('/api/app-features', { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })", { ...globals, signal: caller().signal }), /AbortSignal.any/); assert.equal(calls, 0);
  const current = load('../context/AppFeaturesProvider.tsx', imports, globals);
  const result = await current.requestAppFeatures(undefined, caller().signal); assert.equal(calls, 1); assert.equal(result.flags.explorerIntegration, true); assert.equal(result.canManage, false);
});
test('feature loading also works without AbortSignal.timeout and reports HTTP errors without enabling failed configuration', async () => {
  let status = 200;
  const api = load('../context/AppFeaturesProvider.tsx', imports, { AbortSignal: {}, fetch: async () => ({ ok: status === 200, status, json: async () => status === 200 ? { flags: { explorerIntegration: false } } : { error: 'Fixture denied' } }) });
  assert.equal((await api.requestAppFeatures()).flags.explorerIntegration, false);
  status = 403; await assert.rejects(api.requestAppFeatures(), /HTTP 403: Fixture denied/);
});
test('caller cancellation aborts the underlying request', async () => {
  const source = caller();
  const request = helper.withRequestTimeout(1000, source.signal, signal => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('fixture abort')), { once: true })));
  source.abort(); await assert.rejects(request, /fixture abort/);
});
test('an already cancelled request never starts its operation', async () => {
  const source = caller(); source.abort(); let called = false;
  await assert.rejects(helper.withRequestTimeout(1000, source.signal, async () => { called = true; }), error => error.name === 'AbortError'); assert.equal(called, false);
});
test('deadline aborts work and yields a readable timeout error', async () => {
  await assert.rejects(helper.withRequestTimeout(15, undefined, signal => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('fixture aborted'))))), error => error.name === 'TimeoutError');
});
test('completion and failure both clear deadline timers and remove source listeners', async () => {
  let started = 0, cleared = 0, added = 0, removed = 0;
  const source = { aborted: false, addEventListener: () => added++, removeEventListener: () => removed++ };
  const tracked = load('../lib/requestTimeout.ts', {}, { setTimeout: () => ++started, clearTimeout: () => cleared++ });
  assert.equal(await tracked.withRequestTimeout(100, source, async () => 42), 42);
  await assert.rejects(tracked.withRequestTimeout(100, source, async () => { throw Error('fixture network'); }), /fixture network/);
  assert.equal(started, 2); assert.equal(cleared, 2); assert.equal(added, 2); assert.equal(removed, 2);
});
test('workflow and dependency requests use the same compatible cancellation path', async () => {
  const paths = [], globals = { AbortSignal: {}, fetch: async (url, options) => { paths.push(url); assert(options.signal instanceof AbortSignal); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } };
  const workflow = load('../lib/workflowClient.ts', { ...imports, './workflows': {} }, globals);
  const dependency = load('../lib/operationDependencyClient.ts', { ...imports, './operationDependencies': {} }, globals);
  await workflow.workflowRequest({ action: 'read' }, caller().signal); await dependency.operationDependencyRequest({ action: 'check' }, caller().signal);
  assert.deepEqual(paths, ['/api/workflows', '/api/operation-dependencies']);
});
