import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../lib');
function load(file, imports = {}, extra = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in imports, name); return imports[name]; }, Date, Promise, setTimeout, clearTimeout, ...extra });
  return exports;
}
const work = load('refreshWork.ts'), model = load('calendarRefresh.ts', { './refreshWork': work });
const notifications = load('notificationRealtime.ts');
const a = 'aaaaaaaaaaaaaaa', b = 'bbbbbbbbbbbbbbb', c = 'ccccccccccccccc', task = 'ttttttttttttttt';
const plain = value => JSON.parse(JSON.stringify(value));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('An unrelated order makes no requests, while an edited order invalidates just its own indicators', () => {
  assert.deepEqual(plain(model.affectedCalendarTargets('comenzi', { id: a }, [a,b])), [a]);
  assert.deepEqual(plain(model.affectedCalendarTargets('comenzi', { id: c }, [a,b])), []);
  assert.deepEqual(plain(model.affectedCalendarTargets('estimari_articole', { id: c, comanda_id: b }, [a,b])), [b]);
  assert.equal(model.affectedCalendarTargets('estimari_articole', { id: c }, [a,b]), undefined);
  for (const collection of ['global_tags', 'materiale', 'formate', 'estimari']) assert.equal(model.affectedCalendarTargets(collection, {}, [a,b]), undefined);
});

test('Standalone bindings, converted tasks and aliases refresh together, including deleted task payloads', () => {
  const source = 'machine-task:' + task;
  const view = { root: a, linkedOrderId: a, nodes: [{ binding: { type: 'task', taskId: task } }] };
  const views = { [a]: view, [source]: { ...view, target: source } };
  assert.deepEqual(plain(model.affectedCalendarTargets('calendar_entries', { id: task }, [a,b,source], views)), [a,source]);
  assert.deepEqual(plain(model.affectedCalendarTargets('comenzi', { id: a }, [a,b,source], views)), [a,source]);
  assert.equal(model.affectedCalendarTargets('comenzi', { id: c }, [a,source]), undefined, 'Unknown converted aliases must keep full safe reconciliation');
  assert.deepEqual(plain(model.affectedCalendarTargets('calendar_entries', { id: task, notes: JSON.stringify({workflowRoot:a}) }, [a,b])), [a]);
});

test('A batch of realtime changes reads only the union of affected IDs and preserves unrelated cached rows', async () => {
  const batches = [], cached = { [a]: {value:1}, [b]: {value:2}, [c]: {value:3} }, original = cached[c];
  const refresh = model.createCalendarRefresh({ targets: [a,b,c], isVisible: () => true,
    read: async (ids, current) => { batches.push([...ids].sort()); if (current()) Object.assign(cached, Object.fromEntries(ids.map(id => [id, {value:4}]))); },
  });
  refresh.invalidate([a]); refresh.invalidate([b]); refresh.invalidate(['unregistered']); await refresh.flush();
  assert.equal(batches.length, 1); assert.deepEqual(plain(batches[0]), [a,b]); assert.equal(cached[c], original);
  refresh.stop();
});

test('Invalidation during an in-flight read rejects stale output and replays its IDs with newer changes', async () => {
  const pending = deferred(), batches = [], committed = [];
  const refresh = model.createCalendarRefresh({ targets: [a,b,c], isVisible: () => true, read: async (ids, current) => {
    batches.push([...ids].sort()); if (batches.length === 1) await pending.promise;
    if (current()) committed.push([...ids].sort());
  } });
  refresh.invalidate([a]); const first = refresh.flush(); refresh.invalidate([b]); pending.resolve(); await first;
  assert.deepEqual(plain(batches), [[a],[a,b]]); assert.deepEqual(plain(committed), [[a,b]]); refresh.stop();
});

