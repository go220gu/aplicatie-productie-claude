import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;

function recipients() {
  const tags = [
    { nume: 'A', user_associated: 'worker' },
    { nume: 'B', user_associated: 'worker' },
    { nume: 'C', user_associated: 'other' },
  ];
  const pb = {
    filter: (_, params) => params.name || params.role,
    collection: name => ({
      comenzi: { getOne: async () => ({ tags_persoane: ['A', 'B'], agent_vanzari_ref: { user_account: { id: 'sales' } } }) },
      global_tags: { getFullList: async ({ expand }) => expand ? [
        { expand: { linked_operators: [{ id: 'tag1', user_associated: 'worker' }, { id: 'unlinked' }] } },
        { expand: { linked_operators: { id: 'tag2', user_associated: 'worker' } } },
      ] : tags },
      users: { getFullList: async ({ filter }) => {
        if (filter) return [
          { id: 'admin', roluri: ['admin'] }, { id: 'buyer', roluri: ['aprovizionare'] },
          { id: 'other', roluri: ['admin_assistant'] },
        ];
        return [{ id: 'admin' }, { id: 'other' }];
      } },
    })[name],
  };
  const exports = {};
  vm.runInNewContext(compile(read('lib/notifications.ts')), {
    exports, require: name => name === './pocketbase' ? { default: pb } : {},
  });
  return exports;
}

test('role lookup stays on the client supplied by the server', async () => {
  const { getRecipientIdsForOrder } = recipients();
  const client = {
    filter: (_, params) => params.role,
    collection: name => ({
      comenzi: { getOne: async () => ({}) },
      users: { getFullList: async ({ filter }) => [{ id: 'server-user', roluri: [filter] }] },
    })[name],
  };
  assert.deepEqual([...await getRecipientIdsForOrder('order', 'admins', client)], ['server-user']);
});

test('order recipients use full lists, limit roles and deduplicate accounts', async () => {
  const { getRecipientIdsForOrder } = recipients();
  for (const [mode, expected] of [
    ['agent_si_operators', ['sales', 'worker']],
    ['persoane_comanda_cu_aprovizionare', ['sales', 'worker', 'buyer']],
    ['admins', ['admin']],
    ['toti_userii', ['admin', 'other']],
    ['unknown', []],
  ]) assert.deepEqual([...await getRecipientIdsForOrder('order', mode)], expected, mode);
});

test('linked operators resolve to accounts, never tag ids', async () => {
  const { getLinkedUserIdsForTags } = recipients();
  assert.deepEqual([...await getLinkedUserIdsForTags(['Laser'])], ['worker']);
});

test('permissions save only after a successful role lookup', async () => {
  const source = ts.createSourceFile('page.tsx', read('app/admin/drepturi/page.tsx'), ts.ScriptTarget.Latest, true);
  let handler;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'savePermissions') handler = node.initializer.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(handler);
  for (const state of ['offline', 'existing', 'missing']) {
    const writes = [], messages = [];
    const collection = {
      getList: async () => {
        if (state === 'offline') throw Error('offline');
        return { items: state === 'existing' ? [{ id: 'existing-id' }] : [] };
      },
      update: async id => writes.push(id),
      create: async data => writes.push(data.role_id),
    };
    const exports = {};
    vm.runInNewContext(compile('exports.save = ' + handler), {
      exports, selectedRoleForConfig: 'operator', permissions: { operator: { calendar: 'view' } },
      pb: { collection: () => collection, filter: (_, params) => params.role },
      setEroare: message => { if (message) messages.push(message); }, setInfo: () => {}, setInitiale: () => {}, setOcupat: () => {}, mesajEroare: e => e.message,
    });
    await exports.save();
    assert.deepEqual(writes, state === 'offline' ? [] : [state === 'existing' ? 'existing-id' : 'operator']);
    if (state === 'offline') assert.match(messages[0], /offline/);
  }
});
