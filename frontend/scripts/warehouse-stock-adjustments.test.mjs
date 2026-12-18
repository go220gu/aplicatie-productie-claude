import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/warehouseStockAdjustments.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
const { adjustWarehouseStock, parseWarehouseStock } = exports;
const materialId = 'material0000001', formatId = 'format000000001', actorId = 'user00000000001';
const input = extra => ({ operationId: 'operation000001', materialId, expected: 5, value: 7, ...extra });
function fixture() {
  let rows = { materiale: new Map([[materialId, { id: materialId, stoc_curent: 5, pret_unitar: 10 }]]), formate: new Map([[formatId, { id: formatId, material_id: materialId, stoc: 3 }]]), stoc_miscari: new Map() };
  let failMovement = false, loseReply = false, concurrent = null; let batches = 0;
  const pb = { authStore: { record: { id: actorId } }, collection: name => ({
    getOne: async id => { if (!rows[name].has(id)) throw { status: 404 }; return { ...rows[name].get(id) }; },
    update: async (id, patch) => { const next = { ...rows[name].get(id), ...patch }; rows[name].set(id, next); return next; },
  }), createBatch: () => {
    const operations = [];
    return { collection: name => ({ update: (id, patch) => operations.push({ name, id, patch }), create: payload => operations.push({ name, payload }) }), send: async () => {
      batches++; concurrent?.(); concurrent = null;
      const pending = structuredClone(rows);
      for (const op of operations) {
        if (op.payload) { if (failMovement) { failMovement = false; throw { status: 403, message: 'History denied' }; } if (pending[op.name].has(op.payload.id)) throw { status: 400 }; pending[op.name].set(op.payload.id, op.payload); }
        else { const row = pending[op.name].get(op.id); if (!row) throw { status: 404 }; for (const [key, value] of Object.entries(op.patch)) { if (key.endsWith('+')) row[key.slice(0, -1)] = (Number(row[key.slice(0, -1)]) || 0) + value; else row[key] = value; } }
      }
      rows = pending;
      if (loseReply) { loseReply = false; throw { status: 503 }; }
    } };
  } };
  return { pb, rows: () => rows, batches: () => batches, failMovement: () => { failMovement = true; }, loseReply: () => { loseReply = true; }, concurrent: action => { concurrent = action; } };
}
test('blank, negative and invalid values cannot accidentally clear stock; zero and decimals are explicit', () => {
  for (const value of ['', ' ', '-1', 'NaN', 'Infinity', '1e99']) assert.throws(() => parseWarehouseStock(value));
  assert.equal(parseWarehouseStock('0'), 0); assert.equal(parseWarehouseStock('1,25'), 1.25);
});
test('bulk stock correction updates quantity and records the delta and actor atomically', async () => {
  const f = fixture(), record = await adjustWarehouseStock(f.pb, input());
  assert.equal(record.stoc_curent, 7); assert.equal(f.rows().stoc_miscari.size, 1);
  const movement = [...f.rows().stoc_miscari.values()][0]; assert.equal(movement.cantitate, 2); assert.equal(movement.tip, 'intrare'); assert.equal(movement.user_id, actorId); assert.equal(movement.material_id, materialId);
});
test('clearing a stock records an outgoing movement instead of dropping history', async () => {
  const f = fixture(); await adjustWarehouseStock(f.pb, input({ value: 0 }));
  assert.equal(f.rows().materiale.get(materialId).stoc_curent, 0);
  assert.equal([...f.rows().stoc_miscari.values()][0].cantitate, 5); assert.equal([...f.rows().stoc_miscari.values()][0].tip, 'iesire');
});
test('format corrections log format units and leave bulk stock intact', async () => {
  const f = fixture(); await adjustWarehouseStock(f.pb, input({ formatId, expected: 3, value: 1.5 }));
  assert.equal(f.rows().formate.get(formatId).stoc, 1.5); assert.equal(f.rows().materiale.get(materialId).stoc_curent, 5);
  const movement = [...f.rows().stoc_miscari.values()][0]; assert.equal(movement.format_id, formatId); assert.equal(movement.cantitate, 1.5);
});
test('a history permission failure rolls stock back and retry records only once', async () => {
  const f = fixture(); f.failMovement(); await assert.rejects(adjustWarehouseStock(f.pb, input()));
  assert.equal(f.rows().materiale.get(materialId).stoc_curent, 5); assert.equal(f.rows().stoc_miscari.size, 0);
  await adjustWarehouseStock(f.pb, input()); assert.equal(f.rows().materiale.get(materialId).stoc_curent, 7); assert.equal(f.rows().stoc_miscari.size, 1);
});
test('lost batch responses and repeated retries never duplicate stock or history', async () => {
  const f = fixture(); f.loseReply(); await adjustWarehouseStock(f.pb, input()); await adjustWarehouseStock(f.pb, input());
  assert.equal(f.rows().materiale.get(materialId).stoc_curent, 7); assert.equal(f.rows().stoc_miscari.size, 1); assert.equal(f.batches(), 1);
});
test('a stale displayed stock is rejected before any mutation', async () => {
  const f = fixture(); f.rows().materiale.get(materialId).stoc_curent = 8;
  await assert.rejects(adjustWarehouseStock(f.pb, input()), /schimbat între timp/); assert.equal(f.batches(), 0); assert.equal(f.rows().stoc_miscari.size, 0);
});
test('incremental updates preserve an intervening receipt rather than overwriting it', async () => {
  const f = fixture(); f.concurrent(() => { f.rows().materiale.get(materialId).stoc_curent += 3; });
  const record = await adjustWarehouseStock(f.pb, input()); assert.equal(record.stoc_curent, 10); assert.equal([...f.rows().stoc_miscari.values()][0].cantitate, 2);
});
test('editing metadata without stock changes preserves an externally updated stock and creates no movement', async () => {
  const f = fixture(); f.rows().materiale.get(materialId).stoc_curent = 8;
  const record = await adjustWarehouseStock(f.pb, input({ value: 5, patch: { pret_unitar: 12 } }));
  assert.equal(record.stoc_curent, 8); assert.equal(record.pret_unitar, 12); assert.equal(f.rows().stoc_miscari.size, 0);
});
test('metadata-only editing does not require access to stock history', async () => {
  const f = fixture(), original = f.pb.collection;
  f.pb.collection = name => { if (name === 'stoc_miscari') throw Error('History access not needed'); return original(name); };
  const record = await adjustWarehouseStock(f.pb, input({ value: 5, patch: { pret_unitar: 14 } }));
  assert.equal(record.pret_unitar, 14); assert.equal(record.stoc_curent, 5);
});
test('foreign template formats and unauthenticated writes are rejected', async () => {
  const f = fixture(); f.rows().formate.get(formatId).material_id = 'different000001';
  await assert.rejects(adjustWarehouseStock(f.pb, input({ formatId, expected: 3, value: 4 })), /nu aparține/);
  f.pb.authStore.record = null; await assert.rejects(adjustWarehouseStock(f.pb, input()), /Autentifică/); assert.equal(f.batches(), 0);
});
test('an operation ID cannot be reused for a different quantity or actor', async () => {
  const f = fixture(); await adjustWarehouseStock(f.pb, input()); await assert.rejects(adjustWarehouseStock(f.pb, input({ value: 9 })), /nu corespunde/); assert.equal(f.rows().materiale.get(materialId).stoc_curent, 7);
});
