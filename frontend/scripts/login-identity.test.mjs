import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import PB from 'pocketbase';
import {NextRequest} from 'next/server.js';

function load(file,imports={},env={}){
  const source=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  vm.runInNewContext(outputText,{exports,URL,Response,process:{env},require:name=>{assert(Object.hasOwn(imports,name));return imports[name];}});
  return exports;
}
const identity=load('lib/loginIdentity.ts');
const settings=load('lib/server/loginSettings.ts',{'../loginIdentity':identity});
const {identityPatch,normalizeIdentity,loginMode}=identity;

test('new accounts use private email, hidden addresses survive edits and names are normalized',()=>{
  assert.equal(normalizeIdentity('  Laser01 '),'laser01');
  assert.equal(normalizeIdentity(' J@example.invalid '),'J@example.invalid');
  assert.equal(loginMode(['email']),'legacy');
  assert.equal(loginMode(['login_name','email']),'mixed');
  assert.equal(loginMode(['login_name']),'local');
  assert.equal(loginMode(['custom']),'custom');
  assert.throws(()=>identityPatch('legacy','',''));
  assert.throws(()=>identityPatch('mixed','','a@example.invalid'));
  for(const name of ['xx','bad name','@operator','-test','a'.repeat(49)])assert.throws(()=>identityPatch('local',name,''));
  assert.equal(identityPatch('mixed','CNC01','').login_name,'cnc01');
  assert.equal(identityPatch('mixed','cnc01','a@example.invalid').emailVisibility,false);
  assert(!('email' in identityPatch('local','laser01','',{login_name:'laser01'})));
  assert(!('login_name' in identityPatch('legacy','unused','old@example.invalid')));
});

test('schema updates are opt-in, administrator only and same-origin',async()=>{
  let roles=['operator'],writes=0;
  const env={NEXT_PUBLIC_POCKETBASE_URL:'https://test.invalid'};
  const access={authenticate:async()=>({client:{authStore:{record:{roluri:roles}}}}),
    administrator:async()=>({}),readBody:async()=>({})};
  const {POST}=load('app/api/admin/security/route.ts',{
    '@/lib/server/workflowIssuesHttp':{workflowServerAccess:access},
    '@/lib/server/loginSettings':{...settings,saveLoginSettings:async()=>{writes++;}},
  },env);
  const post=(origin='https://app.invalid')=>POST(new Request('https://app.invalid/api/admin/security',{method:'POST',headers:{origin}}));
  assert.equal((await post()).status,403);
  env.ALLOW_AUTH_SETUP='true';
  assert.equal((await post()).status,403);
  roles=['admin'];
  assert.equal((await post('https://other.invalid')).status,403);
  env.POCKETBASE_URL='https://different.invalid';
  assert.equal((await post()).status,403);
  delete env.POCKETBASE_URL;
  assert.equal(writes,0);
  assert.equal((await post()).status,200);
  assert.equal(writes,1);
  const local=(host,origin)=>POST(new NextRequest('http://127.0.0.1:3000/api/admin/security',{
    method:'POST',headers:{host,origin},
  }));
  assert.equal((await local('127.0.0.1:3000','http://127.0.0.1:3000')).status,200);
  assert.equal((await local('localhost:3000','http://localhost:3000')).status,200);
  assert.equal((await local('127.0.0.1:3000','http://localhost:3000')).status,403);
  assert.equal((await local('127.0.0.1:3000','http://127.0.0.1:3001')).status,403);
  assert.equal((await local('other.invalid:3000','http://other.invalid:3000')).status,403);
  assert.equal(writes,3);
});

