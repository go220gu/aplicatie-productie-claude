import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function handlers(file, names, context) {
  const text = fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(source))) {
      declarations.push('const ' + node.getText(source) + ';');
    }
    if (ts.isFunctionDeclaration(node) && names.includes(node.name?.getText(source))) {
      declarations.push(node.getText(source));
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(declarations.length, names.length);
  const code = ts.transpileModule(declarations.join('\n') + '\nexports.api = {' + names.join(',') + '};', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, ...context });
  return exports.api;
}

test('deferred OneSignal initialization uses the current account and skips a stale retry',async()=>{
  const {outputText}=ts.transpileModule(fs.readFileSync(new URL('../components/OneSignalInit.tsx',import.meta.url),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  });
  const effects=[],exports={},window={},logins=[];
  const authStore={model:{id:'old'},onChange:()=>()=>{}};
  const imports={
    react:{useRef:current=>({current}),useEffect:fn=>effects.push(fn)},
    '@/lib/pocketbase':{default:{authStore}},
  };
  vm.runInNewContext(outputText,{
    exports,window,process:{env:{NEXT_PUBLIC_ONESIGNAL_APP_ID:'fixture'}},
    document:{querySelector:()=>true},Notification:{permission:'granted'},
    setTimeout:fn=>{authStore.model=null;fn();},require:name=>imports[name],
  });
  exports.default();
  const cleanups=effects.map(effect=>effect());
  authStore.model={id:'current'};
  await window.OneSignalDeferred[0]({init:async()=>{},User:{login:async id=>logins.push(id)}});
  cleanups.forEach(cleanup=>cleanup());
  assert.deepEqual(logins,['current']);
});

test('only an explicit admin role grants administrative access', () => {
  let admin;
  const {processUser}=handlers('context/AuthProvider.tsx',['processUser'],{
    setUser:()=>{},setIsAdmin:value=>{admin=value;},
  });
  for (const [roles,expected] of [[['admin'],true],['admin',true],['admin_assistant',false],[['sales'],false],[null,false]]) {
    processUser({roluri:roles,email:'admin@example.invalid',username:'admin'});
    assert.equal(admin,expected);
  }
  processUser(null);
  assert.equal(admin,false);
});

test('failed read receipts never delete notifications and refresh the list', async()=>{
  const deleted=[], refreshed=[];
  const {markAsRead,markAllRead}=handlers('components/Sidebar.tsx',['markAsRead','markAllRead'],{
    setNotificari:()=>{}, showHistory:false,notificari:[{id:'one'}],userModel:{id:'me'},
    confirm:()=>true,t:k=>k,machineAlertInfo:()=>false,console:{warn(){},error(){}},
    fetchNotificari:()=>refreshed.push(true),
    pb:{collection:()=>({getFullList:async()=>[{id:'one'}],update:async()=>{throw Error('offline');},delete:id=>deleted.push(id)})},
  });
  await markAsRead('one');
  await markAllRead();
  assert.deepEqual(deleted,[]);
  assert.equal(refreshed.length,2);
});

test('operator scanner ignores a late import and duplicate frames, then releases the camera once', async () => {
  const file='app/operator/scan/page.tsx';
  const {outputText}=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  });
  const effects=[], changes=[], exports={};
  let created=0, cleared=0, decode;
  class Scanner {
    constructor(){ created++; }
    render(callback){ decode=callback; }
    async clear(){ cleared++; }
  }
  const imports={
    react:{useState:initial=>[initial,value=>changes.push(value)],useEffect:fn=>effects.push(fn),useRef:()=>({})},
    'react/jsx-runtime':{jsx:()=>null,jsxs:()=>null},'next/navigation':{useSearchParams:()=>new URLSearchParams()},
    'html5-qrcode':{Html5QrcodeScanner:Scanner},
  };
  vm.runInNewContext(outputText,{exports,URL,require:name=>imports[name]||{}});
  exports.default();
  const start=effects[0];
  start()();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(created,0);
  const stop=start();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(created,1);
  decode('https://example.invalid/?id=m');
  decode('https://example.invalid/?id=duplicate');
  stop();
  assert.deepEqual(changes,['m','form']);
  assert.equal(cleared,1);
});

test('operator scan rejects invalid or unavailable quantities before changing stock', async () => {
  const writes = [], errors = [], events = [];
  const material = { id:'m', expand:{formate_via_material_id:[{id:'f',stoc:3,factor_conversie:2}]} };
  // Stocul se scade numai pe server, într-o singură tranzacție.
  const pb = {authStore:{model:{id:'u'}},collection:()=>({getOne:async()=>({...material,stoc_curent:1})})};
  const comercial = async (path,body)=>{writes.push([path,{...body}]);return {total:7};};
  async function submit(cantitate, saving=false) {
    const { handleSubmit } = handlers('app/operator/scan/page.tsx',['handleSubmit'],{
      pb,comercial,material,formatId:'f',orderId:'order',cantitate,saving,
      setError:value=>errors.push(value),setStep:step=>events.push(step),setSaving:()=>{},
      checkMaterialStockAlerts:async(id,total)=>events.push([id,total]),
    });
    await handleSubmit({preventDefault(){}});
  }
  for (const value of ['0','-1','1.5','2abc','4']) await submit(value);
  await submit('1',true);
  assert.equal(writes.length,0);
  assert.equal(errors.filter(Boolean).length,5);
  await submit('2');
  assert.deepEqual(writes,[['stoc/scade',{comanda:'order',format:'f',cantitate:2}]]);
  assert.deepEqual(events,[['m',7],'done']);
});