test('Hidden pages retain invalidations; a stopped user/scope cannot publish a late response', async () => {
  let visible = false, calls = 0, applied = 0; const pending = deferred();
  const refresh = model.createCalendarRefresh({ targets: [a], isVisible: () => visible, read: async (_, current) => {
    calls++; await pending.promise; if (current()) applied++;
  } });
  refresh.invalidate([a]); await refresh.flush(); assert.equal(calls, 0);
  visible = true; const running = refresh.flush(); assert.equal(calls, 1); refresh.stop(); pending.resolve(); await running;
  assert.equal(applied, 0); refresh.invalidate(); await refresh.flush(); assert.equal(calls, 1);
});

test('Workflow saves broadcast scoped IDs to the current and other tabs, retaining legacy full invalidation', () => {
  const window = new EventTarget(), events = [], stored = [];
  class DetailEvent extends Event { constructor(name, options) { super(name); this.detail = options.detail; } }
  window.addEventListener('workflow', event => events.push(event.detail));
  const client = load('workflowClient.ts', {
    '@/lib/requestTimeout': { withRequestTimeout: () => assert.fail('Unexpected network request') },
    '@/lib/pocketbase': { default: {} }, './workflows': { WORKFLOW_EVENT: 'workflow' },
  }, { window, CustomEvent: DetailEvent, localStorage: { setItem: (key, value) => stored.push([key, JSON.parse(value)]) }, crypto: { randomUUID: () => 'nonce' } });
  client.signalWorkflow([a,b]); assert.deepEqual(plain(events[0].targets), [a,b]); assert.deepEqual(plain(stored[0][1].targets), [a,b]);
  client.signalWorkflow(); assert.equal(events[1], undefined); assert.equal(stored[1][1].targets, undefined);
});

test('Scoped realtime, tab signals, minute fallback and unsubscribe work without hosted services', async () => {
  let now = 0, online = true;
  const window = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const callbacks = {}, intervals = [], refreshed = [], stopped = [];
  const pb = { collection: name => ({ subscribe: async (topic, callback) => {
    callbacks[name] = callback; return () => { stopped.push(name); };
  } }) };
  class Clock extends Date { static now() { return now; } }
  const watcher = load('watchCalendarRecords.ts', { './pocketbase': { default: pb }, './calendarRefresh': model, './notificationRealtime': notifications }, {
    window, document, navigator: { get onLine() { return online; } }, Date: Clock,
    setInterval: (fn, delay) => { intervals.push({fn,delay}); return intervals.length; }, clearInterval: () => {},
  });
  const stop = watcher.watchCalendarRecords(ids => refreshed.push(ids ? [...ids] : 'all'), {
    collections: ['comenzi','notificari','calendar_entries'], events: ['workflow'], targets: () => [a,b],
  });
  await Promise.resolve();
  callbacks.comenzi({record:{id:c},action:'update'}); assert.equal(refreshed.length, 0);
  callbacks.comenzi({record:{id:a},action:'update'}); assert.deepEqual(plain(refreshed), [[a]]);
  callbacks.notificari({record:{link:'/comenzi/'+a+'?production_revision=rev',citit:true},action:'update'}); assert.equal(refreshed.length, 1);
  window.dispatchEvent(Object.assign(new Event('workflow'), {detail:{targets:[b]}})); assert.deepEqual(plain(refreshed[1]), [b]);
  window.dispatchEvent(Object.assign(new Event('storage'), {key:'workflow',newValue:'legacy-uuid'})); assert.equal(refreshed.at(-1), 'all');
  document.visibilityState = 'hidden'; now = 100;
  callbacks.comenzi({record:{id:a},action:'update'});
  document.visibilityState = 'visible'; now = 200; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(refreshed.at(-1), 'all', 'Even a short hidden interval must recover missed updates');
  callbacks.calendar_entries({record:{id:task,comanda:a},action:'update'});
  assert.equal(refreshed.at(-1), 'all', 'Unknown old parent requires conservative invalidation');
  callbacks.calendar_entries({record:{id:task,comanda:b},action:'update'});
  assert.deepEqual(plain(refreshed.at(-1)).sort(), [a,b], 'Both the old and new parent orders must refresh after reassignment');
  assert.equal(intervals[0].delay, 60000); const initial = refreshed.length;
  for (now = 60000; now <= 3600000; now += 60000) intervals[0].fn();
  assert.equal(refreshed.length - initial, 60);
  document.visibilityState = 'hidden'; now += 60000; intervals[0].fn(); assert.equal(refreshed.length - initial, 60);
  online = false; document.visibilityState = 'visible'; intervals[0].fn(); assert.equal(refreshed.length - initial, 60);
  online = true; window.dispatchEvent(new Event('online')); assert.equal(refreshed.at(-1), 'all');
  stop(); await Promise.resolve(); await Promise.resolve(); assert.deepEqual(stopped.sort(), ['calendar_entries','comenzi','notificari']);
  const count = refreshed.length; callbacks.comenzi({record:{id:a},action:'update'}); assert.equal(refreshed.length, count);
});

