import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

function load(file, imports, globals = {}) {
  const source = fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require(name) {
    assert.ok(Object.hasOwn(imports, name), name);
    return imports[name];
  }, ...globals });
  return exports;
}

test('preferences hydrate after the server snapshot and never copy values across keys', () => {
  let state, hydrated = false;
  const values = new Map([['first', '4'], ['broken', '{']]);
  const localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const react = { useState(init) {
    state ??= init();
    return [state, next => { state = next; }];
  } };
  const api = load('hooks/usePersistentState.ts', {
    react, './useHydrated': { useHydrated: () => hydrated },
  }, { window: {}, localStorage });
  const render = key => {
    const previous = state;
    const result = api.usePersistentState(key, 1);
    return previous && previous !== state ? api.usePersistentState(key, 1) : result;
  };
  assert.equal(render('first')[0], 1);
  hydrated = true;
  const [value, save] = render('first');
  assert.equal(value, 4);
  save(previous => previous + 1);
  assert.equal(values.get('first'), '5');
  assert.equal(render('second')[0], 1);
  assert.equal(render('broken')[0], 1);
  assert.equal(render('first')[0], 5);
});

test('late material responses cannot populate a different order', async () => {
  const responses = new Map();
  const pb = { collection: name => ({
    getList: (_page, _count, { filter }) => new Promise(resolve => responses.set(filter + name, resolve)),
    getFullList: async () => [],
  }) };
  const react = {
    useRef: current => ({ current }), useCallback: fn => fn,
    useEffect: fn => { cleanup = fn(); },
    useState: initial => [initial, value => writes.push(value)],
  };
  let cleanup;
  const writes = [];
  const { default: manager } = load('app/comenzi/[id]/ManagerMateriale.tsx', {
    react, 'react/jsx-runtime': jsx, '@/lib/pocketbase': { default: pb },
  });
  function mount(comandaId) {
    const element = manager({ comandaId });
    assert.equal(element.key, comandaId);
    element.type(element.props);
  }
  async function complete(id) {
    for (const name of ['necesar_materiale', 'consum_materiale']) {
      responses.get('comanda_id="' + id + '"' + name)({ items: [id] });
    }
    await new Promise(resolve => setImmediate(resolve));
  }
  mount('old');
  cleanup();
  mount('current');
  await complete('current');
  assert.deepEqual(writes, [['current'], ['current'], []]);
  await complete('old');
  assert.equal(writes.length, 3);
  cleanup();
});
