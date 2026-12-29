import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import * as crypto from 'node:crypto';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../lib');
function load(file, imports = {}, extra = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in imports, name); return imports[name]; }, Date, Promise, ...extra });
  return exports;
}
const refresh = load('refreshWork.ts');
const sync = load('notificationSync.ts', { './refreshWork': refresh });
const realtime = load('notificationRealtime.ts');
const clear = load('notificationClear.ts', {}, { setTimeout });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('Bulk clearing ordinary notifications does not fan out into production and machine queries on either account', () => {
  let queries = 0;
  for (let index = 0; index < 1200; index++) {
    const record = { user_id: 'inactive-user', link: '/comenzi/abcdefghijklmno', citit: true };
    for (const actor of ['inactive-user', 'admin-user']) {
      if (realtime.notificationRefreshRelevant(record, 'machine')) queries++;
      if (realtime.notificationRefreshRelevant(record, 'production', actor)) queries++;
    }
    if (realtime.notificationRefreshRelevant(record, 'production')) queries++;
  }
  assert.equal(queries, 0);
  assert.equal(realtime.notificationRefreshRelevant({ link: '/operator?machine_alert=abc&machine_sender=manager' }, 'machine'), true);
  assert.equal(realtime.notificationRefreshRelevant({ link: '/probleme?issue=abc&workflow_alert=critical' }, 'machine'), true);
  assert.equal(realtime.notificationRefreshRelevant({ user_id: 'one', link: '/operator?production_revision=abc&production_revision_ack=1' }, 'production', 'one'), true);
  assert.equal(realtime.notificationRefreshRelevant({ user_id: 'one', link: '/operator?production_revision=abc' }, 'production', 'two'), false);
  assert.equal(realtime.notificationRefreshRelevant({}, 'production'), true, 'Restricted delete payloads remain conservative');
  const revision = { user_id: 'one', link: '/operator?production_revision=abc', citit: true };
  assert.equal(realtime.notificationRefreshRelevant(revision, 'production', 'one', 'update'), false, 'Clear does not acknowledge a production revision');
  assert.equal(realtime.notificationRefreshRelevant({ ...revision, link: revision.link + '&production_revision_ack=1' }, 'production', 'one', 'update'), true, 'Explicit acknowledgement refreshes the pending queue');
  assert.equal(realtime.notificationRefreshRelevant(revision, 'production', 'one', 'delete'), true);
});

test('Bulk clear automatically resumes the same cursor/cutoff after a timeout and yields between pages', async () => {
  const requests = [], waits = [], retries = [], pages = [];
  let failed = false;
  await clear.clearNotificationPages({cutoff: '2026-12-03T10:00:00Z', isCurrent: () => true,
    sleep: async ms => { waits.push(ms); }, onRetry: attempt => retries.push(attempt), onPage: page => pages.push(page),
    request: async body => {
      requests.push(JSON.stringify(body));
      if (body.cursor === 'next' && !failed) { failed = true; throw Object.assign(Error('Timeout after commit'), { status: 503, retryable: true }); }
      return { ids: [body.cursor || 'first'], skipped: 0, nextCursor: body.cursor ? '' : 'next' };
    },
  });
  assert.equal(pages.length, 2); assert.equal(requests[1], requests[2]);
  assert.deepEqual(retries, [1]); assert(waits.includes(250)); assert(waits.includes(1000));
  assert(requests.every(body => JSON.parse(body).cutoff === '2026-12-03T10:00:00Z'));
});

test('Clear retries are bounded and validation/access errors are not retried', async () => {
  for (const error of [Object.assign(Error('Invalid record'), { status: 503, retryable: false }), Object.assign(Error('Forbidden'), { status: 403 })]) {
    let calls = 0;
    await assert.rejects(clear.clearNotificationPages({ isCurrent: () => true, sleep: async () => {}, onPage: () => {}, onRetry: () => assert.fail('Unexpected retry'),
      request: async () => { calls++; throw error; },
    }));
    assert.equal(calls, 1);
  }
  let calls = 0;
  await assert.rejects(clear.clearNotificationPages({ isCurrent: () => true, sleep: async () => {}, onPage: () => {}, onRetry: () => {},
    request: async () => { calls++; throw Object.assign(Error('Network timeout'), { status: 503, retryable: true }); },
  }));
  assert.equal(calls, 4);
});

test('Clear gets a server cutoff before writing, independently of the phone clock', async () => {
  const bodies = [];
  await clear.clearNotificationPages({ isCurrent: () => true, sleep: async () => {}, onPage: () => {}, onRetry: () => {},
    request: async body => {
      bodies.push(body);
      return body.prepare ? { ids: [], skipped: 0, cutoff: '2026-12-03T10:00:00Z' } : { ids: [], skipped: 0, nextCursor: '' };
    },
  });
  assert.equal(bodies.length, 2); assert.equal(bodies[0].prepare, true);
  assert.equal(bodies[1].cutoff, '2026-12-03T10:00:00Z');
});

