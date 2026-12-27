import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import PocketBase, { BaseAuthStore } from 'pocketbase';
function load(file, globals = {}, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, URL, Date, console, require: name => { assert(name in imports, name); return imports[name]; }, ...globals });
  return exports;
}
const desktop = load('mobileDesktop.ts');
test('desktop mode has fixed desktop width and retains zoom accessibility', () => {
  assert.match(desktop.desktopViewportContent(390), /width=1920, initial-scale=0.203125/);
  assert.match(desktop.desktopViewportContent(844), /initial-scale=0.4395833333333333/);
  assert.match(desktop.desktopViewportContent(390), /user-scalable=yes/);
  assert.equal(desktop.clampCursor(-50, 900, 1280, 600).x, 0);
  assert.equal(desktop.clampCursor(-50, 900, 1280, 600).y, 599);
});
test('received materials sort by receipt time rather than order update time; undated legacy rows remain last', () => {
  const lib = load('mobileProcurement.ts', {}, { './procurementReceipts': {} });
  const items = [{ key: 'legacy' }, { key: 'old', state: { lastReceivedAt: '2026-11-24T10:00:00Z' } }, { key: 'new', state: { lastReceivedAt: '2026-11-25T09:00:00Z' } }];
  assert.deepEqual(Array.from(lib.receivedMaterialsNewestFirst(items), item => item.key), ['new', 'old', 'legacy']);
  assert.equal(items[0].key, 'legacy');
});
test('session repair removes authentication only, preserving drafts and customization', () => {
  const values = new Map([['pocketbase_auth', 'auth'], ['order-draft', 'draft'], ['ordered-materials:v1:user', 'preferences']]);
  const store = { removeItem: key => values.delete(key) }, document = { cookie: '' };
  let destination = '';
  const location = { origin: 'https://app.example', pathname: '/calendar', search: '?week=2026-11-23', replace: url => { destination = url; } };
  const lib = load('appRecovery.ts', { window: { localStorage: store, sessionStorage: store }, document, location });
  lib.repairAppSession();
  assert(!values.has('pocketbase_auth')); assert.equal(values.get('order-draft'), 'draft'); assert.equal(values.get('ordered-materials:v1:user'), 'preferences');
  assert.match(document.cookie, /pb_auth=; Path=\/; Max-Age=0/);
  assert.equal(new URL(destination).pathname, '/login'); assert.equal(new URL(destination).searchParams.get('returnUrl'), '/calendar?week=2026-11-23');
});
test('fresh reload preserves the route and query; only genuine obsolete-code errors trigger update advice', () => {
  const lib = load('appRecovery.ts');
  const url = new URL(lib.freshAppUrl('https://app.example/calendar?week=2026-11-23#job'));
  assert.equal(url.searchParams.get('week'), '2026-11-23'); assert.equal(url.hash, '#job'); assert(url.searchParams.has('_app_reload'));
  assert(lib.isStaleApplicationError('ChunkLoadError: Loading chunk 12 failed'));
  assert(!lib.isStaleApplicationError('Network timeout'));
});
test('an obsolete auth cookie cannot erase a valid local PocketBase session', () => {
  const pb = new PocketBase('http://local.invalid');
  const token = 'header.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.sig';
  pb.authStore.save(token, { id: 'user00000000001' });
  const document = { cookie: 'pb_auth=invalid' };
  function MockPocketBase() { return pb; }
  const lib = load('pocketbase.ts', { document, window: { location: { protocol: 'https:' } }, localStorage: { getItem: () => '1' }, process: { env: {} } }, { pocketbase: { default: MockPocketBase, BaseAuthStore }, './pocketbaseAddress': { pocketbaseAddress: () => 'http://local.invalid' }, './productionRevisionTracking': { installProductionRevisionTracking: () => {} }, './orderDeliveryTracking': { installOrderDeliveryTracking: () => {} } });
  assert.equal(lib.default.authStore.token, token); assert(lib.default.authStore.isValid); assert.match(document.cookie, /pb_auth=/);
});
test('localhost login writes a readable HTTP session cookie and logout expires it', () => {
  const pb = new PocketBase('http://local.invalid');
  const document = { cookie: '' };
  function MockPocketBase() { return pb; }
  load('pocketbase.ts', { document, window: { location: { protocol: 'http:' } }, localStorage: { getItem: () => '0' }, process: { env: {} } }, { pocketbase: { default: MockPocketBase, BaseAuthStore }, './pocketbaseAddress': { pocketbaseAddress: () => 'http://local.invalid' }, './productionRevisionTracking': { installProductionRevisionTracking: () => {} }, './orderDeliveryTracking': { installOrderDeliveryTracking: () => {} } });
  const token = 'header.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.sig';
  pb.authStore.save(token, { id: 'user00000000001' });
  assert.doesNotMatch(document.cookie, /;\s*(Secure|Expires|Max-Age)/i);
  assert.match(document.cookie, /SameSite=Lax/i);
  const session = new BaseAuthStore();
  session.loadFromCookie(document.cookie.split(';')[0]);
  assert.equal(session.token, token);
  assert(session.isValid);
  pb.authStore.clear();
  assert.match(document.cookie, /Expires=.*1970/i);
});
test('expired cookies do not keep middleware redirecting login back into an empty protected page', () => {
  const response = (kind, url) => ({ kind, url: url?.toString(), deleted: [], cookies: { delete(name) { this.owner.deleted.push(name); } } });
  const make = (kind, url) => { const value = response(kind, url); value.cookies.owner = value; return value; };
  const lib = load('../middleware.ts', {}, { 'next/server': { NextResponse: { next: () => make('next'), redirect: url => make('redirect', url) } }, pocketbase: { BaseAuthStore } });
  const request = path => ({ url: 'https://app.example' + path, headers: { get: () => 'pb_auth=broken' }, cookies: { get: () => ({ value: 'broken' }) }, nextUrl: { pathname: path, searchParams: new URLSearchParams() } });
  const login = lib.middleware(request('/login')); assert.equal(login.kind, 'next'); assert(login.deleted.includes('pb_auth'));
  assert.equal(lib.middleware(request('/confirmare-cont')).kind,'next');
  assert.equal(new URL(lib.middleware(request('/cont')).url).pathname,'/login');
  const protectedPage = lib.middleware(request('/calendar')); assert.equal(new URL(protectedPage.url).pathname, '/login'); assert(protectedPage.deleted.includes('pb_auth'));
});
test('version endpoint returns the current public build identifier without cache', () => {
  const lib = load('../app/api/app-version/route.ts', { process: { env: { NEXT_PUBLIC_APP_BUILD_ID: 'fixture-build' } }, Response });
  const response = lib.GET(); assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
  return response.json().then(data => assert.equal(data.version, 'fixture-build'));
});
