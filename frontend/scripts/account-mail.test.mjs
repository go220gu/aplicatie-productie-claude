import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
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
  const editor=new Request('https://app.invalid/api/admin/account-mail?view=design',{headers:{origin:'https://app.invalid'}});
  let edits=0;
  services.customize=async()=>{edits++};
  assert.equal((await route.POST(editor)).status,403);
  role='admin';
  assert.equal((await route.POST(editor)).status,200);
  assert.equal(edits,1);
  assert.equal(calls,0);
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
