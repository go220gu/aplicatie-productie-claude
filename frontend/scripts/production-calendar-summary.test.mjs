import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import { legacyCalendarStatus } from './fixtures/production-calendar-legacy.mjs';

const root = path.resolve(import.meta.dirname, '..'), modules = new Map();
class WorkflowIssueError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
function load(file, source) {
  if (!source && modules.has(file)) return modules.get(file);
  const testModule = { exports: {} };
  const code = ts.transpileModule(source || fs.readFileSync(path.join(root, 'lib', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: testModule, exports: testModule.exports, Buffer, require: name => {
    if (name === 'node:crypto') return crypto;
    if (name === './workflowIssuesService') return { WorkflowIssueError };
    assert(name.startsWith('.'), name);
    return load(path.posix.normalize(path.posix.join(path.posix.dirname(file), name + '.ts')));
  } });
  if (!source) modules.set(file, testModule.exports);
  return testModule.exports;
}
const filename = 'server/productionRevisionsService.ts', source = fs.readFileSync(path.join(root, 'lib', filename), 'utf8');
const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true), cls = ast.statements.find(ts.isClassDeclaration);
const method = cls.members.find(member => member.name?.getText(ast) === 'calendarStatus');
const beforeSource = source.slice(0, method.getStart(ast)) + legacyCalendarStatus + source.slice(method.end);
const Current = load(filename).ProductionRevisionsService, Before = load(filename, beforeSource).ProductionRevisionsService;
const { productionSignatures } = load('server/productionConfirmationsService.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const id = (prefix, n) => prefix + String(n).padStart(14, '0');
const actorId = id('u', 1), machineId = id('m', 1);
function dataset(count = 5, large = false) {
  const data = { comenzi: [], estimari_articole: [], estimari: [], workflow_issue_commits: [], calendar_entries: [], users: [{ id: actorId, username: 'admin', roluri: [], assigned_machines: [machineId] }], role_permissions: [], global_tags: [{ id: machineId, nume: 'CNC', tip: 'utilaj', expand: { linked_operators: [{ user_associated: actorId }] } }] };
  for (let n = 0; n < count; n++) {
    const order = { id: id('o', n), status: n === 1 ? 'livrat' : 'in lucru', titlu: 'Display ' + n, descriere: 'Production specifications', manual_path: 'X:/Cut', path_nas_print: 'P:/Print', elemente_oferta: [{ denumire: 'Display', cantitate: 2, um: 'buc', descriere: 'Instructions' }], necesar_aprovizionare: [{ nume: 'Forex', cantitate: 2 }], status_flux: { dtp: 'terminat' }, planificare_resurse: n % 2 ? {} : { CNC: { start: '2026-12-03', status: 'idle' } }, tags_utilaje: [machineId], unused_financial_payload: large ? 'x'.repeat(16000) : 'not needed' };
    data.comenzi.push(order);
    for (let a = 0; a < 4; a++) {
      const article = { id: id('a', n * 4 + a), comanda_id: order.id, nume: 'Article ' + a, tiraj: 2, descriere: 'Article detail', unused_attachment: large ? 'z'.repeat(4000) : '' };
      data.estimari_articole.push(article);
      for (let v = 0; v < 2; v++) data.estimari.push({ id: id('v', n * 8 + a * 2 + v), articol_id: article.id, selectata: true, descriere_tehnica: 'Version', json_procese: [{ nume: 'CNC', cantitate: 3, pret_unitar: 6 }], json_materiale: [{ nume: 'Forex', cantitate: 2, pret_total: 18 }], json_ambalare: [], unused_pricing_payload: large ? 'y'.repeat(12000) : 'price-only data' });
    }
    const signatures = productionSignatures(order, data.estimari_articole.filter(a => a.comanda_id === order.id), data.estimari.filter(v => data.estimari_articole.some(a => a.id === v.articol_id && a.comanda_id === order.id)));
    for (const section of ['files', 'technical', 'materials']) data.workflow_issue_commits.push({ id: id('c', data.workflow_issue_commits.length), issue_key: order.id, fingerprint: 'production-readiness:state', cursor: { section, status: 'confirmed', signature: signatures[section] }, created: '2026-12-03' });
    if (n % 3 === 0) data.workflow_issue_commits.find(r => r.issue_key === order.id).cursor.signature = 'outdated';
    for (let r = 0; r < 8; r++) {
      const eventId = id('r', n * 8 + r);
      data.workflow_issue_commits.push({ id: eventId, issue_key: order.id, fingerprint: 'production-revision:event', cursor: { id: eventId, at: '2026-12-' + String(r + 1).padStart(2, '0'), sections: [r % 2 ? 'technical' : 'materials'], actorName: 'Planner' } });
      if (r < 3) data.workflow_issue_commits.push({ id: id('w', n * 8 + r), issue_key: order.id, fingerprint: 'production-revision:waiting:' + r, cursor: { actorId: r === 2 ? id('u', 2) : actorId, eventId } });
    }
    if (n % 2) data.calendar_entries.push({ id: id('e', n), comanda: order.id, day: '2026-12-03', done: false });
  }
  return data;
}
function fixture(Service, data, { hiddenOrders = [], hiddenArticles = [], failCollection = '' } = {}) {
  const calls = []; let bytes = 0, touches = 0;
  const matches = (filter, field, value, operator = '=') => [...filter.matchAll(new RegExp(field.replaceAll('.', '\\.') + operator + '"([^"]*)"', 'g'))].some(match => value === match[1]);
  const projection = (record, fields) => {
    const value = fields ? Object.fromEntries(fields.split(',').filter(key => key in record).map(key => [key, record[key]])) : { ...record };
    bytes += Buffer.byteLength(JSON.stringify(value));
    // Count lookup work done after the read, independently from wall-clock timing.
    for (const key of ['issue_key', 'comanda_id', 'articol_id', 'comanda']) if (key in value) { const saved = value[key]; Object.defineProperty(value, key, { enumerable: true, get: () => { touches++; return saved; } }); }
    return value;
  };
  const makeClient = scope => ({
    filter: (format, values) => format.replace(/\{:(\w+)\}/g, (_, key) => JSON.stringify(values[key])),
    collection: collection => ({ getOne: async requested => { calls.push({ scope, collection, one: true }); return structuredClone(data[collection].find(record => record.id === requested)); },
      getFullList: async (options = {}) => {
        calls.push({ scope, collection, ...options }); if (collection === failCollection) throw Object.assign(Error('Read failed'), { status: 503 });
        const filter = options.filter || '';
        const selected = (data[collection] || []).filter(record => {
          if (scope === 'actor' && collection === 'comenzi' && hiddenOrders.includes(record.id)) return false;
          if (scope === 'actor' && collection === 'estimari_articole' && hiddenArticles.includes(record.id)) return false;
          if (!filter) return true;
          if (collection === 'comenzi') return filter.includes('planificare_resurse~') ? [...filter.matchAll(/planificare_resurse~"([^"]*)"/g)].some(match => JSON.stringify(record.planificare_resurse).includes(match[1])) : matches(filter, 'id', record.id);
          if (collection === 'estimari_articole') return matches(filter, 'comanda_id', record.comanda_id);
          if (collection === 'estimari') return record.selectata === true && matches(filter, 'articol_id.comanda_id', data.estimari_articole.find(a => a.id === record.articol_id)?.comanda_id);
          if (collection === 'workflow_issue_commits') return matches(filter, 'issue_key', record.issue_key) && (filter.includes('fingerprint~') ? record.fingerprint.startsWith('production-revision:waiting:') : matches(filter, 'fingerprint', record.fingerprint));
          if (collection === 'calendar_entries') return filter.includes('comanda=') ? matches(filter, 'comanda', record.comanda) && !record.done && record.day >= '1900-01-01' && record.day <= '9999-12-31' : matches(filter, 'id', record.id);
          return true;
        });
        return selected.map(record => projection(record, options.fields));
      } }),
  });
  const service = new Service(makeClient('admin')), actor = { id: actorId, client: makeClient('actor') };
  return { run: targets => service.calendarStatus(actor, { orderIds: targets }), calls, bytes: () => bytes, touches: () => touches };
}
async function compare(data, targets = data.comenzi.map(o => o.id), options) {
  const old = fixture(Before, data, options), current = fixture(Current, data, options);
  const expected = plain(await old.run(targets)), actual = plain(await current.run(targets)); assert.deepEqual(actual, expected);
  return { old, current, actual };
}
test('calendar summaries remain identical, including pending counts for other colleagues and earliest pending/latest revisions', async () => {
  const data = dataset(), { actual } = await compare(data);
  assert.equal(actual[0].pendingReceipts, 3); assert.equal(actual[0].pendingRevisionId, id('r', 0)); assert.equal(actual[0].latestRevisionId, id('r', 7));
  assert.equal(actual[0].state, 'attention'); assert.equal(actual[1].active, false);
});
test('all historical sections remain relevant, with tied timestamps and no pending user receipt', async () => {
  const data = dataset(1), orderId = data.comenzi[0].id;
  data.workflow_issue_commits = data.workflow_issue_commits.filter(r => !r.fingerprint.includes('waiting:'));
  for (const row of data.workflow_issue_commits) if (row.fingerprint === 'production-readiness:state') { row.cursor.status = row.cursor.section === 'materials' ? 'pending' : 'confirmed'; if (row.cursor.section === 'files') row.cursor.signature = productionSignatures(data.comenzi[0], data.estimari_articole, data.estimari).files; }
  const events = data.workflow_issue_commits.filter(r => r.fingerprint === 'production-revision:event'); for (const event of events) event.cursor.at = '2026-12-03'; events.at(-1).cursor.sections = ['technical'];
  const { actual } = await compare(data, [orderId]); assert.equal(actual[0].state, 'attention'); assert.equal(actual[0].pendingRevisionId, undefined);
});
test('malformed data stay unknown while valid orders continue to render', async () => {
  const data = dataset(); data.comenzi[1].necesar_aprovizionare = '{broken'; data.estimari[16].json_procese = 'not-json';
  const { actual } = await compare(data); assert.equal(actual[1].state, 'unknown'); assert.equal(actual[2].state, 'unknown'); assert.notEqual(actual[3].state, 'unknown');
});
test('order and article collection rules are retained, and operator ownership still limits the result', async () => {
  const data = dataset(); const hiddenOrders = [data.comenzi[1].id], hiddenArticles = [data.estimari_articole[0].id];
  const { current, actual } = await compare(data, undefined, { hiddenOrders, hiddenArticles });
  assert(!actual.some(row => row.orderId === hiddenOrders[0]));
  assert(current.calls.filter(call => ['comenzi', 'estimari', 'estimari_articole'].includes(call.collection)).every(call => call.scope === 'actor'));
  data.users[0].username = 'operator'; data.comenzi[1].tags_utilaje = []; data.comenzi[3].tags_utilaje = [];
  const owned = await compare(data); assert.equal(owned.actual.length, 3);
});
test('source projections preserve free tasks and converted task identities and signatures', async () => {
  const data = dataset(2), taskId = id('t', 1), convertedId = id('t', 2);
  const plan = { start: '2026-12-03', end: '2026-12-03', status: 'idle', operator_details: 'Keep instructions' };
  data.calendar_entries.push({ id: taskId, group_id: 'machine-task:' + machineId, text: 'Free work', notes: JSON.stringify({ version: 1, details: 'Details', serverPath: 'X:/Task', printServerPath: 'P:/Task', plan }) });
  data.comenzi[0].planificare_resurse = { ['CNC__task_' + convertedId]: { ...plan, source_task_id: convertedId, source_task: { title: 'Converted', details: 'Keep original', serverPath: 'X:/Original', printServerPath: 'P:/Original', machineId } } };
  const { actual } = await compare(data, [data.comenzi[0].id, 'machine-task:' + taskId, 'machine-task:' + convertedId]);
  assert.equal(actual.length, 3); assert(actual.every(row => row.active)); assert(actual.slice(1).every(row => row.state === 'unreviewed'));
});
test('read failures and invalid/oversized target batches are not silently converted to ready status', async () => {
  const data = dataset(1);
  for (const Service of [Current, Before]) {
    const f = fixture(Service, data, { failCollection: 'estimari' }); await assert.rejects(f.run([data.comenzi[0].id]), /Read failed/);
    const g = fixture(Service, data); await assert.rejects(g.run(['invalid']), e => e.status === 400); await assert.rejects(g.run(Array.from({ length: 51 }, (_, n) => id('o', n))), e => e.status === 400); assert.deepEqual(plain(await g.run([])), []);
  }
});
test('a 50-order summary transfers less data and eliminates repeated whole-batch association scans', async () => {
  const { old, current } = await compare(dataset(50, true));
  const measurement = { orders: 50, before: { returnedBytes: old.bytes(), associationReads: old.touches(), queries: old.calls.length }, after: { returnedBytes: current.bytes(), associationReads: current.touches(), queries: current.calls.length } };
  assert(measurement.after.returnedBytes < measurement.before.returnedBytes * 0.3); assert(measurement.after.associationReads < measurement.before.associationReads * 0.2);
  assert.equal(measurement.before.queries, measurement.after.queries);
  const directory = path.resolve(root, '../Test_Output'); fs.mkdirSync(directory, { recursive: true }); fs.writeFileSync(path.join(directory, 'production-calendar-summary-measurement.json'), JSON.stringify(measurement, null, 2));
  console.log('Controlled summary measurement:', JSON.stringify(measurement));
});
