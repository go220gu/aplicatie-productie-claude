import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import PocketBase, {BaseAuthStore} from 'pocketbase';
import ts from 'typescript';
import vm from 'node:vm';

function load(file, env, imports={}) {
  const {outputText}=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  const exports={};
  vm.runInNewContext(outputText,{exports,process:{env},require:name=>{
    assert(Object.hasOwn(imports,name),name);
    return imports[name];
  }});
  return exports;
}

test('simultaneous arrivals and departures commit once per user, with at most one device alert',async()=>{
  const output=path.resolve(import.meta.dirname,'../../Test_Output');
  const cwd=fs.mkdtempSync(path.join(output,'attendance-'));
  const binary=path.join(output,'pocketbase-0.40.6/pocketbase.exe');
  const args=['--dir',path.join(cwd,'data'),'--hooksDir',path.join(cwd,'hooks'),'--migrationsDir',path.join(cwd,'migrations')];
  const email='admin@example.invalid',password=crypto.randomUUID();
  const init=spawnSync(binary,['superuser','upsert',email,password,...args],{cwd,windowsHide:true});
  assert.equal(init.status,0);
  const port=await new Promise((resolve,reject)=>{
    const server=net.createServer().on('error',reject).listen(0,'127.0.0.1',()=>{
      const address=server.address(); server.close(()=>resolve(address.port));
    });
  });
  const host='127.0.0.1:'+port,base='http://'+host;
  const child=spawn(binary,['serve','--http='+host,...args],{cwd,stdio:'ignore',windowsHide:true});
  try {
    const admin=new PocketBase(base,new BaseAuthStore());
    for(let i=0;i<60;i++){
      try { await admin.collection('_superusers').authWithPassword(email,password); break; }
      catch { await new Promise(resolve=>setTimeout(resolve,100)); }
    }
    assert(admin.authStore.isValid);
    const users=await admin.collections.getOne('users');
    const relation={name:'user',type:'relation',collectionId:users.id,maxSelect:1};
    const field=name=>({name,type:'text'});
    await admin.collections.create({name:'pontaj_entries',type:'base',fields:[
      relation,field('device_id'),field('event_type'),field('server_ip'),
      {name:'created',type:'autodate',onCreate:true},
    ],listRule:'user = @request.auth.id',viewRule:'user = @request.auth.id',createRule:'user = @request.auth.id'});
    await admin.collections.create({name:'pontaj_alerts',type:'base',fields:[relation,field('device_id'),field('other_user')]});
    const env={POCKETBASE_URL:base,POCKETBASE_ADMIN_EMAIL:email,POCKETBASE_ADMIN_PASSWORD:password};
    // Hold both writes until both server requests have read the same predecessor.
    let gate=null;
    class ClockClient extends PocketBase {
      constructor(...args) {
        super(...args);
        this.beforeSend=async(url,options)=>{
          if(gate && options.method==='POST' && url.includes('/pontaj_entries/records')) {
            const current=gate;
            if(++current.count===2)current.release();
            await current.ready;
          }
          return {url,options};
        };
      }
    }
    const {POST}=load('app/api/pontaj/submit/route.ts',env,{
      pocketbase:{default:ClockClient,BaseAuthStore},'next/server':{NextResponse:Response},
      'node:crypto':crypto,'@/lib/pontaj':load('lib/pontaj.ts',env),
    });
    async function employee(name){
      const email=name+'@example.invalid';
      await admin.collection('users').create({email,password,passwordConfirm:password});
      const client=new PocketBase(base,new BaseAuthStore());
      const {token}=await client.collection('users').authWithPassword(email,password);
      return (event_type,extra={})=>POST(new Request(base+'/test',{
        method:'POST',headers:{Authorization:'Bearer '+token},
        body:JSON.stringify({event_type,device_id:'shared',...extra}),
      }));
    }
    const a=await employee('one'),b=await employee('two');
    const entries=()=>admin.collection('pontaj_entries').getFullList();
    const alerts=()=>admin.collection('pontaj_alerts').getFullList();
    async function pair(send,event,previous){
      const {promise,resolve}=Promise.withResolvers();
      gate={ready:promise,release:resolve,count:0};
      const timeout=setTimeout(resolve,3000);
      const responses=await Promise.all([send(event,{expected_previous:previous}),send(event,{expected_previous:previous})]);
      clearTimeout(timeout);
      assert.equal(gate.count,2);
      gate=null;
      assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
      const success=await responses.find(r=>r.ok).json();
      assert.equal(success.ok,true);
      return success.id;
    }
    assert.equal((await a('plecare')).status,409);
    const first=await pair(a,'sosire','');
    assert.equal((await entries()).length,1);
    const second=await pair(a,'plecare',first);
    assert.equal((await a('sosire',{expected_previous:''})).status,409);
    assert.equal((await a('sosire',{expected_previous:second,expected_day:'1990-01-01'})).status,409);
    assert.equal((await entries()).length,2);
    assert.equal((await alerts()).length,0);
    await pair(b,'sosire','');
    assert.equal((await alerts()).length,1);
    await admin.collections.delete('pontaj_alerts');
    const saved=await b('plecare');
    assert.equal(saved.status,200);
    assert.equal((await saved.json()).alert_failed,true);
    assert.equal((await b('plecare')).status,409);
    delete env.POCKETBASE_ADMIN_PASSWORD;
    await pair(a,'sosire',second);
    assert.equal((await entries()).length,5);
  } finally {
    if(child.exitCode===null && child.pid)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});
  }
});