test('isolated PocketBase preserves existing IDs and passwords, optional addresses and local-only login',async()=>{
const root=fs.mkdtempSync(path.resolve(import.meta.dirname,'../../Test_Output/login-')),bin=path.resolve(import.meta.dirname,'../../Test_Output/pocketbase-0.40.6/pocketbase.exe'),email='test@example.invalid',pw=crypto.randomUUID()
const opts=['--dir',root+'/data','--hooksDir',root+'/empty_hooks','--migrationsDir',root+'/empty_migrations','--publicDir',root+'/empty_public']

const init=cp.spawnSync(bin,['superuser','upsert',email,pw,...opts],{cwd:root,windowsHide:true})
assert.equal(init.status,0)
const port=await new Promise(ok=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{let p=s.address().port;s.close(()=>ok(p))})})
const child=cp.spawn(bin,['serve','--http=127.0.0.1:'+port,...opts],{cwd:root,windowsHide:true,stdio:'ignore'})
try{
const pb=new PB('http://127.0.0.1:'+port)
for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,100));if(child.exitCode!==null)throw Error('startup');try{await pb.health.check();break}catch{}}
await pb.collection('_superusers').authWithPassword(email,pw)

const users=pb.collection('users');
const oldPassword=crypto.randomUUID().slice(0,9);
const original=await users.create({email:'legacy@example.invalid',password:oldPassword,passwordConfirm:oldPassword});
const second=await users.create({email:'old@example.invalid',password:pw,passwordConfirm:pw});
const before=await settings.readLoginSettings(pb);
assert.equal(before.mode,'legacy');
assert.equal(before.blocked,'');
const switchTo=(mode,current,patch={})=>settings.saveLoginSettings(pb,{mode,min:12,revision:current.revision,confirm:true,disableAlerts:true,...patch});
await assert.rejects(switchTo('local',before),settings.SettingsConflict);
await assert.rejects(switchTo('mixed',before,{confirm:false}),settings.SettingsConflict);
if(before.mailAlerts)await assert.rejects(switchTo('mixed',before,{disableAlerts:false}),settings.SettingsConflict);
await switchTo('mixed',before);
const mixed=await settings.readLoginSettings(pb);
assert.equal(mixed.mode,'mixed');
assert.equal(mixed.missing,2);
assert.equal(mixed.min,12);
assert.equal(mixed.mailAlerts,false);
const login=async name=>(await new PB(pb.baseURL).collection('users').authWithPassword(normalizeIdentity(name),
  [original.email,'ion.popescu'].includes(normalizeIdentity(name))?oldPassword:pw)).record.id;
assert.equal(await login(original.email),original.id);
await users.update(original.id,identityPatch('mixed','ion.popescu',original.email,original));
assert.equal(await login('Ion.Popescu'),original.id);
assert.equal(await login(original.email),original.id);
const create=(name,email='',password=pw)=>users.create({...identityPatch('mixed',name,email),password,passwordConfirm:password});
const laser=await create('laser01');
const cnc=await create('cnc01');
assert.equal(await login('laser01'),laser.id);
assert.equal(await login('cnc01'),cnc.id);
await assert.rejects(create('LASER01'));
await assert.rejects(create('testshort','','12345678'));
await assert.rejects(switchTo('local',mixed),settings.SettingsConflict);
await users.update(second.id,identityPatch('mixed','operator2','',second));
const mail=await create('operator3','real@example.invalid');
assert.equal(mail.emailVisibility,false);
assert.equal(mail.verified,false);
assert.equal(await login(mail.email),mail.id);
const managed=await users.update(cnc.id,{...identityPatch('mixed','cnc01','cnc@example.invalid',cnc)});
assert.equal(managed.id,cnc.id);
assert.equal(managed.emailVisibility,false);
assert.equal(managed.verified,false);
assert.equal(await login(managed.email),cnc.id);
assert.equal(await login('cnc01'),cnc.id);
await assert.rejects(switchTo('mixed',before),settings.SettingsConflict);
const ready=await settings.readLoginSettings(pb);
assert.equal(ready.missing,0);
await switchTo('local',ready);
assert.equal(await login('operator3'),mail.id);
await assert.rejects(login(mail.email));
await assert.rejects(users.update(second.id,{login_name:''}));
const local=await settings.readLoginSettings(pb);
assert.equal(local.mode,'local');
await switchTo('mixed',local);
assert.equal(await login(original.email),original.id);
}finally{if(child.exitCode===null&&child.pid)await new Promise(ok=>{child.once('exit',ok);child.kill()})}

});
