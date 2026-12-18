import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function load(file, imports = {}) {
  const compiled = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: compiled, exports: compiled.exports, require: name => { assert(name in imports, name); return imports[name]; }, Date,
  });
  return compiled.exports;
}
const week = load('lib/calendarWeek.ts');
const orderId = 'aaaaaaaaaaaaaaa', userId = 'uuuuuuuuuuuuuuu', requestId = 'rrrrrrrrrrrrrrr';
function fixture(options = {}) {
  const rows = new Map((options.rows || []).map(row => [row.id, structuredClone(row)])), writes = [], statuses = [];
  const pb = { authStore: { record: { id: userId } }, collection: name => ({
    async getOne(id) {
      if (name === 'comenzi') { if (options.missingOrder) throw Object.assign(Error('Order missing'), { status: 404 }); return { id }; }
      if (!rows.has(id)) throw Object.assign(Error('Missing'), { status: 404 });
      return structuredClone(rows.get(id));
    },
    async getFullList({ filter }) { assert.equal(name, 'calendar_entries'); const day = filter.match(/day="([^"]+)"/)[1]; return [...rows.values()].filter(row => row.day === day && !row.group_id?.startsWith('machine-task:')); },
    async create(body) {
      assert.equal(name, 'calendar_entries');
      if (options.failCreate) throw Error('Offline');
      writes.push(body); rows.set(body.id, structuredClone(body));
      if (options.lostResponse) throw Error('Timeout');
      return structuredClone(body);
    },
  }) };
  const { placeCalendarOrder } = load('lib/calendarOrderPlacement.ts', {
    './pocketbase': { default: pb }, './calendarWeek': week,
    './calendarOrderStatus': { reportCalendarProductionStatus: async id => statuses.push(id) },
  });
  return { rows, writes, statuses, place: changes => placeCalendarOrder({ orderId, userId, requestId, day: '2026-11-24', slot: 0, canEdit: true, ...changes }) };
}

test('list placement preserves occupants and chooses next free slot, excluding machine tasks', async () => {
  const f = fixture({ rows: [{ id: 'occupied', day: '2026-11-24', slot: 0, notes: 'Keep me' }, { id: 'machine', day: '2026-11-24', slot: 1, group_id: 'machine-task:cnc' }] });
  const result = await f.place();
  assert.equal(result.slot, 1); assert.equal(result.comanda, orderId); assert.equal(result.done, false);
  assert.equal(f.rows.get('occupied').notes, 'Keep me'); assert.deepEqual(f.statuses, [orderId]);
});
test('placing in waiting shelf retains same relation and uses a free slot', async () => {
  const f = fixture(); const row = await f.place({ day: week.CALENDAR_SHELF_DAY });
  assert.equal(row.day, week.CALENDAR_SHELF_DAY); assert.equal(row.comanda, orderId);
});
test('a lost create response is recovered and repeating the operation cannot duplicate the card', async () => {
  const f = fixture({ lostResponse: true });
  await f.place(); await f.place(); assert.equal(f.writes.length, 1); assert.equal(f.statuses.length, 1);
});
test('failed placement neither changes order status nor claims success', async () => {
  const f = fixture({ failCreate: true }); await assert.rejects(f.place(), /Offline/);
  assert.equal(f.writes.length, 0); assert.equal(f.statuses.length, 0);
});
test('permission, user, order and malformed destinations are validated before saving', async () => {
  for (const change of [{ canEdit: false }, { userId: 'someone-else' }, { orderId: '../invalid' }, { requestId: 'bad' }, { day: '2026-02-31' }, { day: '2026-13-05' }, { slot: -1 }, { slot: 0.5 }]) {
    const f = fixture(); await assert.rejects(f.place(change)); assert.equal(f.writes.length, 0); assert.equal(f.statuses.length, 0);
  }
  const missing = fixture({ missingOrder: true }); await assert.rejects(missing.place(), /Order missing/); assert.equal(missing.writes.length, 0);
});
test('a reused operation belonging to a different destination is rejected', async () => {
  const f = fixture({ rows: [{ id: requestId, day: '2026-11-25', comanda: orderId, created_by: userId }] });
  await assert.rejects(f.place(), /deja folosit/); assert.equal(f.writes.length, 0);
});

function dragHandler(context) {
  const text = fs.readFileSync(new URL('../app/calendar/page.tsx', import.meta.url), 'utf8');
  const source = ts.createSourceFile('page.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let statement;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleDragEnd') statement = `const ${node.getText(source)};`; ts.forEachChild(node, visit); };
  visit(source); assert(statement);
  const code = ts.transpileModule(statement + '\nglobalThis.handler = handleDragEnd;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const sandbox = { ...context }; vm.runInNewContext(code, sandbox); return sandbox.handler;
}
function dragFixture() {
  const scheduled = [], placed = [], errors = [];
  const order = { id: orderId, titlu: 'Stand' };
  const context = { machineDragRef: { current: null }, setDraggingEntry() {}, setDraggingMachineTask() {}, setDraggingSearchOrder() {},
    isReadOnly: false, dndBusy: false, machineTaskFromDragId: () => undefined,
    machineCalendar: { busy: false, orders: [], machines: [], schedule: async (...args) => scheduled.push(args) },
    rangeKeys: ['2026-11-24'], isShelfDay: week.isShelfDay, parseCellDropId: id => id.startsWith('cell:') ? { dayKey: id.split(':')[1], slot: Number(id.split(':')[2]) } : null,
    user: { id: userId }, crypto: { randomUUID: () => requestId }, setDndBusy() {}, loadEntries: async () => {},
    placeCalendarOrder: async body => placed.push(body), alert: message => errors.push(message),
  };
  const drag = (destination, data = { machineSearchOrder: order }) => dragHandler(context)({ active: { id: `calendar-order:${orderId}:table`, data: { current: data } }, over: destination });
  return { context, order, scheduled, placed, errors, drag };
}
test('calendar list drop reaches placement; machine drop uses the existing workflow-aware scheduler', async () => {
  const f = dragFixture(); await f.drag({ id: 'cell:2026-11-24:2', data: { current: {} } });
  assert.equal(f.placed.length, 1); assert.equal(f.placed[0].slot, 2);
  await f.drag({ id: 'machine-drop', data: { current: { machineCalendarDrop: true, machineId: 'cnc', day: '2026-11-24' } } });
  assert.equal(f.scheduled.length, 1); assert.equal(f.scheduled[0][0], orderId); assert.equal(f.placed.length, 1);
});
test('outside, canceled, read-only and busy drops never place a list order', async () => {
  const f = dragFixture(); await f.drag(null); await f.drag({ id: 'list', data: { current: {} } });
  await f.drag({ id: 'cell:2026-12-01:0', data: { current: {} } });
  f.context.isReadOnly = true; await f.drag({ id: 'cell:2026-11-24:0', data: { current: {} } });
  f.context.isReadOnly = false; f.context.machineCalendar.busy = true; await f.drag({ id: 'cell:2026-11-24:0', data: { current: {} } });
  assert.equal(f.placed.length, 0); assert.equal(f.scheduled.length, 0);
});
test('list order snapshot survives unmounting its source during a drag', async () => {
  const f = dragFixture(); f.context.machineDragRef.current = { id: `calendar-order:${orderId}:table`, searchOrder: f.order };
  await f.drag({ id: 'cell:2026-11-24:0', data: { current: {} } }, {});
  assert.equal(f.placed.length, 1);
});
