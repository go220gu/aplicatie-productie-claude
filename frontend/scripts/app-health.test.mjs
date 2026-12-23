import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import ts from 'typescript';

function load(file, globals={}) {
  const {outputText}=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  const exports={};
  vm.runInNewContext(outputText,{exports,URL,Response,...globals});
  return exports;
}
const env={POCKETBASE_ADMIN_EMAIL:'fixture',POCKETBASE_ADMIN_PASSWORD:'fixture',
  GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',GOOGLE_REFRESH_TOKEN:'fixture',
  NOTIFICATIONS_V2_ENABLED:'true',NEXT_PUBLIC_APP_BUILD_ID:'build-42'};
function api(role,read,config=env){
  const access={
    authenticate:async()=>role?{client:{authStore:{record:{roluri:role}}}}:null,
    administrator:async()=>({backups:{getFullList:read}}),
  };
  return load('app/api/admin/health/route.ts',{process:{env:config},require:()=>({workflowServerAccess:access})}).GET;
}

test('health page and server both require administrative access before backup lookup',async()=>{
  const nav=load('lib/adminNavigation.ts');
  for(const admin of [true,false]){
    assert.equal(nav.accessibleAdminPages(admin,()=> 'edit').some(p=>p.path==='/admin/sanatate'),admin);
  }
  let reads=0;
  for(const role of [null,'nonadmin',['operator']]){
    const res=await api(role,()=>{reads++;})();
    assert.equal(res.status,role?403:401);
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.doesNotMatch(await res.text(),/fixture|build-42/);
  }
  assert.equal(reads,0);
});

test('server exposes only latest valid archive time and coarse configuration',async()=>{
  const copies=[
    {modified:'2026-01-03T00:00:00Z',size:10,key:'private.zip'},
    {modified:'2026-01-01T00:00:00Z',size:20},
    {modified:'2026-01-04T00:00:00Z',size:0},
  ];
  const res=await api(['admin'],async()=>copies)();
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const data=await res.json();
  assert.equal(data.version,'build-42');
  assert.equal(data.notifications,true);
  assert.equal(data.drive,true);
  assert.equal(data.firebase,false);
  assert.deepEqual(data.backup,{state:'available',modified:Date.parse(copies[0].modified)});
  assert.doesNotMatch(JSON.stringify(data),/private|fixture/);
});

test('missing configuration, empty list and failed archive access remain distinct',async()=>{
  let reads=0;
  const empty=async()=>{reads++;return []};
  assert.equal((await (await api('admin',empty,{})()).json()).backup.state,'unknown');
  assert.equal(reads,0);
  assert.equal((await (await api('admin',empty)()).json()).backup.state,'empty');
  const failure=await api('admin',async()=>{throw Error('private')})();
  const data=await failure.json();
  assert.equal(data.backup.state,'unknown');
  assert.doesNotMatch(JSON.stringify(data),/private/);
});

test('monitor stores bounded, redacted samples and releases listeners after account change',()=>{
  let deliver, disconnected=false;
  const window=new EventTarget();
  const health=load('lib/appHealth.ts',{window,location:{origin:'https://app.invalid'},
    PerformanceObserver:class{
      constructor(callback){deliver=entries=>callback({getEntries:()=>entries})}
      observe(){}
      disconnect(){disconnected=true}
    }});
  const stop=health.observeHealth('admin','https://pb.invalid');
  const sample={name:'https://app.invalid/api/orders/private?token=fixture',duration:100,initiatorType:'fetch',responseStatus:200};
  deliver([{...sample,name:'https://other.invalid/api/secret'},{...sample,initiatorType:'img'}]);
  assert.equal(health.readHealth('admin').length,0);
  deliver(Array(400).fill(sample));
  deliver([{...sample,duration:3000,responseStatus:500},{...sample,name:'https://pb.invalid/api/records',responseStatus:0}]);
  window.dispatchEvent(new Event('offline'));
  window.dispatchEvent(Object.assign(new Event('unhandledrejection'),{reason:{name:'AbortError'}}));
  window.dispatchEvent(Object.assign(new Event('error'),{message:'private'}));
  const rows=health.readHealth('admin');
  assert.equal(rows.length,200);
  assert.equal(health.readHealth('other').length,0);
  assert.doesNotMatch(JSON.stringify(rows),/fixture|private|invalid/);
  const stats=health.summarize(rows);
  assert.equal(stats.calls,198);
  assert.equal(stats.slow,1);
  assert.equal(stats.errors,1);
  assert.equal(stats.unknown,1);
  assert.equal(stats.issues.length,3, "a slow 500 is one incident");
  health.clearHealth('admin');
  assert.equal(health.readHealth('admin').length,0);
  stop();
  window.dispatchEvent(new Event('offline'));
  deliver([sample]);
  assert.equal(disconnected,true);
  assert.equal(health.readHealth('admin').length,0);
});