test('calendar preview shares pending reads and ignores old or dismissed results', async () => {
  const reads = [];
  let tip;
  const { showOrderTip, hideOrderTip } = handlers('components/CalendarCellEditor.tsx', ['showOrderTip', 'hideOrderTip'], {
    articlePreviewEnabled: true, ctrlDown: true, hoveredOrder: { current: null },
    pendingTips: { current: new Map() }, tipCacheRef: { current: {} }, emptyTip: null,
    setTip: value => tip = value,
    pb: { collection: () => ({ getOne() {
      const read = Promise.withResolvers();
      reads.push(read);
      return read.promise;
    } }) },
  });
  const old = showOrderTip({}, 'old');
  const current = showOrderTip({}, 'new');
  const repeated = showOrderTip({}, 'new');
  assert.equal(reads.length, 2);
  reads[1].resolve({ titlu: 'New' });
  await Promise.all([current, repeated]);
  reads[0].resolve({ titlu: 'Old' });
  await old;
  assert.equal(tip.titlu, 'New');
  const dismissed = showOrderTip({}, 'dismissed');
  hideOrderTip();
  reads[2].resolve({ titlu: 'Dismissed' });
  await dismissed;
  assert.equal(tip, null);
});

const chat = 'app/comenzi/[id]/ChatComanda.tsx';
test('late chat polling cannot replace a newer message list', async () => {
  const old = Promise.withResolvers();
  let messages = [], first = true;
  const { refreshChat } = handlers(chat, ['refreshChat'], {
    comandaId: 'order', refreshSequence: { current: { requested: 0, applied: 0 } },
    setComentarii: update => messages = update(messages),
    pb: { collection: () => ({ getList: async () => {
      if (first) { first = false; return old.promise; }
      return { items: [{ id: 'new' }] };
    } }) },
  });
  const pending = refreshChat();
  await refreshChat();
  old.resolve({ items: [{ id: 'old' }] });
  await pending;
  assert.equal(messages[0].id, 'new');
});

test('partial uploads restore only unconfirmed files without overwriting a new draft', async () => {
  const writes = [], errors = [];
  const second = Promise.withResolvers();
  let draft = 'caption', files = ['first', 'second', 'third'];
  const { trimite } = handlers(chat, ['trimite'], {
    FormData, comandaId: 'order', mesajNou: draft, files, sending: { current: false },
    inputRef: { current: null }, mesajNouRef: {}, committedSpeechTextRef: {},
    setMesajNou: v => draft = typeof v === 'function' ? v(draft) : v,
    setFiles: v => files = typeof v === 'function' ? v(files) : v,
    stopSpeechRecognition() {}, setLoading() {}, setShowMentions() {}, setShowEmojis() {},
    setSpeechError() {}, refreshChat() {}, alert: message => errors.push(message),
    pb: { authStore: { model: { id: 'user' } }, collection: () => ({
      getOne: async () => ({ titlu: 'Job' }), getFullList: async () => [],
      create: async data => {
        writes.push(data.get('atasament'));
        if (writes.length === 2) await second.promise;
      },
    }) },
  });
  const event = { preventDefault() {} };
  const pending = trimite(event);
  await trimite(event);
  draft = 'next message';
  files = ['new'];
  second.reject(Error('offline'));
  await pending;
  assert.deepEqual(writes, ['first', 'second']);
  assert.equal(draft, 'next message');
  assert.deepEqual([...files], ['second', 'third', 'new']);
  assert.equal(errors.length, 1);
});

test('hall task retries only a validation error specific to done_at', async () => {
  for (const [status, data, expected] of [[400, { done_at: {} }, 2], [400, { done_at: {}, done: {} }, 1], [403, {}, 1], [0, {}, 1]]) {
    const writes = [], errors = [];
    const { toggleComandaDone } = handlers('app/hala/proiecte/[id]/page.tsx', ['rejectedDoneAt', 'toggleComandaDone'], {
      user: { id: 'user' }, order: { id: 'order' }, comandaId: 'order',
      taskVersion: { current: 0 }, personalTaskBusy: false, setPersonalTaskBusy() {},
      alert: message => errors.push(message), reloadPersonalTaskForComanda() {},
      pb: { collection: () => ({
        getFullList: async () => [{ id: 'task' }],
        update: async (_, patch) => {
          writes.push(patch);
          if (writes.length === 1) throw { status, response: { data } };
        },
      }) },
    });
    await toggleComandaDone(true);
    assert.equal(writes.length, expected);
    assert.equal(errors.length, expected === 2 ? 0 : 1);
    if (expected === 2) assert.equal('done_at' in writes[1], false);
  }
});
