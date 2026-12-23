import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import PB from 'pocketbase';
import ts from 'typescript';
import vm from 'node:vm';

test('mail setup is explicitly enabled, administrator only, scoped to this site and hides secrets',async()=>{
  const env={NEXT_PUBLIC_POCKETBASE_URL:'https://pb.invalid'};
  let role='operator',calls=0;
  const access={authenticate:async()=>({client:{authStore:{record:{roluri:[role]}}}}),
    administrator:async()=>({}),readBody:async()=>({})};
  const source=fs.readFileSync(new URL('../app/api/admin/account-mail/route.ts',import.meta.url),'utf8');
  const route={};
  const services={canSetupMail:()=>env.ALLOW_MAIL_SETUP==='true',MailConfigError:class extends Error{},
    configureMail:async()=>{calls++;throw Error('privateSMTP')},mailInfo:async()=>({enabled:false})};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    {exports:route,URL,Response,process:{env},require:n=>n.endsWith('accountMail')?services:{workflowServerAccess:access}});
  const req=(origin='https://app.invalid')=>new Request('https://app.invalid/api/admin/account-mail',{headers:{origin}});
  assert.equal((await route.GET(req())).status,403);
  role='admin';
  assert.equal((await route.POST(req())).status,403);
  env.ALLOW_MAIL_SETUP='true';
  assert.equal((await route.POST(req('https://other.invalid'))).status,403);
  env.POCKETBASE_URL='https://different.invalid';
  assert.equal((await route.POST(req())).status,403);
  delete env.POCKETBASE_URL;
  assert.equal(calls,0);
  const failed=await route.POST(req());
  assert.equal(calls,1);
  assert.equal(failed.status,503);
  assert.doesNotMatch(await failed.text(),/privateSMTP/);
  assert.match((await route.GET(req())).headers.get('cache-control'),/no-store/);
});

test('local SMTP capture and isolated PocketBase enforce verified recovery, email changes and offline passwords',async()=>{
const root=fs.mkdtempSync(path.resolve(import.meta.dirname,'../../Test_Output/account-mail-')),bin=path.resolve(import.meta.dirname,'../../Test_Output/pocketbase-0.40.6/pocketbase.exe'),email='test@example.invalid',pw=crypto.randomUUID()
fs.mkdirSync(root+'/empty_hooks');fs.copyFileSync(new URL('../deploy/pocketbase/account_mail.pb.js',import.meta.url),root+'/empty_hooks/account_mail.pb.js');
const opts=['--dir',root+'/data','--hooksDir',root+'/empty_hooks','--migrationsDir',root+'/empty_migrations','--publicDir',root+'/empty_public']

const init=cp.spawnSync(bin,['superuser','upsert',email,pw,...opts],{cwd:root,windowsHide:true})
assert.equal(init.status,0)
const port=await new Promise(ok=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{let p=s.address().port;s.close(()=>ok(p))})})
const child=cp.spawn(bin,['serve','--http=127.0.0.1:'+port,...opts],{cwd:root,windowsHide:true,stdio:'ignore'})
try{
const pb=new PB('http://127.0.0.1:'+port)
for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,100));if(child.exitCode!==null)throw Error('startup');try{await pb.health.check();break}catch{}}
await pb.collection('_superusers').authWithPassword(email,pw)