test('Clear selected uses small chunks and stops before touching another logged-in account', async () => {
  let calls = 0, current = true;
  await assert.rejects(clear.clearNotificationPages({ ids: Array.from({length: 21}, (_, i) => String(i)),
    isCurrent: () => current, sleep: async () => { current = false; }, onPage: () => {}, onRetry: () => {},
    request: async body => { calls++; assert.equal(body.ids.length, 10); return { ids: body.ids, skipped: 0 }; },
  }));
  assert.equal(calls, 1);
});

test('Only a recent, valid successful cron heartbeat is healthy', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  for (const at of [undefined, '', 'invalid', '2026-12-03T09:57:00Z', '2026-12-03T10:01:00Z']) assert.equal(sync.notificationCronHealthy(at, now), false);
  assert.equal(sync.notificationCronHealthy('2026-12-03T09:58:00Z', now), true);
});

test('Healthy cron: minute reconciliation reads inbox without running the worker', async () => {
  let now = 0, reads = 0, pulses = 0;
  const worker = sync.createNotificationSync({ now: () => now, isVisible: () => true,
    read: async () => { reads++; return { enabled: true, cronHealthy: true }; },
    pulse: async () => { pulses++; return {}; },
  });
  await worker.reconcile();
  for (now = 15_000; now < 60_000; now += 15_000) await worker.reconcile();
  assert.equal(reads, 1); assert.equal(pulses, 0);
  await worker.reconcile(); assert.equal(reads, 2);
  await worker.refresh(); assert.equal(reads, 3); assert.equal(pulses, 0, 'Manual/realtime reads never start background processing');
});

test('Missing cron recovers jobs and rereads inbox after processing', async () => {
  let reads = 0, pulses = 0;
  const worker = sync.createNotificationSync({ isVisible: () => true,
    read: async () => { reads++; return { enabled: true, cronHealthy: false }; },
    pulse: async () => { pulses++; return { processed: 1 }; },
  });
  await worker.reconcile(); assert.equal(pulses, 1); assert.equal(reads, 2);
});

test('Paused, disabled and failed reads never trigger a worker; hidden/offline tabs do no periodic work', async () => {
  for (const status of [{ enabled: false }, { enabled: true, paused: true }, undefined]) {
    const worker = sync.createNotificationSync({ isVisible: () => true, read: async () => status,
      pulse: async () => { assert.fail('Unexpected worker'); },
    });
    await worker.reconcile();
  }
  const worker = sync.createNotificationSync({ isVisible: () => false,
    read: async () => { assert.fail('Unexpected periodic read'); }, pulse: async () => { assert.fail('Unexpected worker'); },
  });
  await worker.reconcile();
});

test('Concurrent checks share a request; logout/unmount prevents a late worker', async () => {
  const pending = deferred(); let reads = 0, current;
  const worker = sync.createNotificationSync({ isVisible: () => true,
    read: async isCurrent => { reads++; current = isCurrent; await pending.promise; return { enabled: true }; },
    pulse: async () => { assert.fail('Stopped session started a worker'); },
  });
  const one = worker.reconcile(), two = worker.reconcile();
  assert.equal(reads, 1); worker.stop(); assert.equal(current(), false);
  pending.resolve(); await Promise.all([one, two]); await worker.refresh(); assert.equal(reads, 1);
});

test('Realtime bursts during a read produce one follow-up, not parallel inbox requests', async () => {
  const pending = deferred(); let reads = 0, active = 0, max = 0;
  const worker = sync.createNotificationSync({ isVisible: () => true,
    read: async () => { reads++; active++; max = Math.max(max, active); if (reads === 1) await pending.promise; active--; return { enabled: true }; },
    pulse: async () => { assert.fail('Realtime started worker'); },
  });
  const jobs = [worker.refresh(), worker.refresh(), worker.refresh()]; pending.resolve();
  await Promise.all(jobs); assert.equal(reads, 2); assert.equal(max, 1);
});

