import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../lib');
function load(file, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in imports, name); return imports[name]; }, Date, Promise, console, Buffer });
  return exports;
}
const refresh = load('refreshWork.ts');
const sync = load('settingsRefresh.ts', { './refreshWork': refresh });
const model = load('appFeatures.ts'), typography = load('uiTypography.ts');
class WorkflowIssueError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('A visible idle hour makes one initial settings request plus 60 checks, despite repeated focus events', async () => {
  let now = 0, reads = 0;
  const work = sync.createSettingsRefresh({ now: () => now, isVisible: () => true, read: async () => { reads++; return true; } });
  await work.refresh();
  for (now = 15_000; now <= 3_600_000; now += 15_000) { await work.check(); await work.check(); }
  assert.equal(reads, 61);
});

test('Saves invalidate immediately; hidden/offline changes wait for visibility; failures retry after 15s', async () => {
  let now = 0, reads = 0, visible = true, success = true;
  const work = sync.createSettingsRefresh({ now: () => now, isVisible: () => visible, read: async () => { reads++; return success; } });
  await work.refresh(); now = 1000; await work.invalidate(); assert.equal(reads, 2);
  visible = false; await work.invalidate(); now = 2000; await work.check(); assert.equal(reads, 2);
  visible = true; success = false; await work.check(); assert.equal(reads, 3);
  now = 16_000; await work.check(); assert.equal(reads, 3);
  now = 17_000; success = true; await work.check(); assert.equal(reads, 4);
});

test('Simultaneous saves coalesce and stopping a user session invalidates late responses', async () => {
  let reads = 0, visible = true;
  const pending = deferred(); let isCurrent;
  const work = sync.createSettingsRefresh({ isVisible: () => visible, read: async current => { reads++; isCurrent = current; if (reads === 1) await pending.promise; return current(); } });
  const first = work.refresh(), second = work.invalidate(), third = work.invalidate();
  assert.equal(reads, 1); pending.resolve(); await Promise.all([first, second, third]); assert.equal(reads, 2);
  work.stop(); assert.equal(isCurrent(), false); await work.refresh(); assert.equal(reads, 2);
  const next = sync.createSettingsRefresh({ isVisible: () => true, read: async () => { reads++; return true; } });
  await next.refresh(); assert.equal(reads, 3, 'A new actor does not reuse the previous session cache');
});

function backend() {
  const calls = { access: [], typography: [] };
  const rights = new Map([['admin', { allowed: true, canManage: true, revision: 1 }], ['operator', { allowed: false, canManage: false, revision: 2 }]]);
  const access = async (admin, actor) => { calls.access.push(actor); if (actor === 'error') throw Object.assign(Error('Unavailable'), { status: 503 }); return rights.get(actor); };
  class Typography {
    async effective(actor, permissions) { calls.typography.push(actor.id); assert.equal(permissions, rights.get(actor.id)); return { settings: typography.normalizeTypography({ calendarClient: { size: actor.id === 'admin' ? 19 : 14 } }), revision: 1, canManage: false }; }
  }
  const service = load('server/runtimeUiSettings.ts', {
    '../appFeatures': model, './quickProgressAccess': { quickProgressAccess: access }, './uiTypographyService': { UiTypographyService: Typography },
  });
  return { calls, service };
}

test('Disabled optional features make no typography or quick-access reads', async () => {
  const b = backend();
  const result = await b.service.readRuntimeUiSettings({}, { id: 'operator' }, model.normalizeAppFeatures({ uiTypography: false, calendarOperationEditing: false }));
  assert.equal(b.calls.access.length, 0); assert.equal(b.calls.typography.length, 0);
  assert.equal(result.typography, undefined); assert.equal(result.quickAccess, undefined);
});

test('The combined response shares only request-local rights and keeps each actor profile isolated', async () => {
  const b = backend(), flags = model.normalizeAppFeatures();
  const admin = await b.service.readRuntimeUiSettings({}, { id: 'admin' }, flags);
  const operator = await b.service.readRuntimeUiSettings({}, { id: 'operator' }, flags);
  assert.equal(b.calls.access.length, 2); assert.equal(b.calls.typography.length, 2);
  assert.equal(admin.quickAccess.allowed, true); assert.equal(operator.quickAccess.allowed, false);
  assert.equal(admin.typography.settings.calendarClient.size, 19); assert.equal(operator.typography.settings.calendarClient.size, 14);
  assert.equal(admin.quickAccess.users, undefined); assert.equal(admin.quickAccess.userIds, undefined);
});

test('A failed optional module does not remove company flags or grant editing access', async () => {
  const b = backend(), flags = model.normalizeAppFeatures();
  const result = await b.service.readRuntimeUiSettings({}, { id: 'error' }, flags);
  assert(result.errors.quickAccess); assert(result.errors.typography); assert.equal(result.quickAccess, undefined);
  const partial = await b.service.readRuntimeUiSettings({}, { id: 'admin' }, flags, {
    quickProgressAccess: async () => ({ allowed: true, canManage: true, revision: 1 }),
    typography: async () => { throw Object.assign(Error('Broken typography collection'), { status: 400 }); },
  });
  assert.equal(partial.quickAccess.allowed, true); assert(partial.errors.typography); assert.equal(partial.typography, undefined);
});

test('Typography inheritance reuses access once within a read and still rejects other user profiles', async () => {
  let checks = 0;
  const rights = { allowed: false, canManage: false, revision: 1 };
  const imports = {
    'node:crypto': crypto, '../uiTypography': typography, './workflowIssuesService': { WorkflowIssueError },
    './quickProgressAccess': { quickProgressAccess: async () => { checks++; return rights; }, quickOptional: async () => null },
  };
  const { UiTypographyService } = load('server/uiTypographyService.ts', imports);
  const service = new UiTypographyService({ collection: () => ({ getFullList: async () => [] }) });
  const actor = { id: 'aaaaaaaaaaaaaaa' };
  await service.effective(actor); assert.equal(checks, 1);
  await service.effective(actor, rights); assert.equal(checks, 1, 'Combined API reuses the already verified actor rights');
  await assert.rejects(service.read(actor, { scope: 'user', userId: 'bbbbbbbbbbbbbbb' }), error => error.status === 403);
  assert.equal(checks, 2, 'Access is checked anew on another read, not cached across requests');
});
