import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import PocketBase from 'pocketbase';
import ts from 'typescript';
function load(file, imports = {}) {
  const testModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: testModule, exports: testModule.exports, structuredClone, Buffer, Response, URL, Date, Error, require: name => { assert(name in imports, name); return imports[name]; } });
  return testModule.exports;
}
const merge = load('lib/aprovizionareMerge.ts');
const plain = v => JSON.parse(JSON.stringify(v));
const row = (id = 'a', changes = {}) => ({ id, nume: 'Forex 5mm', format: 'buc', cantitate: 1, status: 'necomandat', ...changes });
test('independent edits, additions and deletions merge without losing supplier, notes or quantities', () => {
  const base = [row(), row('delete')], local = [row('a', { cantitate: 5 }), row('new-me')], remote = [row('a', { observatii: 'De verificat', furnizor: 'Firma' }), row('delete'), row('new-colleague')];
  const result = merge.mergeProcurementRows(base, local, remote);
  assert.equal(result.unresolved, 0); assert.equal(result.rows.length, 3);
  assert.deepEqual(plain(result.rows.find(r => r.id === 'a')), row('a', { cantitate: 5, observatii: 'De verificat', furnizor: 'Firma' }));
  assert(result.rows.some(r => r.id === 'new-me')); assert(result.rows.some(r => r.id === 'new-colleague'));
  assert.equal(base[0].cantitate, 1);
});
test('same-field edits require an explicit choice and preserve other independent edits', () => {
  const base = [row()], local = [row('a', { cantitate: 5, cod_produs: 'X' })], remote = [row('a', { cantitate: 9, observatii: 'Colegul' })];
  let result = merge.mergeProcurementRows(base, local, remote); assert.equal(result.unresolved, 1);
  result = merge.mergeProcurementRows(base, local, remote, { [result.conflicts[0].key]: 'remote' });
  assert.equal(result.unresolved, 0); assert.equal(result.rows[0].cantitate, 9); assert.equal(result.rows[0].cod_produs, 'X'); assert.equal(result.rows[0].observatii, 'Colegul');
});
test('delete versus update is a conflict, while equal edits and equal additions are safe', () => {
  let result = merge.mergeProcurementRows([row()], [], [row('a', { cantitate: 3 })]);
  assert.equal(result.unresolved, 1); const key = result.conflicts[0].key;
  assert.equal(merge.mergeProcurementRows([row()], [], [row('a', { cantitate: 3 })], { [key]: 'remote' }).rows.length, 1);
  assert.equal(merge.mergeProcurementRows([row()], [], [row('a', { cantitate: 3 })], { [key]: 'local' }).rows.length, 0);
  assert.equal(merge.mergeProcurementRows([], [row()], [row()]).conflicts.length, 0);
});
class WorkflowIssueError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const server = load('lib/server/aprovizionareSave.ts', { 'node:crypto': crypto, './workflowIssuesService': { WorkflowIssueError }, './workflowIssuesHttp': { workflowServerAccess: {} }, '../aprovizionareMerge': merge });
function fixture() {
  let records = new Map(), order = { id: 'aaaaaaaaaaaaaaa', necesar_aprovizionare: [row()] }, writes = 0, rejectBatch = false, denied = false, edit = true;
  const admin = {
    collection: collection => ({ getOne: async id => { if (collection === 'users') return { id, username: 'sales', roluri: ['sales'] }; const found = records.get(id); if (!found) throw Object.assign(Error('Missing'), { status: 404 }); return structuredClone(found); }, getFullList: async () => [{ role_id: 'sales', permissions: { aprovizionare: edit ? 'edit' : 'view' } }] }),
    createBatch: () => { const operations = []; return { collection: collection => Object.fromEntries(['create', 'upsert', 'update'].map(type => [type, (id, data) => operations.push({ collection, type, data: type === 'update' ? data : id, id: type === 'update' ? id : id.id })])), send: async () => {
      if (rejectBatch) throw Error('Batch unavailable');
      const next = new Map(records); let nextOrder = order;
      for (const op of operations) {
        if (op.collection === 'comenzi') { nextOrder = { ...order, ...structuredClone(op.data) }; continue; }
        if (op.type === 'create' && next.has(op.id)) throw Object.assign(Error('Unique guard'), { status: 400 });
        next.set(op.id, structuredClone(op.data));
      }
      records = next; order = nextOrder; writes++;
    } }; },
  };
  const actor = { id: 'salesperson', client: { collection: () => ({ getOne: async () => { if (denied) throw Object.assign(Error('Denied'), { status: 403 }); return structuredClone(order); } }) } };
  return { save: (rows, baseRows = [row()]) => server.saveProcurementList(admin, actor, { comandaId: order.id, rows, baseRows }), order: () => order, writes: () => writes, deny: () => denied = true, readOnly: () => edit = false, failBatch: () => rejectBatch = true, admin, actor };
}
test('two simultaneous writes to the same revision produce one success and one conflict, with no partial updates', async () => {
  const f = fixture(); const results = await Promise.all([f.save([row('a', { cantitate: 4 })]), f.save([row('a', { observatii: 'Colegul' })])]);
  assert.equal(f.writes(), 1); assert.equal(results.filter(r => r.conflict).length, 1);
  const conflict = results.find(r => r.conflict); assert.deepEqual(plain(conflict.rows), plain(f.order().necesar_aprovizionare));
  const merged = merge.mergeProcurementRows([row()], [row('a', { cantitate: 4, observatii: 'Colegul' })], conflict.rows);
  await f.save(merged.rows, conflict.rows); assert.equal(f.writes(), 2); assert.equal(f.order().necesar_aprovizionare[0].cantitate, 4); assert.equal(f.order().necesar_aprovizionare[0].observatii, 'Colegul');
});
test('stale saves never overwrite a colleague, and repeated identical saves are no-ops', async () => {
  const f = fixture(); await f.save([row('a', { cantitate: 4 })]);
  assert((await f.save([row('a', { cantitate: 8 })])).conflict); assert.equal(f.writes(), 1);
  assert.equal((await f.save([row('a', { cantitate: 4 })])).changed, false); assert.equal(f.writes(), 1);
});
test('missing permissions, invisible orders and failed batches never fall back to an unprotected write', async () => {
  const f = fixture(); f.readOnly(); await assert.rejects(f.save([row('a', { cantitate: 3 })]), e => e.status === 403); assert.equal(f.writes(), 0);
  const g = fixture(); g.deny(); await assert.rejects(g.save([row('a', { cantitate: 3 })])); assert.equal(g.writes(), 0);
  const h = fixture(); h.failBatch(); await assert.rejects(h.save([row('a', { cantitate: 3 })]), e => e.status === 503); assert.equal(h.writes(), 0); assert.equal(h.order().necesar_aprovizionare[0].cantitate, 1);
});
test('invalid rows and cross-origin requests are rejected', async () => {
  const f = fixture(); await assert.rejects(f.save([row(), row()]), e => e.status === 400); assert.equal(f.writes(), 0);
  const handler = server.createProcurementSaveHandler({ authenticate: async () => { throw Error('Must not authenticate foreign origins'); } });
  const response = await handler(new Request('https://fixture.invalid/api/aprovizionare/save', { method: 'POST', headers: { Origin: 'https://other.invalid' } })); assert.equal(response.status, 403);
});

