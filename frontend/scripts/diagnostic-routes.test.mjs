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
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test'},{console:{error:(...args)=>logs.push(args)}});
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
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test'});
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
  },{GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',GOOGLE_REFRESH_TOKEN:'test'},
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
    '@/lib/server/diagnosticRoute': load('lib/server/diagnosticRoute.ts', deps, env),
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

test('diagnostics only read data and hide device tokens', async () => {
  const { call, saved, pushes, env } = notificationFixture();
  for (const endpoint of ['test-pb', 'test-pocketbase', 'test-fcm-tokens', 'test-chat-notification']) {
    assert.equal((await call(endpoint, {}, 'operator')).status, 403);
  }
  assert.equal((await (await call('test-pb')).json()).success, true);
  assert.equal((await (await call('test-pocketbase')).json()).details.readOnly, true);
  const report = await (await call('test-fcm-tokens', { userId: 'other' })).json();
  assert.equal(report.details.tokensCount, 1);
  assert.doesNotMatch(JSON.stringify(report), /private-token/);
  const preview = await call('test-chat-notification', { comandaId: 'order' });
  assert.deepEqual((await preview.json()).recipients, ['other']);
  env.NOTIFICATIONS_V2_ENABLED = 'true';
  assert.equal((await call('test-chat-notification')).status, 410);
  assert.equal(saved.length + pushes.length, 0);
});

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

const kinds = ['rules', 'chat-recipients', 'notification-flow', 'operator-link', 'planificare'];
function fixture() {
  const env = {};
  let privileged = 0;
  const user = { id: 'operator', email: 'operator@example.invalid', name: 'Test' };
  const tags = [
    { id: 'machine', tip: 'utilaj', nume: 'Laser', linked_operators: [] },
    { id: 'machine2', tip: 'utilaj', nume: 'Laser_Mare', linked_operators: ['person'] },
    { id: 'person', tip: 'persoana', nume: 'Test', user_associated: user.id },
  ];
  const order = { id: 'order', tags_persoane: ['person', 'Test'], planificare_resurse: { Laser_Mare__2: {} } };
  const pb = {
    filter: (_, params) => params.email || params.role,
    collection: name => ({
      comenzi: { getOne: async id => {
        if (id !== order.id) throw Error('internal fixture details');
        return order;
      } },
      users: {
        getOne: async () => user,
        getList: async (_, __, options) => ({ items: options.filter === user.email ? [user] : [] }),
        getFullList: async () => [],
      },
      global_tags: { getFullList: async () => tags },
      notification_rules: { getFullList: async () => [{ slug: 'chat', active: true }] },
    })[name],
  };
  const workflowServerAccess = {
    async authenticate(request) {
      const token = request.headers.get('authorization');
      if (!token) throw Object.assign(Error('no session'), { status: 401 });
      const record = { id: 'actor', roluri: token === 'Bearer allowed' ? ['operator', 'admin'] : ['admin_assistant'] };
      return { id: record.id, client: { authStore: { record } } };
    },
    readBody: request => request.json(),
    administrator() { privileged++; return pb; },
  };
  const shared = load('lib/server/diagnosticRoute.ts', { './workflowIssuesHttp': { workflowServerAccess } }, env);
  const notifications = load('lib/notifications.ts', {
    './notificationClient': {}, './notificationEvents': { NOTIFICATION_SLUGS: {} }, './pocketbase': { default: {} },
  }, env);
  const routes = Object.fromEntries(kinds.map(kind => {
    const route = load('app/api/debug-' + kind + '/route.ts', {
      '@/lib/server/diagnosticRoute': shared, '@/lib/notifications': notifications,
    }, env);
    return [kind, kind === 'rules' ? route.GET : route.POST];
  }));
  function call(kind, token = 'allowed', data = {}, origin = 'http://localhost') {
    const headers = { origin, 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    return routes[kind](new Request('http://localhost/api/debug-' + kind, {
      headers, method: kind === 'rules' ? 'GET' : 'POST',
      body: kind === 'rules' ? undefined : JSON.stringify({ comandaId: order.id, operatorEmail: user.email, ...data }),
    }));
  }
  return { call, env, privileged: () => privileged };
}

test('all diagnostics check the session, exact role and origin before technical access', async () => {
  const { call, privileged } = fixture();
  for (const kind of kinds) {
    assert.equal((await call(kind, null)).status, 401);
    assert.equal((await call(kind, 'denied')).status, 403);
    assert.equal((await call(kind, 'allowed', {}, 'https://other.invalid')).status, 403);
  }
  assert.equal(privileged(), 0);
});

test('invalid input and retired notification flow do not reach PocketBase administration', async () => {
  const { call, privileged, env } = fixture();
  assert.equal((await call('planificare', 'allowed', { comandaId: null })).status, 400);
  assert.equal((await call('operator-link', 'allowed', { operatorEmail: 'missing' })).status, 400);
  env.NOTIFICATIONS_V2_ENABLED = 'true';
  assert.equal((await call('notification-flow')).status, 410);
  assert.equal(privileged(), 0);
});

test('diagnostics match full machine names, user accounts and both person tag formats', async () => {
  const { call } = fixture();
  const reports = {};
  for (const kind of kinds) {
    const response = await call(kind);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    reports[kind] = await response.json();
  }
  assert.equal(reports.rules.totalRules, 1);
  assert.deepEqual(reports.planificare.machineNames, ['Laser_Mare']);
  const machine = reports['operator-link'].machineTagsInfo[0];
  assert.equal(machine.operatorLinked, true);
  assert.deepEqual(machine.linkedOperatorIds, ['operator']);
  assert.ok(reports['operator-link'].tagsPersoaneInfo.every(t => t.operatorLinked));
  assert.deepEqual(reports['chat-recipients'].recipientIds, ['operator']);
  assert.equal(reports['notification-flow'].totalRecipients, 1);
});

test('unexpected errors do not return internal details', async () => {
  const { call } = fixture();
  const response = await call('planificare', 'allowed', { comandaId: 'other' });
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /stack|internal fixture details/);
});
