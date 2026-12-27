import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const testModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/teamActivity.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: testModule, exports: testModule.exports });
const team = testModule.exports, plain = value => JSON.parse(JSON.stringify(value));
test('directory excludes self and requests only public team fields and existing favorites', async () => {
  const reads = [], controller = new AbortController();
  const pb = { collection: name => ({ getFullList: async options => { reads.push({ name, options }); return [{ id: 'self', name: 'Me' }, { id: 'col', nume_complet: 'Colegul' }]; }, getOne: async (id, options) => { reads.push({ name, id, options }); return { id, pinned_colleagues: ['col', 'hidden', 'col'] }; } }) };
  assert.equal(team.colleagueName({ id:'col', email:'private@example.invalid' }), 'col');
  const result = await team.loadTeamDirectory(pb, 'self', controller.signal);
  assert.deepEqual(plain(result.users.map(user => user.id)), ['col']); assert.deepEqual(plain(result.pinned), ['col', 'hidden']);
  assert.equal(reads[0].options.fields, 'id,name,nume_complet'); assert(reads.every(read => read.options.signal === controller.signal && read.options.requestKey === null));
});
test('activity keeps newest work session for each user and keeps sessions without order links', async () => {
  const pb = { collection: name => ({ getFullList: async options => { assert.equal(name, 'work_sessions'); assert.equal(options.sort, '-start'); assert.equal(options.filter, 'end=""'); return [{ id: 'new', user: 'u1', expand: { comanda: { id: 'order' } } }, { id: 'old', user: 'u1' }, { id: 'custom', user: 'u2' }]; } }) };
  const result = await team.loadColleagueActivities(pb); assert.equal(result.u1.id, 'new'); assert.equal(result.u2.id, 'custom');
});
test('favorites reread current account and patch only the relation, keeping roles and other preferences', async () => {
  const user = { id: 'self', pinned_colleagues: ['a', 'remote'], roluri: ['admin'], table_config: { keep: true } }, writes = [];
  const pb = { collection: () => ({ getOne: async () => structuredClone(user), update: async (id, payload) => { writes.push({ id, payload: plain(payload) }); Object.assign(user, plain(payload)); return user; } }) };
  await team.changePinnedColleague(pb, 'self', 'b', true); await team.changePinnedColleague(pb, 'self', 'a', false);
  assert.deepEqual(user.pinned_colleagues, ['remote', 'b']); assert.deepEqual(user.roluri, ['admin']); assert.equal(user.table_config.keep, true); assert(writes.every(write => Object.keys(write.payload).join(',') === 'pinned_colleagues'));
  await team.changePinnedColleague(pb, 'self', 'b', true); assert.equal(writes.length, 2);
});
test('favorites failure remains retryable and invalid self-selection cannot write', async () => {
  let fail = true, writes = 0;
  const pb = { collection: () => ({ getOne: async () => ({ pinned_colleagues: ['a'] }), update: async () => { if (fail) throw Error('Offline'); writes++; } }) };
  await assert.rejects(team.changePinnedColleague(pb, 'self', 'b', true)); assert.equal(writes, 0); fail = false;
  assert.deepEqual(plain(await team.changePinnedColleague(pb, 'self', 'b', true)), ['a', 'b']);
  await assert.rejects(team.changePinnedColleague(pb, 'self', 'self', true)); assert.equal(writes, 1);
});