test('real isolated PocketBase rolls back the losing concurrent batch and accepts a reviewed merge', async () => {
  const root = path.resolve(import.meta.dirname, '../..'), binary = path.join(root, 'Test_Output/pocketbase-0.40.6/pocketbase.exe');
  assert(fs.existsSync(binary), 'The isolated PocketBase test binary must be available');
  const directory = path.join(root, 'Test_Output', `procurement-conflicts-${Date.now()}`); fs.mkdirSync(directory, { recursive: true });
  const args = ['--dir', path.join(directory, 'pb_data'), '--hooksDir', path.join(directory, 'no_hooks')];
  const email = 'fixture@example.invalid', password = 'Fixture-Procurement-8237!';
  assert.equal(spawnSync(binary, ['superuser', 'upsert', email, password, ...args], { windowsHide: true }).status, 0);
  const process = spawn(binary, ['serve', '--http=127.0.0.1:8237', ...args], { windowsHide: true, stdio: 'ignore' });
  try {
    const admin = new PocketBase('http://127.0.0.1:8237'); admin.autoCancellation(false);
    let connected = false;
    for (let n = 0; n < 40; n++) { try { await admin.collection('_superusers').authWithPassword(email, password); connected = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); } }
    assert(connected);
    const field = (name, type = 'text') => ({ name, type });
    for (const [name, type, fields] of [
      ['users', 'auth', [field('username'), field('roluri', 'json'), field('name'), field('nume_complet')]],
      ['role_permissions', 'base', [field('role_id'), field('role_name'), field('permissions', 'json')]],
      ['comenzi', 'base', [field('necesar_aprovizionare', 'json'), field('necesar_aprovizionare_meta', 'json'), field('titlu')]],
      ['workflow_issue_commits', 'base', [field('kind'), field('issue_key'), field('fingerprint'), field('revision', 'number'), field('cursor', 'json')]],
    ]) {
      if (name === 'users') {
        const existing = await admin.collections.getOne(name);
        await admin.collections.update(existing.id, { fields: [...existing.fields.filter(field => !fields.some(item => item.name === field.name)), ...fields] });
      } else await admin.collections.create({ name, type, fields });
    }
    const user = await admin.collection('users').create({ email: 'sales@example.invalid', password, passwordConfirm: password, username: 'sales', roluri: ['sales'] });
    await admin.collection('role_permissions').create({ role_name: 'sales', permissions: { aprovizionare: 'edit' } });
    // The test enables batch locally only; no hosted settings are read or changed.
    await admin.settings.update({ batch: { enabled: true, maxRequests: 10, timeout: 10, maxBodySize: 1048576 } });
    const actor = { id: user.id, client: admin };
    for (let n = 0; n < 3; n++) {
      const order = await admin.collection('comenzi').create({ titlu: 'Keep title', necesar_aprovizionare: [row()] });
      const save = (desired, baseRows = [row()]) => server.saveProcurementList(admin, actor, { comandaId: order.id, rows: desired, baseRows });
      const local = [row('a', { cantitate: 7 })], remote = [row('a', { observatii: 'Keep colleague notes' })];
      const results = await Promise.all([save(local), save(remote)]);
      assert.equal(results.filter(r => r.conflict).length, 1);
      const current = results.find(r => r.conflict).rows;
      const combined = merge.mergeProcurementRows([row()], current[0].cantitate === 7 ? remote : local, current);
      assert.equal(combined.unresolved, 0); await save(combined.rows, current);
      const fresh = await admin.collection('comenzi').getOne(order.id);
      assert.equal(fresh.necesar_aprovizionare[0].cantitate, 7); assert.equal(fresh.necesar_aprovizionare[0].observatii, 'Keep colleague notes'); assert.equal(fresh.titlu, 'Keep title');
    }
  } finally { process.kill(); }
});