const source=fs.readFileSync(new URL('../lib/server/accountMail.ts',import.meta.url),'utf8'),mod={}
const config={ALLOW_MAIL_SETUP:'true',ACCOUNT_MAIL_APP_URL:'https://demo.invalid'}
new Function('exports','process',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,{env:config})
const mails=[]
const smtp=net.createServer(socket=>{
 socket.setEncoding('utf8')
 let data=false,buffer='',body=''
 socket.write('220 local ready\r\n')
 socket.on('data',s=>{
   buffer+=s;let i
   while((i=buffer.indexOf('\r\n'))>=0){
    const line=buffer.slice(0,i);buffer=buffer.slice(i+2)
    if(data){if(line!=='.'){body+=line+'\n';continue}
      mails.push(body);body='';data=false;socket.write('250 ok\r\n')
    }else if(line.startsWith('EHLO'))socket.write('250 localhost\r\n')
    else if(line==='DATA'){data=true;socket.write('354 go\r\n')}
    else if(line==='QUIT')socket.end('221 bye\r\n')
    else socket.write('250 ok\r\n')
   }
 })
})
await new Promise(r=>smtp.listen(0,'127.0.0.1',r))
try{
await pb.settings.update({smtp:{enabled:true,host:'127.0.0.1',port:smtp.address().port,tls:false,username:'',password:''}})
const act=(action,extra={})=>mod.configureMail(pb,{action,confirm:true,...extra})
const enable=()=>act('enable',{brand:'Test Factory',sender:'sender@example.invalid',logo:'https://demo.invalid/logo.png'})
assert.equal((await mod.mailInfo(pb)).enabled,false)
await assert.rejects(act('enable',{brand:'Test',sender:'sender@example.invalid',logo:'http://example.invalid/logo'}))
await enable()
assert.equal((await mod.mailInfo(pb)).enabled,true)
const schema=await pb.collections.getOne('users')
schema.fields.find(f=>f.name==='email').required=false
schema.fields.push({type:'text',name:'login_name',required:true})
schema.indexes.push('CREATE UNIQUE INDEX idx_users_login_name ON users (login_name COLLATE NOCASE)')
await pb.collections.update('users',{fields:schema.fields,indexes:schema.indexes,passwordAuth:{enabled:true,identityFields:['login_name']}})
const users=pb.collection('users'),record=await users.create({login_name:'operator',email:'operator@example.invalid',password:pw,passwordConfirm:pw})
const guest=new PB(pb.baseURL),client=new PB(pb.baseURL)
const account=client.collection('users'),publicUsers=guest.collection('users')
await account.authWithPassword('operator',pw)
const wait=async n=>{for(let i=0;i<60&&mails.length<n;i++)await new Promise(r=>setTimeout(r,50));assert.equal(mails.length,n)}
const token=(i,action)=>{
 const body=mails[i].replace(/=\n/g,'').replace(/=3D/g,'=')
 const match=body.match(new RegExp('https://demo.invalid/confirmare-cont#'+action+'=([a-zA-Z0-9._-]+)'))
 assert(match,'expected '+action+' link');assert(body.includes('logo.png'))
 return match[1]
}
await publicUsers.requestPasswordReset(record.email)
await new Promise(r=>setTimeout(r,250))
assert.equal(mails.length,0)
await publicUsers.requestVerification(record.email)
await new Promise(r=>setTimeout(r,150))
assert.equal(mails.length,0)
await account.requestVerification(record.email)
await wait(1)
await publicUsers.confirmVerification(token(0,'verificare'))
assert.equal((await users.getOne(record.id)).verified,true)
await account.authWithPassword('operator',pw)
await account.requestEmailChange('second@example.invalid')
await wait(2)
await publicUsers.confirmEmailChange(token(1,'asociere'),pw)
const updated=await users.getOne(record.id)
assert.equal(updated.email,'second@example.invalid')
assert.equal(updated.verified,true)
await account.authWithPassword('operator',pw)
await publicUsers.requestPasswordReset(updated.email)
await wait(3)
const next=crypto.randomUUID()
await publicUsers.confirmPasswordReset(token(2,'resetare'),next,next)
await assert.rejects(account.authRefresh())
await assert.rejects(publicUsers.confirmPasswordReset(token(2,'resetare'),pw,pw))
await account.authWithPassword('operator',next)
await act('test',{to:'test@example.invalid'})
await wait(4)
const without=await users.create({login_name:'laser01',password:pw,passwordConfirm:pw})
await account.authWithPassword('laser01',pw)
await account.requestEmailChange('new@example.invalid')
await wait(5)
await publicUsers.confirmEmailChange(token(4,'asociere'),pw)
const firstMail=await users.getOne(without.id)
assert.equal(firstMail.email,'new@example.invalid')
assert.equal(firstMail.verified,true)
await act('disable')
assert.equal((await mod.mailInfo(pb)).enabled,false)
await publicUsers.requestPasswordReset(firstMail.email)
await new Promise(r=>setTimeout(r,170))
assert.equal(mails.length,5)
await account.authWithPassword('laser01',pw)
await account.update(without.id,{oldPassword:pw,password:next,passwordConfirm:next})
await assert.rejects(account.authWithPassword('laser01',pw))
await account.authWithPassword('laser01',next)
}finally{smtp.close()}

}finally{if(child.exitCode===null&&child.pid)await new Promise(ok=>{child.once('exit',ok);child.kill()})}

});