class WorkflowIssueError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
function httpFixture(heartbeat, ignored = false) {
  const calls = { drain: 0, legacy: 0, scheduled: 0, claims: 0, heartbeat: 0, events: 0, settings: 0, clear: 0 };
  class Service {
    useConfiguration() {}
    async settings() { calls.settings++; return { settings: { enabled: true } }; }
    async clearInbox(actor, input) {
      calls.clear++;
      if (typeof input.retryable === 'boolean') throw Object.assign(new WorkflowIssueError('Fixture failure', 503), { retryable: input.retryable });
      return { ok: true, ids: [], nextCursor: '' };
    }
    async inbox() { return []; }
    async notices() { return {}; }
    async summaries() { return {}; }
    async drain() { calls.drain++; return { processed: 0 }; }
    async scanLegacy() { calls.legacy++; return { scanned: 0 }; }
    async scheduled() { calls.scheduled++; return { scheduled: 0 }; }
    async delayed() { return { delayed: 0 }; }
    async put() { calls.heartbeat++; }
    async event() { calls.events++; return { handled: true, ...(ignored ? { ignored: true } : {}) }; }
  }
  const admin = { collection: () => ({
    getOne: async () => { if (!heartbeat) throw Object.assign(Error('Missing'), { status: 404 }); return { data: { at: heartbeat } }; },
    create: async () => { calls.claims++; }, getList: async () => ({ items: [] }),
  }) };
  const env = { NOTIFICATIONS_V2_ENABLED: 'true', CRON_SECRET: 'x'.repeat(40) };
  const http = load('server/notificationCenterHttp.ts', {
    'web-push': {}, 'node:crypto': crypto, './workflowIssuesHttp': { workflowServerAccess: {} },
    './notificationCenterService': { NotificationCenterService: Service, centerId: (...args) => args.join(':') },
    './workflowIssuesService': { WorkflowIssueError }, '../notificationSync': sync,
  }, { process: { env }, Buffer, Response, URL, console });
  const handlers = http.notificationCenterHandlers({
    authenticate: async request => { if (request.headers.get('authorization') !== 'Bearer user') throw new WorkflowIssueError('Unauthorized', 401); return { id: 'user' }; },
    administrator: async () => admin, readBody: request => request.json(),
  });
  const request = (endpoint, token = 'user') => handlers.POST(new Request('https://fixture.invalid/api/notification-center/' + endpoint, {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: '{}',
  }));
  return { calls, handlers, request, env };
}

test('Server rejects old-tab pulses while cron is healthy, and reports health to the authenticated inbox', async () => {
  const f = httpFixture(new Date().toISOString());
  const result = await f.request('pulse'); assert.equal(result.status, 200); assert.equal((await result.json()).skipped, true);
  assert.equal(f.calls.claims, 0); assert.equal(f.calls.drain, 0);
  const inbox = await f.handlers.GET(new Request('https://fixture.invalid/api/notification-center', { headers: { authorization: 'Bearer user' } }));
  assert.equal((await inbox.json()).cronHealthy, true);
  assert.equal((await f.request('pulse', 'unauthorized')).status, 401);
});

test('Authenticated clear does not depend on loading delivery configuration', async () => {
  const f = httpFixture();
  assert.equal((await f.request('clear')).status, 200);
  assert.equal(f.calls.clear, 1); assert.equal(f.calls.settings, 0);
  assert.equal((await f.request('clear', 'unauthorized')).status, 401);
  assert.equal(f.calls.clear, 1);
  for (const retryable of [true, false]) {
    const response = await f.handlers.POST(new Request('https://fixture.invalid/api/notification-center/clear', {
      method: 'POST', headers: { authorization: 'Bearer user', 'content-type': 'application/json' }, body: JSON.stringify({ retryable }),
    }));
    assert.equal(response.status, 503); assert.equal((await response.json()).retryable, retryable);
  }
});

test('Stale/missing cron permits recovery without forging cron health; actual cron and immediate events still run', async () => {
  for (const heartbeat of [undefined, new Date(Date.now() - 240_000).toISOString()]) {
    const f = httpFixture(heartbeat);
    assert.equal((await f.request('pulse')).status, 200);
    assert.equal(f.calls.drain, 1); assert.equal(f.calls.legacy, 1); assert.equal(f.calls.scheduled, 1);
    assert.equal(f.calls.heartbeat, 0, 'Browser must not mark a broken cron as healthy');
  }
  const f = httpFixture(new Date().toISOString());
  assert.equal((await f.request('cron', f.env.CRON_SECRET)).status, 200);
  assert.equal(f.calls.heartbeat, 1); assert.equal(f.calls.drain, 1);
  assert.equal((await f.request('events')).status, 200);
  assert.equal(f.calls.events, 1); assert.equal(f.calls.drain, 2, 'Healthy cron never defers immediate event delivery');
  assert.equal((await f.request('cron', 'unauthorized')).status, 401);
});


test('Ignored events do not wake the delivery worker; authentication still runs', async () => {
  const f = httpFixture(new Date().toISOString(), true);
  assert.equal((await f.request('events')).status, 200);
  assert.equal(f.calls.events, 1); assert.equal(f.calls.drain, 0);
  assert.equal((await f.request('events', 'unauthorized')).status, 401);
  assert.equal(f.calls.events, 1);
});
