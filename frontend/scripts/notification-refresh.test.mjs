import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function fixture(read) {
  let time = 0, sequence = 0;
  const timers = new Map(), window = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState: 'visible' }), navigator = { onLine: true };
  const add = (fn, delay, repeat = false) => { const id = ++sequence; timers.set(id, { fn, at: time + delay, repeat: repeat ? delay : 0 }); return id; };
  const modules = {};
  for (const name of ['refreshWork', 'notificationRefresh']) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
      exports, require: key => { assert.equal(key, './refreshWork'); return modules.refreshWork; },
      Date: { now: () => time }, Promise, document, navigator, window,
      setTimeout: (fn, ms) => add(fn, ms), clearTimeout: id => timers.delete(id),
      setInterval: (fn, ms) => add(fn, ms, true), clearInterval: id => timers.delete(id),
    });
    modules[name] = exports;
  }
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const advance = async ms => {
    const end = time + ms;
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      time = next[1].at; if (next[1].repeat) next[1].at += next[1].repeat; else timers.delete(next[0]);
      next[1].fn(); await settle();
    }
    time = end; await settle();
  };
  return { worker: modules.notificationRefresh.watchNotificationRefresh(read, ['local-change']), window, document, navigator, advance, settle, timers };
}

test('Mandatory queues reconcile 60 times/hour, not 240; hidden/offline tabs make no reads and recover', async () => {
  let reads = 0;
  const f = fixture(async () => { reads++; });
  await f.worker.refresh(); await f.advance(3600180); assert.equal(reads, 61);
  f.document.visibilityState = 'hidden'; await f.advance(3600000); assert.equal(reads, 61);
  f.document.visibilityState = 'visible'; f.document.dispatchEvent(new Event('visibilitychange')); await f.advance(180); assert.equal(reads, 62);
  f.navigator.onLine = false; await f.advance(120000); f.worker.changed(); await f.advance(180); assert.equal(reads, 62);
  f.navigator.onLine = true; f.window.dispatchEvent(new Event('online')); await f.advance(180); assert.equal(reads, 63);
  f.worker.stop(); assert.equal(f.timers.size, 0);
});

test('Realtime and focus bursts coalesce; focus alone does not repeatedly reload a fresh queue', async () => {
  let reads = 0; const f = fixture(async () => { reads++; }); await f.worker.refresh();
  for (let i = 0; i < 100; i++) f.window.dispatchEvent(new Event('focus'));
  await f.advance(180); assert.equal(reads, 1);
  for (let i = 0; i < 100; i++) f.worker.changed();
  await f.advance(180); assert.equal(reads, 2);
  f.window.dispatchEvent(new Event('local-change')); await f.advance(180); assert.equal(reads, 3);
  f.worker.stop(); f.window.dispatchEvent(new Event('local-change')); await f.advance(60000); assert.equal(reads, 3);
});

test('In-flight invalidation serializes one follow-up and invalidates the old response', async () => {
  let resolve, current, reads = 0, active = 0, maximum = 0;
  const gate = new Promise(done => { resolve = done; });
  const f = fixture(async isCurrent => { reads++; active++; maximum = Math.max(active, maximum); if (reads === 1) { current = isCurrent; await gate; } active--; });
  const pending = f.worker.refresh();
  for (let i = 0; i < 100; i++) f.worker.changed();
  await f.advance(180); assert.equal(current(), false); resolve(); await pending;
  assert.equal(reads, 2); assert.equal(maximum, 1); f.worker.stop();
});

test('Unmount invalidates a late response and removes recovery listeners', async () => {
  let current, resolve, reads = 0; const gate = new Promise(done => { resolve = done; });
  const f = fixture(async isCurrent => { current = isCurrent; reads++; await gate; });
  const pending = f.worker.refresh(); f.worker.stop(); assert.equal(current(), false); resolve(); await pending;
  f.window.dispatchEvent(new Event('online')); f.document.dispatchEvent(new Event('visibilitychange')); await f.advance(60000);
  assert.equal(reads, 1); assert.equal(f.timers.size, 0);
});

test('A failed queue read can recover without a busy retry loop', async () => {
  let reads = 0; const f = fixture(async () => { if (++reads === 1) throw Error('Offline backend'); });
  await f.worker.refresh(); await f.advance(1000); assert.equal(reads, 1);
  f.window.dispatchEvent(new Event('focus')); await f.advance(180); assert.equal(reads, 2); f.worker.stop();
});
