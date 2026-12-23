import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import * as crypto from 'node:crypto';
import PocketBase, { BaseAuthStore } from 'pocketbase';
import ts from 'typescript';

const testModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/server/pocketbaseAdministrator.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module: testModule, exports: testModule.exports, require: name => { assert.equal(name, 'node:crypto'); return crypto; }, Buffer, structuredClone, Headers });
const { createPocketBaseAdministrator } = testModule.exports;
const deferred = () => { let resolve; const promise = new Promise(done => resolve = done); return { promise, resolve }; };
function fixture() {
  let now = Date.now(), config = { url: 'https://fixture.invalid', email: 'technical@example.invalid', password: 'fixture-only' };
  let authCalls = 0, requests = 0, writes = 0, rejectedToken = '', forceStatus = 0, failLogin = false, tokenLifetime = 3600000, gate, loseWriteResponse = false;
  const clients = [], logins = [];
  const makeToken = sequence => ['fixture', Buffer.from(JSON.stringify({ exp: Math.floor((now + tokenLifetime) / 1000), seq: sequence })).toString('base64url'), 'fixture'].join('.');
  const response = (data, status = 200) => Response.json(data, { status });
  const fetch = async (url, options) => {
    if (url.endsWith('/auth-with-password')) {
      const sequence = ++authCalls, token = makeToken(sequence);
      logins.push({ url, ...JSON.parse(options.body) });
      if (gate) await gate.promise;
      if (failLogin) return response({ message: 'Fixture rejection; must never expose password' }, 400);
      return response({ token, record: { id: 'technical000001', collectionName: '_superusers', email: 'technical@example.invalid' } });
    }
    requests++;
    if (forceStatus || options.headers.Authorization === rejectedToken) return response({ message: 'Fixture request rejection' }, forceStatus || 401);
    if (options.method === 'PATCH' || options.method === 'POST') { writes++; if (loseWriteResponse) throw new TypeError('Fixture response lost after server accepted the write'); }
    return response({ id: 'record000000001', header: options.headers.Authorization });
  };
  const administrator = createPocketBaseAdministrator({ configuration: () => ({ ...config }), clock: () => now, createClient: url => {
    const client = new PocketBase(url, new BaseAuthStore()); client.autoCancellation(false);
    client.beforeSend = (url, options) => ({ url, options: { ...options, fetch, cache: 'no-store' } });
    clients.push(client); return client;
  } });
  return { administrator, clients, logins, authCalls: () => authCalls, requests: () => requests, writes: () => writes,
    advance: ms => now += ms, configure: values => config = { ...config, ...values }, reject: token => rejectedToken = token,
    status: value => forceStatus = value, fail: value => failLogin = value, lifetime: ms => tokenLifetime = ms,
    pause: () => { gate = deferred(); return gate; }, loseResponse: () => loseWriteResponse = true };
}
test('100 simultaneous callers share one technical login and receive 100 isolated clients', async () => {
  const f = fixture(), clients = await Promise.all(Array.from({ length: 100 }, () => f.administrator()));
  assert.equal(f.authCalls(), 1); assert.equal(new Set(clients).size, 100); assert.equal(new Set(clients.map(pb => pb.authStore)).size, 100);
  const token = clients[1].authStore.token; clients[0].authStore.clear(); clients[1].authStore.record.email = 'changed-in-one-request';
  const later = await f.administrator(); assert.equal(f.authCalls(), 1); assert.equal(later.authStore.token, token); assert.equal(later.authStore.record.email, 'technical@example.invalid');
});
test('five-minute TTL and the JWT expiration margin independently renew the session', async () => {
  const f = fixture(); await f.administrator(); f.advance(299000); await f.administrator(); assert.equal(f.authCalls(), 1);
  f.advance(2000); await Promise.all([f.administrator(), f.administrator()]); assert.equal(f.authCalls(), 2);
  const g = fixture(); g.lifetime(90000); await g.administrator(); g.advance(61000); await g.administrator(); assert.equal(g.authCalls(), 2);
});
test('URL, email and password changes invalidate the old configuration', async () => {
  const f = fixture(); await f.administrator();
  for (const change of [{ url: 'https://second.invalid' }, { email: 'new@example.invalid' }, { password: 'changed-fixture' }]) { f.configure(change); await f.administrator(); }
  assert.equal(f.authCalls(), 4); assert.equal(f.logins.at(-1).identity, 'new@example.invalid');
});
test('a late login from an old configuration cannot populate the new cache or escape to a caller', async () => {
  const f = fixture(), gate = f.pause(), old = f.administrator();
  f.configure({ url: 'https://second.invalid' }); const fresh = f.administrator(); gate.resolve();
  await assert.rejects(old, /Configura/); const client = await fresh; assert.equal(client.baseURL, 'https://second.invalid');
  assert.equal((await f.administrator()).baseURL, 'https://second.invalid'); assert.equal(f.authCalls(), 2);
});
test('parallel 401 responses coalesce renewal, and stale responses do not invalidate the replacement session', async () => {
  const f = fixture(), clients = await Promise.all(Array.from({ length: 20 }, () => f.administrator()));
  const token = clients[0].authStore.token; f.reject(token);
  const results = await Promise.all(clients.map(pb => pb.collection('items').getOne('record000000001')));
  assert.equal(f.authCalls(), 2); assert.equal(f.requests(), 40); assert(results.every(result => result.header !== token));
  await f.administrator(); assert.equal(f.authCalls(), 2);
});
test('a rejected write is retried once with fresh authorization; accepted writes are not duplicated', async () => {
  const f = fixture(), pb = await f.administrator(); f.reject(pb.authStore.token);
  await pb.collection('items').update('record000000001', { name: 'Keep exact body' }, { headers: { Authorization: pb.authStore.token } });
  assert.equal(f.authCalls(), 2); assert.equal(f.requests(), 2); assert.equal(f.writes(), 1);
});
test('a second 401 stops without a loop, and throttles a failing login briefly', async () => {
  const f = fixture(), pb = await f.administrator(); f.status(401);
  await assert.rejects(pb.collection('items').getOne('record000000001'), e => e.status === 401);
  assert.equal(f.authCalls(), 2); assert.equal(f.requests(), 2);
  await assert.rejects(f.administrator()); assert.equal(f.authCalls(), 2);
  f.advance(5001); f.status(0); await f.administrator(); assert.equal(f.authCalls(), 3);
});
test('validation, permission, rate-limit and server failures never refresh or replay writes', async () => {
  for (const status of [400, 403, 429, 500, 503]) {
    const f = fixture(), pb = await f.administrator(); f.status(status);
    await assert.rejects(pb.collection('items').update('record000000001', { name: 'No replay' }), e => e.status === status);
    assert.equal(f.authCalls(), 1); assert.equal(f.requests(), 1); assert.equal(f.writes(), 0);
  }
});
test('a lost response after a successful write never causes an automatic duplicate', async () => {
  const f = fixture(), pb = await f.administrator(); f.loseResponse();
  await assert.rejects(pb.collection('items').update('record000000001', { name: 'Already saved' }), e => e.status === 0);
  assert.equal(f.writes(), 1); assert.equal(f.requests(), 1); assert.equal(f.authCalls(), 1);
});
test('failed login is not cached as success; recovery and configuration changes remain possible', async () => {
  const f = fixture(); f.fail(true);
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => f.administrator()));
  assert(results.every(result => result.status === 'rejected')); assert.equal(f.authCalls(), 1);
  assert(results.every(result => !result.reason.message.includes('fixture-only')));
  f.fail(false); await assert.rejects(f.administrator()); f.configure({ password: 'corrected-fixture' }); await f.administrator(); assert.equal(f.authCalls(), 2);
});
test('aborted requests, streams and a changed configuration cannot trigger unsafe retries', async () => {
  const f = fixture(), pb = await f.administrator(); f.status(401);
  await assert.rejects(pb.send('/api/custom', { method: 'POST', body: new ReadableStream() }), e => e.status === 401);
  assert.equal(f.authCalls(), 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(pb.send('/api/custom', { method: 'POST', signal: controller.signal }), e => e.status === 401);
  assert.equal(f.authCalls(), 1);
  f.configure({ url: 'https://second.invalid' }); await assert.rejects(pb.send('/api/custom', { method: 'POST' }), e => e.status === 401); assert.equal(f.authCalls(), 1);
});

test('the shared server entry point still verifies every actor session and isolates actor/admin stores', async () => {
  let actorChecks = 0, technicalLogins = 0;
  const token = id => ['fixture', Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, id })).toString('base64url'), 'fixture'].join('.');
  const first = token('actor-one'), second = token('actor-two');
  class Client extends PocketBase {
    send(path, options) {
      return super.send(path, { ...options, fetch: async (url, request) => {
        if (url.endsWith('/_superusers/auth-with-password')) { technicalLogins++; return Response.json({ token: token('technical'), record: { id: 'technical', collectionName: '_superusers' } }); }
        assert(url.endsWith('/users/auth-refresh')); actorChecks++;
        const received = request.headers.Authorization;
        if (received !== first && received !== second) return Response.json({ message: 'Expired user' }, { status: 401 });
        return Response.json({ token: received, record: { id: received === first ? 'actor-one' : 'actor-two', collectionName: 'users' } });
      } });
    }
  }
  class WorkflowIssueError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const imports = { pocketbase: { default: Client, BaseAuthStore }, 'node:crypto': crypto, './appFeaturesService': {}, './workflowIssuesService': { WorkflowIssueError }, './pocketbaseAdministrator': testModule.exports };
  const http = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/server/workflowIssuesHttp.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module: http, exports: http.exports, require: name => { assert(name in imports, name); return imports[name]; }, process: { env: { POCKETBASE_URL: 'https://fixture.invalid', POCKETBASE_ADMIN_EMAIL: 'fixture@example.invalid', POCKETBASE_ADMIN_PASSWORD: 'fixture-only' } }, AbortSignal, Buffer, Response, URL });
  const access = http.exports.workflowServerAccess;
  const request = value => new Request('https://app.invalid/api/workflows', { headers: { Authorization: `Bearer ${value}` } });
  const a = await access.authenticate(request(first)), b = await access.authenticate(request(second));
  await access.authenticate(request(first));
  assert.equal(a.id, 'actor-one'); assert.equal(b.id, 'actor-two'); assert.notEqual(a.client.authStore, b.client.authStore);
  const [adminA, adminB] = await Promise.all([access.administrator(), access.administrator()]);
  assert.equal(technicalLogins, 1); assert.notEqual(adminA.authStore, adminB.authStore); assert.notEqual(a.client.authStore, adminA.authStore);
  await assert.rejects(access.authenticate(request('expired-fixture')), error => error.status === 401);
  assert.equal(actorChecks, 4, 'A repeated actor and an expired actor still reach PocketBase for validation');
  assert.equal(technicalLogins, 1);
});
