import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports, env, globals={}) {
  const source = fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, Response, URL, Buffer, process: { env }, ...globals,
    require(name) { assert.ok(Object.hasOwn(imports, name), name); return imports[name]; },
  });
  return exports;
}

test('Drive rejects malformed uploads and never creates folders after a lookup failure',async()=>{
  const logs=[];
  let signedIn=false;
  const client={authStore:{record:{roluri:['admin']}},collection:()=>({getOne:async()=>({id:'order',client:"Client's",titlu:'Test',este_ferma:false})})};
  const queries=[],writes=[];
  const files={
    list:async({q})=>{
      queries.push(q);
      if(queries.length===1)return {data:{files:[{id:'root'}]}};
      throw Error('private provider details');
    },
    create:async payload=>writes.push(payload),
  };
  const route=load('app/api/nas/route.ts',{
    '@/lib/server/workflowIssuesHttp':{workflowServerAccess:{authenticate:async()=>signedIn?{client}:null}},
    googleapis:{google:{auth:{OAuth2:class{setCredentials(){}}},drive:()=>({files})}},
    'next/server':{NextResponse:Response},'node:stream':{},
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test',GOOGLE_DRIVE_FOLDER_ID:'library'},{console:{error:(...args)=>logs.push(args)}});
  const post=values=>route.POST({headers:new Headers(),url:'https://example.invalid/api/nas',formData:async()=>({get:key=>values[key]??null})});

  assert.equal((await post({action:'make_firm',orderId:'order'})).status,401);
  assert.equal(queries.length,0);
  signedIn=true;
  assert.equal((await post({})).status,400);
  const result=await post({orderId:'order',path:'Design',file:new File(['demo'],'test.txt')});
  assert.equal(result.status,500);
  assert.equal(logs.length,1);
  assert.equal(logs[0][1].status,500);
  assert.deepEqual(Object.keys(logs[0][1]).sort(),['elapsedMs','operation','status']);
  assert.doesNotMatch(JSON.stringify(logs),/private provider details|Client|demo/);
  assert.ok(queries[0].includes("Client\\'s"));
  assert.equal(queries.length,2);
  assert.doesNotMatch(await result.text(),/private provider details/);
  assert.equal(writes.length,0);
});

test('quote folder rename uses the confirmed order and refuses ambiguous destinations',async()=>{
  const writes=[];
  const record={id:'order',client:'Firmă',titlu:'Panou',ibee_id:'12',este_ferma:true};
  let roles=['sales'],collision=true;
  const client={authStore:{get record(){return {roluri:roles};}},collection:name=>({
    role_permissions:{getFullList:async()=>[]},comenzi:{getOne:async()=>record},
  })[name]};
  const files={
    list:async({q})=>({data:{files:q.includes('Firma - Cotatie - Panou')?[{id:'quote'}]:collision?[{id:'existing'}]:[]}}),
    update:async payload=>writes.push(payload),
  };
  const route=load('app/api/nas/route.ts',{
    '@/lib/server/workflowIssuesHttp':{workflowServerAccess:{authenticate:async()=>({client})}},
    googleapis:{google:{auth:{OAuth2:class{setCredentials(){}}},drive:()=>({files})}},
    'next/server':{NextResponse:Response},'node:stream':{},
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test',GOOGLE_DRIVE_FOLDER_ID:'library'});
  const post=async(overrides={})=>route.POST(new Request('https://example.invalid/api/nas',{
    method:'POST',body:new URLSearchParams({action:'make_firm',orderId:'order',oldName:'Firma - Cotatie - Panou',newName:'12_Firm__Panou',...overrides}),
  }));
  assert.equal((await post()).status,403);
  roles=['admin'];
  assert.equal((await post({oldName:'other'})).status,409);
  assert.equal((await post()).status,409);
  assert.equal(writes.length,0);
  collision=false;
  assert.equal((await post()).status,200);
  assert.deepEqual(JSON.parse(JSON.stringify(writes)),[{fileId:'quote',requestBody:{name:'12_Firm__Panou'}}]);
});

test('backup panel identifies the configured server and stays unavailable on invalid configuration',()=>{
  const {backupPanel}=load('lib/backupPanel.ts',{});
  assert.equal(backupPanel('pb.example.invalid').href,'https://pb.example.invalid/_/');
  assert.equal(backupPanel('https://pb.example.invalid/').local,false);
  assert.equal(backupPanel('http://127.0.0.1:8090').local,true);
  for(const raw of [undefined,'','http://pb.example.invalid','https://user@host','https://host/path','javascript:alert(1)','https://host?key=test']) assert.equal(backupPanel(raw),null);
});

test('document permissions and order visibility precede Drive access and writes stay in the selected folder',async()=>{
  const slow=[];
  let now=0;
  let level='none', visible=true, session=false, parent='other', mime='text/plain', calls=0;
  const writes=[];
  const client={authStore:{record:{roluri:['sales']}},collection:name=>({
    role_permissions:{getFullList:async()=>[{role_id:'sales',permissions:{fise_comanda:level}}]},
    comenzi:{getOne:async id=>{
      if(!visible) throw {status:404};
      return {id,client:'Firm',titlu:'Test',este_ferma:true,ibee_id:'10'};
    }},
  })[name]};
  const files={
    list:async({q})=>{
      calls++;
      now+=1100;
      if(q.includes("name = '10_Firm_Test'"))return {data:{files:[{id:'root'}]}};
      if(q.includes("'root' in parents"))return {data:{files:[{id:'sub'}]}};
      assert.ok(q.includes("'sub' in parents"));
      return {data:{files:[{id:'doc',name:'test.txt'}]}};
    },
    get:async()=>({data:{parents:[parent],mimeType:mime,trashed:false}}),
    update:async payload=>writes.push(payload),
    create:async payload=>writes.push(payload),
  };
  const route=load('app/api/nas/route.ts',{
    '@/lib/server/workflowIssuesHttp':{workflowServerAccess:{authenticate:async()=>session?{client}:null}},
    googleapis:{google:{auth:{OAuth2:class{setCredentials(){}}},drive:()=>({files})}},
    'next/server':{NextResponse:Response},'node:stream':{Readable},
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test',GOOGLE_DRIVE_FOLDER_ID:'library'},
  {Date:{now:()=>now},console:{warn:(_label,event)=>slow.push(event)}});
  const request=(method,path='Design',origin='https://example.invalid')=>{
    const params=new URLSearchParams({orderId:'order',id:'doc',path});
    const body=new FormData();
    for(const [k,v] of params)body.append(k,v);
    body.append('file',new File(['test'],'test.txt'));
    return route[method](new Request('https://example.invalid/api/nas?'+params,{method,headers:{origin},body:method==='POST'?body:undefined}));
  };
  for(const method of ['GET','POST','DELETE'])assert.equal((await request(method)).status,401);
  session=true;
  assert.equal((await request('GET')).status,403);
  level='edit';
  visible=false;
  for(const method of ['GET','POST','DELETE'])assert.equal((await request(method)).status,403);
  visible=true;
  assert.equal((await request('POST','unknown')).status,400);
  assert.equal((await request('DELETE','Design','https://other.invalid')).status,403);
  level='view';
  for(const method of ['POST','DELETE'])assert.equal((await request(method)).status,403);
  assert.equal(calls,0);
  assert.equal((await (await request('GET')).json())[0].id,'doc');
  assert.equal(slow.length,1);
  assert.equal(slow[0].elapsedMs,3300);
  assert.equal(slow[0].operation,'GET');
  level='edit';
  assert.equal((await request('DELETE')).status,403);
  parent='sub';
  mime='application/vnd.google-apps.folder';
  assert.equal((await request('DELETE')).status,403);
  assert.equal(writes.length,0);
  mime='text/plain';
  assert.equal((await request('POST')).status,200);
  let content='';
  for await(const part of writes[0].media.body) content+=part.toString();
  assert.equal(content,'test');
  assert.equal(writes[0].requestBody.parents[0],'sub');
  assert.equal((await request('DELETE')).status,200);
  assert.equal(writes[1].requestBody.trashed,true);
});

function notificationFixture() {
  const env = {}, saved = [], pushes = [];
  const rule = { active: true, template: '{mesaj}', recipients_config: '{"custom_users":["other","other"]}' };
  const pb = {
    filter: (_, params) => params,
    collection: name => ({
      notification_rules: { getList: async () => ({ items: [rule] }) },
      comenzi: { getOne: async () => ({ titlu: 'Test' }) },
      push_subscriptions: { getList: async () => ({ totalItems: 2 }) },
      notificari: {
        create: async row => saved.push(row),
        getList: async (_, __, { filter }) => ({
          items: saved.filter(row => row.user_id === filter.id && row.text === filter.text && row.link === filter.link),
        }),
      },
    })[name],
  };
  const access = { workflowServerAccess: {
    authenticate(request) {
      const role = request.headers.get('authorization');
      if (!role) throw Object.assign(Error(), { status: 401 });
      return { id: 'me', client: {
        authStore: { record: { id: 'me', roluri: [role] } },
        health: { check: async () => ({ code: 200 }) },
        collection: () => ({ getOne(id) {
          if (id !== 'order') throw Object.assign(Error(), { status: 403 });
        } }),
      } };
    },
    administrator: () => pb,
    readBody: request => request.json(),
  } };
  const deps = { './workflowIssuesHttp': access };
  const rules = load('lib/server/legacyNotificationRule.ts', {
    '../notifications': { getRecipientIdsForOrder: async () => ['agent'] },
  }, env);
  const doc = { exists: true, data: () => ({ tokens: ['private-token', '', null] }) };
  const imports = {
    'next/server': { NextResponse: Response },
    '@/lib/firebase-admin': {
      getFirebaseAdmin: () => ({ firestore: { collection: () => ({ doc: () => ({ get: async () => doc }) }) } }),
    },
    '@/lib/server/workflowIssuesHttp': access,
    '@/lib/server/legacyNotificationHttp': load('lib/server/legacyNotificationHttp.ts', deps, env),
    '@/lib/server/legacyNotificationRule': rules,
    '@/lib/notificationEvents': { NOTIFICATION_SLUGS: { chat_mesaj: {} } },
    '@/lib/server/legacyPush': { async deliverLegacyPush(items) {
      pushes.push(items);
      return Response.json({ ok: true });
    } },
  };
  function call(name, body = {}, role = 'admin') {
    const route = load('app/api/' + name + '/route.ts', imports, env);
    const headers = role ? { authorization: role } : {};
    return (route.POST || route.GET)(new Request('http://localhost/' + name, {
      headers, ...(route.POST && { method: 'POST', body: JSON.stringify(body) }),
    }));
  }
  return { call, saved, pushes, env, rule };
}

test('order access and configured recipients control legacy delivery', async () => {
  const { call, saved, pushes, rule } = notificationFixture();
  const send = (context, role) => call('notify', { slug: 'chat_mesaj', payload: { mesaj: '$&' }, context }, role);
  const order = { comandaId: 'order' };
  assert.equal((await send(order, '')).status, 401);
  assert.equal((await send({ comandaId: 'hidden' })).status, 403);
  assert.equal((await send({ ...order, extraUserIds: ['me'] })).status, 400);
  assert.equal((await send({ ...order, link: '//example.invalid' })).status, 400);
  assert.equal(saved.length + pushes.length, 0);
  assert.equal((await (await send(order, 'operator')).json()).recipientCount, 1);
  assert.equal(saved[0].user_id, 'other');
  assert.ok(saved[0].text.endsWith('$&'));
  assert.equal(pushes[0].length, 1);
  delete rule.recipients_config;
  assert.equal((await (await send(order)).json()).ok, false);
  rule.recipients = 'agent';
  await send(order);
  assert.equal(saved[1].user_id, 'agent');
});

test('push checks the entire batch before delivering to another account', async () => {
  const { call, saved, pushes } = notificationFixture();
  const item = { text: 'test', userId: 'other', link: '/order' };
  const self = { ...item, userId: 'me' };
  const send = notifications => call('push-send', { notifications }, 'operator');
  assert.equal((await send([self, item])).status, 403);
  assert.equal(pushes.length, 0);
  saved.push({ user_id: 'other', text: 'test', link: '/order' });
  assert.equal((await send([{ ...item, text: 'different' }])).status, 403);
  assert.equal((await send([self, item])).status, 200);
  assert.equal(pushes.length, 1);
});

test('test and diagnostic routes are not part of the installed application', () => {
  for (const name of ['test-pb', 'test-pocketbase', 'test-fcm-tokens', 'test-chat-notification', 'debug']) {
    assert.equal(fs.existsSync(new URL(`../app/api/${name}`, import.meta.url)), false, name);
  }
});
