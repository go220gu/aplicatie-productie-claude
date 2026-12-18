import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import PocketBase from 'pocketbase';
// Isolated PB, fake accounts. No .env reads or hosted database requests.
const root = path.resolve(import.meta.dirname, '../..'), directory = path.join(root, 'Test_Output', `app-features-${Date.now()}`);
fs.mkdirSync(directory, { recursive: true });
const binary = path.join(root, 'Test_Output/pocketbase-0.40.6/pocketbase.exe');
const args = ['--dir', path.join(directory, 'pb_data'), '--hooksDir', path.join(directory, 'no_hooks')];
const email = 'fixture@example.invalid', password = 'Fixture-App-Features-8206!';
assert.equal(spawnSync(binary, ['superuser', 'upsert', email, password, ...args], { windowsHide: true }).status, 0);
const child = spawn(binary, ['serve', '--http=127.0.0.1:8206', ...args], { windowsHide: true, stdio: 'ignore' });
const admin = new PocketBase('http://127.0.0.1:8206'); admin.autoCancellation(false);
const cache = new Map();
function load(relative, overrides = {}) {
  const filename = path.join(root, 'frontend', relative);
  if (cache.has(filename) && !Object.keys(overrides).length) return cache.get(filename).exports;
  const compiled = { exports: {} }; cache.set(filename, compiled);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: compiled, exports: compiled.exports, require: key => {
    if (key in overrides) return overrides[key];
    if (key === 'node:crypto') return crypto;
    if (key === 'pocketbase') return PocketBase;
    const target = key.startsWith('@/') ? key.slice(2) : path.relative(path.join(root, 'frontend'), path.resolve(path.dirname(filename), key));
    return load(`${target}.ts`);
  }, process, console, Buffer, Request, Response, URL, AbortSignal, fetch });
  return compiled.exports;
}
try {
  for (let i = 0; i < 60; i++) { try { await admin.health.check(); break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); } }
  await admin.collection('_superusers').authWithPassword(email, password);
  await admin.settings.update({ batch: { enabled: true, maxRequests: 200, timeout: 10, maxBodySize: 8388608 } });
  let users; try { users = await admin.collections.getOne('users'); } catch { users = await admin.collections.create({ name: 'users', type: 'auth', fields: [] }); }
  await admin.collections.update(users.id, { fields: [...users.fields, { name: 'roluri', type: 'json' }, { name: 'username', type: 'text' }] });
  await admin.collections.create({ name: 'role_permissions', type: 'base', fields: [{ name: 'role_id', type: 'text' }, { name: 'role_name', type: 'text' }, { name: 'permissions', type: 'json' }] });
  const schemas = JSON.parse(fs.readFileSync(path.join(root, 'pocketbase/workflow-issues/collection.json'), 'utf8').replace(/^\uFEFF/, ''));
  await admin.collections.create(schemas.find(item => item.name === 'workflow_issue_commits'));
  const manager = await admin.collection('users').create({ email: 'manager@example.invalid', password, passwordConfirm: password, roluri: ['sales', 'admin'] });
  const observer = await admin.collection('users').create({ email: 'observer@example.invalid', password, passwordConfirm: password, roluri: ['sales'] });
  const delegated = await admin.collection('users').create({ email: 'delegated@example.invalid', password, passwordConfirm: password, roluri: ['sales', 'configurator'] });
  await admin.collection('role_permissions').create({ role_id: 'configurator', role_name: 'Configurator', permissions: { zona_admin: 'edit' } });
  const model = load('lib/appFeatures.ts'), backend = load('lib/server/appFeaturesService.ts'), service = new backend.AppFeaturesService(admin);
  const actor = { id: manager.id };
  const defaults = await service.read(actor);
  assert.equal(Object.values(defaults.flags).every(Boolean), true); assert.equal(defaults.revision, 0);
  assert.equal(defaults.canManage, true); assert.equal((await service.read({ id: observer.id })).canManage, false);
  assert.equal((await service.read({ id: delegated.id })).canManage, true);
  await assert.rejects(service.save({ id: observer.id }, { revision: 0, flags: defaults.flags }), error => error.status === 403);
  await assert.rejects(service.save(actor, { revision: 0, flags: {} }), error => error.status === 400);
  let state = await service.save(actor, { revision: 0, flags: { ...defaults.flags, procurementReceipts: false, productionReadiness: false } });
  assert.equal(state.revision, 1); assert.equal(state.updatedBy, manager.id); assert.equal(state.flags.receiptStockTransfers, true);
  assert.equal(model.appFeatureEnabled(state.flags, 'receiptStockTransfers'), false);
  assert.equal(model.appFeatureEnabled(state.flags, 'productionRevisions'), false);
  await assert.rejects(backend.enforceAppFeature(admin, 'receiptStockTransfers'), error => error.status === 403);
  assert.equal(JSON.stringify((await admin.collection('workflow_issue_commits').getFullList()).find(item => item.fingerprint === 'app-features:state').cursor).length < 2048, true);
  await assert.rejects(service.save(actor, { revision: 0, flags: defaults.flags }), error => error.status === 409);
  const concurrent = await Promise.allSettled([service.save(actor, { revision: 1, flags: { ...state.flags, explorerIntegration: false } }), service.save(actor, { revision: 1, flags: { ...state.flags, folderBrowser: false } })]);
  assert.equal(concurrent.filter(item => item.status === 'fulfilled').length, 1);
  state = await service.read(actor); assert.equal(state.revision, 2);
  // Route handlers must reject writes even when called outside the UI.
  const deps = { authenticate: async () => ({ ...actor, client: admin }), administrator: async () => admin, readBody: async request => request.json() };
  const receipts = load('lib/server/procurementReceiptsHttp.ts').createProcurementReceiptsHandlers(deps);
  let response = await receipts.POST(new Request('http://fixture.invalid/api/procurement-receipts/aaaaaaaaaaaaaaa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
  assert.equal(response.status, 403);
  // Re-enabling restores dependent choices. Existing ledger records are untouched.
  await admin.collection('workflow_issue_commits').create({ kind: 'revision', fingerprint: 'fixture-preserved', issue_key: 'existing-data', cursor: { received: 8, transferred: 6, reserved: 3 } });
  state = await service.save(actor, { revision: state.revision, flags: { ...defaults.flags, receiptStockTransfers: false, stockReservations: false } });
  response = await receipts.POST(new Request('http://fixture.invalid/api/procurement-receipts/aaaaaaaaaaaaaaa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stock_out' }) }));
  assert.equal(response.status, 403);
  const stock = load('lib/server/stockReservationsHttp.ts', { './stockReservationsService': { StockReservationsService: class { async change() { throw Error('Must not write'); } async warehouse() { return { available: 2 }; } } } }).createStockReservationsHandlers(deps);
  response = await stock.POST(new Request('http://fixture.invalid/api/stock-reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reserve' }) }));
  assert.equal(response.status, 403);
  response = await stock.POST(new Request('http://fixture.invalid/api/stock-reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'warehouse' }) }));
  assert.equal(response.status, 200); assert.equal((await response.json()).available, 2);
  state = await service.save(actor, { revision: state.revision, flags: { ...defaults.flags, productionRevisions: false } });
  const previousEnabled = process.env.WORKFLOW_ISSUES_ENABLED;
  process.env.WORKFLOW_ISSUES_ENABLED = 'true';
  try {
    const revisions = load('lib/server/productionRevisionsHttp.ts', { './productionRevisionsService': { ProductionRevisionsService: class { async describe() { return { title: 'Readiness remains available' }; } async calendarStatus() { return []; } async prepare() { throw Error('Must not capture'); } } } }).createProductionRevisionHandlers(deps);
    response = await revisions.GET(new Request('http://fixture.invalid/api/production-revisions/target/aaaaaaaaaaaaaaa'));
    assert.equal(response.status, 200, 'Readiness target remains accessible with revision communication disabled');
    response = await revisions.POST(new Request('http://fixture.invalid/api/production-revisions/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    assert.equal(response.status, 403, 'Revision capture is disabled independently');
  } finally { if (previousEnabled === undefined) delete process.env.WORKFLOW_ISSUES_ENABLED; else process.env.WORKFLOW_ISSUES_ENABLED = previousEnabled; }
  state = await service.save(actor, { revision: state.revision, flags: defaults.flags });
  assert.equal(model.appFeatureEnabled(state.flags, 'receiptStockTransfers'), true);
  assert.equal((await admin.collection('workflow_issue_commits').getFirstListItem('fingerprint="fixture-preserved"')).cursor.transferred, 6);
  const api = load('app/api/app-features/route.ts', { '@/lib/server/workflowIssuesHttp': { workflowServerAccess: { ...deps, authenticate: async () => ({ id: observer.id }) } } });
  response = await api.POST(new Request('http://fixture.invalid/api/app-features', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: state.revision, flags: defaults.flags }) })); assert.equal(response.status, 403);
  response = await api.POST(new Request('http://fixture.invalid/api/app-features', { method: 'POST', headers: { Origin: 'https://other.invalid', 'Content-Type': 'application/json' }, body: '{}' })); assert.equal(response.status, 403);
  response = await api.GET(new Request('http://fixture.invalid/api/app-features?runtime=1'));
  assert.equal(response.status, 200); const runtime = await response.json();
  assert.equal(runtime.canManage, false); assert.equal(runtime.runtime.quickAccess.allowed, false);
  assert.equal(runtime.runtime.typography.userId, observer.id, 'Runtime typography belongs only to the authenticated actor');
  assert.equal(runtime.runtime.quickAccess.users, undefined); assert.equal(runtime.runtime.quickAccess.userIds, undefined);
  response = await api.GET(new Request('http://fixture.invalid/api/app-features'));
  assert.equal((await response.json()).runtime, undefined, 'Existing admin reads keep the same response shape');
  state = await service.save(actor, { revision: state.revision, flags: { ...defaults.flags, uiTypography: false, calendarOperationEditing: false } });
  response = await api.GET(new Request('http://fixture.invalid/api/app-features?runtime=1'));
  const disabledRuntime = await response.json();
  assert.equal(disabledRuntime.runtime.typography, undefined); assert.equal(disabledRuntime.runtime.quickAccess, undefined);
  assert.equal(Object.keys(disabledRuntime.runtime.errors).length, 0);
  console.log('App features passed: default compatibility, multi-role administration, validation, atomic concurrency, dependencies, server enforcement, preserved ledgers, reactivation and HTTP authorization.');
} finally { child.kill(); }