function refreshHarness() {
  const window = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState:'visible' });
  const navigator = {onLine:true}, timers = new Map(), reads = [];
  let id = 0;
  const {visibleRefresh} = load('visibleRefresh.ts', {}, {
    window,document,navigator,AbortController,console:{warn:()=>{}},
    setTimeout: fn => { timers.set(++id,fn); return id; },
    clearTimeout: key => timers.delete(key),
  });
  const sync = visibleRefresh(signal => {
    const job=deferred();
    reads.push({...job,signal});
    return job.promise;
  },100);
  const tick = () => {
    const pending = [...timers.values()];
    timers.clear();
    return Promise.all(pending.map(fn=>fn()));
  };
  return {sync,reads,window,document,navigator,timers,tick};
}

test('realtime bursts and resumed windows share one read and at most one pending refresh',async()=>{
  const {sync,window,document,timers,reads,tick}=refreshHarness();
  for(let i=0;i<1000;i++)sync.schedule();
  assert.equal(timers.size,1);
  const first=tick();
  assert.equal(reads.length,1);
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  for(let i=0;i<1000;i++)sync.schedule();
  assert.equal(timers.size,0);
  reads[0].resolve();await first;
  assert.equal(timers.size,1);
  const second=tick();
  assert.equal(reads.length,2);
  sync.stop();
  assert.equal(reads[1].signal.aborted,true);
  reads[1].resolve();await second;
  window.dispatchEvent(new Event('online'));
  sync.schedule();
  assert.equal(timers.size,0);
});

test('hidden and offline tabs wait for reconnect and cancel queued work on unmount',async()=>{
  const {sync,window,document,navigator,timers,reads,tick}=refreshHarness();
  sync.schedule();
  document.visibilityState='hidden';
  await tick();
  assert.equal(reads.length,0);
  navigator.onLine=false;
  document.visibilityState='visible';
  document.dispatchEvent(new Event('visibilitychange'));
  sync.schedule();
  assert.equal(timers.size,0);
  navigator.onLine=true;
  window.dispatchEvent(new Event('online'));
  window.dispatchEvent(new Event('focus'));
  const current=tick();
  assert.equal(reads.length,1);
  reads[0].resolve();await current;
  sync.schedule();sync.stop();
  await tick();
  assert.equal(reads.length,1);
});

test('a slow order list keeps its active read and schedules a single follow-up after loading',async()=>{
  const {sync,timers,reads,tick}=refreshHarness();
  sync.schedule();
  sync.setBusy(true);
  await tick();
  for(let i=0;i<100;i++)sync.schedule();
  assert.equal(timers.size,0);
  assert.equal(reads.length,0);
  sync.setBusy(false);
  assert.equal(timers.size,1);
  const current=tick();
  assert.equal(reads.length,1);
  reads[0].resolve();await current;sync.stop();
});
