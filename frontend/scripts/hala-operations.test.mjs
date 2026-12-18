import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import PocketBase from 'pocketbase';
// Isolated PB, fake accounts. No .env reads or hosted database requests.
const root = path.resolve(import.meta.dirname, '../..'), directory = path.join(root, 'Test_Output', `hala-operations-${Date.now()}`);
fs.mkdirSync(directory, { recursive: true });
const binary = path.join(root, 'Test_Output/pocketbase-0.40.6/pocketbase.exe');
const args = ['--dir', path.join(directory, 'pb_data'), '--hooksDir', path.join(directory, 'no_hooks')];
const email = 'fixture@example.invalid', password = 'Fixture-App-Features-8213!';
assert.equal(spawnSync(binary, ['superuser', 'upsert', email, password, ...args], { windowsHide: true }).status, 0);
const child = spawn(binary, ['serve', '--http=127.0.0.1:8213', ...args], { windowsHide: true, stdio: 'ignore' });
const admin = new PocketBase('http://127.0.0.1:8213'); admin.autoCancellation(false);
const cache = new Map();
function load(relative, overrides = {}, extra = {}) {
  const filename = path.join(root, 'frontend', relative);
  if (cache.has(filename) && !Object.keys(overrides).length) return cache.get(filename).exports;
  const compiled = { exports: {} }; cache.set(filename, compiled);
  const code = ts.transpileModule(typeof overrides.__source === 'string' ? overrides.__source : fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: compiled, exports: compiled.exports, require: key => {
    if (key in overrides) return overrides[key];
    if (key === 'node:crypto') return crypto;
    if (key === 'pocketbase') return PocketBase;
    const target = key.startsWith('@/') ? key.slice(2) : path.relative(path.join(root, 'frontend'), path.resolve(path.dirname(filename), key));
    return load(`${target}.ts`);
  }, process, console, Buffer, Request, Response, URL, URLSearchParams, AbortSignal, fetch, structuredClone, ...extra });
  return compiled.exports;
}
try {
  for (let i=0;i<60;i++){try{await admin.health.check();break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
  await admin.collection('_superusers').authWithPassword(email,password);
  await admin.settings.update({batch:{enabled:true,maxRequests:200,timeout:10,maxBodySize:8388608}});
  const users=await admin.collections.getOne('users');
  await admin.collections.update(users.id,{fields:[...users.fields,{name:'roluri',type:'json'},{name:'username',type:'text'},{name:'assigned_machines',type:'json'},{name:'nume_complet',type:'text'}]});
  const rule='@request.auth.id!=""',create=(name,fields,extra={})=>admin.collections.create({name,type:'base',listRule:rule,viewRule:rule,fields,...extra});
  await create('role_permissions',[{name:'role_id',type:'text'},{name:'role_name',type:'text'},{name:'permissions',type:'json'}]);
  await create('comenzi',[...['titlu','client','ibee_id','status','owner','descriere','manual_path','path_nas_print','data_start','termen_limita'].map(name=>({name,type:'text'})),...['planificare_resurse','tags_utilaje','tags_persoane'].map(name=>({name,type:'json'})),{name:'in_productie',type:'bool'}],{listRule:`${rule} && (owner="" || owner=@request.auth.id)`,viewRule:`${rule} && (owner="" || owner=@request.auth.id)`});
  await create('calendar_entries',[...['group_id','text','notes','day','created_by'].map(name=>({name,type:'text'})),{name:'slot',type:'number'},{name:'done',type:'bool'}]);
  const tags=await create('global_tags',[{name:'nume',type:'text'},{name:'tip',type:'text'},{name:'activ',type:'bool'},{name:'culoare',type:'text'},{name:'user_associated',type:'text'}]);
  await admin.collections.update(tags.id,{fields:[...tags.fields,{name:'linked_operators',type:'relation',collectionId:tags.id,maxSelect:10}]});
  const schemas=JSON.parse(fs.readFileSync(path.join(root,'pocketbase/workflow-issues/collection.json'),'utf8').replace(/^\uFEFF/,''));await admin.collections.create(schemas.find(item=>item.name==='workflow_issue_commits'));
  await create('app_settings',[{name:'comenzi_defaults',type:'json'}]);
  await create('notificari',[...['user_id','text','link'].map(name=>({name,type:'text'})),{name:'citit',type:'bool'}]);
  await create('comentarii',['comanda_id','user_id','text'].map(name=>({name,type:'text'})));
  await create('operator_completari',['utilaj','comanda_id','machine_key','data_finalizare','titlu','client','ibee_id'].map(name=>({name,type:'text'})));
  const person=async(label,roles=['hall'])=>admin.collection('users').create({email:label+'@example.invalid',password,passwordConfirm:password,roluri:roles,nume_complet:label});
  const denis=await person('denis'),dona=await person('dona'),outsider=await person('outsider'),viewer=await person('viewer',['reader']),manager=await person('manager',['admin']);
  await admin.collection('role_permissions').create({role_id:'hall',permissions:{mod_hala:'edit'}});
  await admin.collection('role_permissions').create({role_id:'reader',permissions:{mod_hala:'view'}});
  const actorFor=async user=>{const client=new PocketBase(admin.baseURL);client.autoCancellation(false);await client.collection('users').authWithPassword(user.email,password);return{id:user.id,client};};
  const da=await actorFor(denis),doa=await actorFor(dona),oa=await actorFor(outsider),va=await actorFor(viewer),ma=await actorFor(manager);
  const dt=await admin.collection('global_tags').create({nume:'Denis P.',tip:'persoana',user_associated:denis.id,activ:true});
  const ct=await admin.collection('global_tags').create({nume:'Dona C.',tip:'persoana',user_associated:dona.id,activ:true});
  const electrical=await admin.collection('global_tags').create({nume:'Electrica',tip:'utilaj',activ:true,linked_operators:[dt.id,ct.id],culoare:'#2563eb'});
  const branding=await admin.collection('global_tags').create({nume:'Branding',tip:'utilaj',activ:true,linked_operators:[dt.id],culoare:'#9333ea'});
  const helpers=load('lib/halaDepartments.ts'),Workflows=load('lib/server/workflowsService.ts').WorkflowsService,Service=load('lib/server/halaOperationsService.ts').HalaOperationsService;
  const tagsNow=await admin.collection('global_tags').getFullList({expand:'linked_operators'});
  const order=await admin.collection('comenzi').create({titlu:'Display electrificat',client:'Fixture',ibee_id:'19199',status:'noua',tags_utilaje:[electrical.nume,branding.nume],tags_persoane:[dt.nume,ct.nume],planificare_resurse:{}});
  assert.deepEqual(Array.from(helpers.halaOrderDepartments(order,helpers.halaUserMachines(tagsNow,denis.id,[]),tagsNow),m=>m.nume),['Electrica','Branding']);
  assert.deepEqual(Array.from(helpers.halaOrderDepartments(order,helpers.halaUserMachines(tagsNow,dona.id,[]),tagsNow),m=>m.nume),['Electrica']);
  assert.equal(helpers.halaOrderIncluded(order,tagsNow,outsider.id,[]),false);
  const now=new Date('2026-12-07T08:00:00Z'),service=new Service(admin,()=>now),wf=new Workflows(admin);
  const id=()=>crypto.randomUUID().replaceAll('-','').slice(0,15);
  const view=()=>wf.read(da,order.id),fresh=()=>admin.collection('comenzi').getOne(order.id);
  const input=(machine,action,status='idle',progress=0,extra={})=>({orderId:order.id,machineId:machine.id,action,expected:{status,progress},eventId:id(),...extra});
  await assert.rejects(service.change(doa,input(branding,'start')),e=>e.status===403);
  await assert.rejects(service.change(oa,input(electrical,'start')),e=>e.status===403);
  await admin.collection('users').update(viewer.id,{assigned_machines:[electrical.id]});
  await assert.rejects(service.change(va,input(electrical,'start')),e=>e.status===403);
  const initial=await view(),en=initial.nodes.find(n=>n.machineId===electrical.id),bn=initial.nodes.find(n=>n.machineId===branding.id);
  assert(en&&bn);assert.equal(initial.nodes.length,2);
  const first=input(electrical,'start','idle',0,{nodeId:en.id});
  const started=await service.change(da,first);assert.equal(started.autoScheduled,true);assert.equal(started.day,'2026-12-07');
  let saved=await fresh();assert.equal(saved.in_productie,true,'The machine calendar loader can see the newly scheduled order');assert.equal(saved.planificare_resurse.Electrica.start,'2026-12-07');assert.equal(saved.planificare_resurse.Electrica.end,'2026-12-07');assert.equal(saved.planificare_resurse.Electrica.status,'running');
  const bound=await view();assert.equal(bound.nodes.length,2,'Scheduling binds the existing node, without a duplicate');assert.equal(bound.nodes.find(n=>n.id===en.id).binding.key,'Electrica');
  assert.equal((await service.change(da,first)).replayed,true,'Retry after a lost response does not repeat the scheduling');
  await assert.rejects(service.change(da,{...first,action:'finish'}),e=>e.status===409);
  await assert.rejects(service.change(doa,input(electrical,'pause','idle',0,{nodeId:en.id})),e=>e.status===409);
  await service.change(doa,input(electrical,'pause','running',0,{nodeId:en.id}));assert.equal((await fresh()).planificare_resurse.Electrica.status,'paused');
  await service.change(da,input(branding,'start','idle',0,{nodeId:bn.id}));
  saved=await fresh();assert.equal(saved.planificare_resurse.Electrica.status,'paused');assert.equal(saved.planificare_resurse.Branding.status,'running','Starting one department never overwrites another');
  await service.change(doa,input(electrical,'finish','paused',0,{nodeId:en.id}));
  saved=await fresh();assert.equal(saved.planificare_resurse.Electrica.progress,100);assert(saved.planificare_resurse.Electrica.completed_at);
  assert.equal((await admin.collection('operator_completari').getFullList()).length,1);
  const donaRows=helpers.halaDepartmentRows(saved,helpers.halaUserMachines(tagsNow,dona.id,[]),tagsNow,await wf.read(doa,order.id));
  assert(donaRows.every(row=>row.status==='finished'),'Dona can finish her department while Denis still has Branding active');
  assert(helpers.halaDepartmentRows(saved,helpers.halaUserMachines(tagsNow,denis.id,[]),tagsNow,await view()).some(row=>row.status==='running'));
  await service.change(doa,input(electrical,'start','finished',100,{nodeId:en.id}));saved=await fresh();assert.equal(saved.planificare_resurse.Electrica.progress,0);assert(!saved.planificare_resurse.Electrica.completed_at);
  await admin.collection('app_settings').create({comenzi_defaults:{operator_alerts:{recipient_user_ids:[manager.id,manager.id]}}});
  await service.change(da,input(branding,'problem','running',0,{nodeId:bn.id,description:'Lipseste autocolantul'}));
  saved=await fresh();assert.equal(saved.planificare_resurse.Branding.problem_active,true);assert.equal(saved.planificare_resurse.Electrica.status,'running');
  assert.equal((await admin.collection('notificari').getFullList()).length,1,'Problem overlays keep the configured recipients, without duplicates');
  await service.change(da,input(branding,'resolve','problem',0,{nodeId:bn.id}));assert.equal((await fresh()).planificare_resurse.Branding.problem_active,false);
  // Two operators racing on the same operation never silently overwrite one another.
  const race=await Promise.allSettled([service.change(da,input(electrical,'pause','running',0,{nodeId:en.id})),service.change(doa,input(electrical,'finish','running',0,{nodeId:en.id}))]);
  assert.equal(race.filter(item=>item.status==='fulfilled').length,1);assert.equal(race.filter(item=>item.status==='rejected'&&item.reason.status===409).length,1);
  // Preserve explicit future scheduling. Only an unplanned operation is placed today.
  const planned=await fresh();planned.planificare_resurse.Branding={...planned.planificare_resurse.Branding,start:'2026-12-12',end:'2026-12-13',calendar_slot:8};await admin.collection('comenzi').update(order.id,{planificare_resurse:planned.planificare_resurse});
  assert.equal((await service.change(da,input(branding,'start','paused',0,{nodeId:bn.id}))).autoScheduled,false);assert.equal((await fresh()).planificare_resurse.Branding.start,'2026-12-12');
  // A workflow operation scheduled as a standalone task must be edited in place.
  const second=await admin.collection('comenzi').create({titlu:'Standalone workflow operation',status:'noua',tags_utilaje:[branding.nume],tags_persoane:[dt.nume],planificare_resurse:{}});
  let sv=await wf.read(ma,second.id);sv=await wf.save(ma,{target:second.id,revision:sv.revision,signature:sv.signature,nodes:sv.nodes,regions:[]});
  sv=await wf.plan(ma,{target:second.id,revision:sv.revision,nodeId:sv.nodes[0].id,start:'2026-12-07',end:'2026-12-08'});
  const sn=sv.nodes[0],taskCount=(await admin.collection('calendar_entries').getFullList()).length;
  await service.change(da,{...input(branding,'start'),orderId:second.id,nodeId:sn.id});
  assert.equal((await admin.collection('calendar_entries').getFullList()).length,taskCount);assert.equal(Object.keys((await admin.collection('comenzi').getOne(second.id)).planificare_resurse||{}).length,0);
  const task=await admin.collection('calendar_entries').getOne(sn.binding.taskId);assert.equal(JSON.parse(task.notes).plan.status,'running');
  // Repeated department nodes keep their exact graph identity and dependencies.
  const multiple=await admin.collection('comenzi').create({titlu:'Two branding operations',status:'noua',tags_utilaje:[branding.nume],tags_persoane:[dt.nume],planificare_resurse:{}});
  let mv=await wf.read(ma,multiple.id);const one=mv.nodes[0],two={...one,id:id(),label:'Second operation',incoming:[one.id],x:400};
  mv=await wf.save(ma,{target:multiple.id,revision:mv.revision,signature:mv.signature,nodes:[one,two],regions:[]});
  const blocked={...input(branding,'start'),orderId:multiple.id,nodeId:two.id};
  await assert.rejects(service.change(da,blocked),e=>e.status===409&&e.code==='DEPENDENCIES_PENDING');
  await service.change(da,{...blocked,confirmDependencies:true});
  await service.change(da,{...input(branding,'start'),orderId:multiple.id,nodeId:one.id});
  mv=await wf.read(da,multiple.id);assert.equal(mv.nodes.length,2);assert.equal(new Set(mv.nodes.map(n=>n.binding.key)).size,2,'Each operation retains its own plan key');
  assert.equal(mv.nodes.find(n=>n.id===two.id).incoming[0],one.id);
  // Append after existing standalone jobs and use the company date at midnight UTC.
  await admin.collection('calendar_entries').create({group_id:'machine-task:'+electrical.id,text:'Existing job',day:'2026-12-07',slot:9,notes:JSON.stringify({version:1,details:'',serverPath:'',printServerPath:'',plan:{start:'2026-12-07',end:'2026-12-07',calendar_slot:9,status:'idle'}})});
  const appended=await admin.collection('comenzi').create({titlu:'Append only',status:'noua',tags_utilaje:[electrical.nume],tags_persoane:[ct.nume],planificare_resurse:{}});
  await service.change(doa,{...input(electrical,'start'),orderId:appended.id});
  assert.equal((await admin.collection('comenzi').getOne(appended.id)).planificare_resurse.Electrica.calendar_slot,10);
  const midnight=await admin.collection('comenzi').create({titlu:'Company timezone',status:'noua',tags_utilaje:[electrical.nume],tags_persoane:[ct.nume],planificare_resurse:{}});
  const lateService=new Service(admin,()=>new Date('2026-12-07T23:30:00Z'));
  assert.equal((await lateService.change(doa,{...input(electrical,'start'),orderId:midnight.id})).day,'2026-12-08');
  assert.equal((await service.read(va,{orderIds:[order.id]})).length,1,'A view-only hall member can read departments but cannot change them');
  assert.equal((await service.read(oa,{orderIds:[order.id]})).length,0,'The hall read endpoint does not expose unrelated workflows');
  await assert.rejects(service.read(da,{orderIds:Array(51).fill(order.id)}),e=>e.status===400);
  // Hall operations remain available when the optional workflow editor is disabled.
  const flags=load('lib/appFeatures.ts').normalizeAppFeatures();flags.operationDependencies=false;
  const featureId=crypto.createHash('sha256').update('app-features:state').digest('hex').slice(0,15);
  await admin.collection('workflow_issue_commits').create({id:featureId,kind:'revision',fingerprint:'app-features:state',revision:1,cursor:{flags}});
  assert.equal((await service.read(da,{orderIds:[multiple.id]}))[0].nodes.length,2);
  await service.change(da,{...input(branding,'pause','running'),orderId:multiple.id,nodeId:two.id});
  await service.change(da,{...input(branding,'start','paused'),orderId:multiple.id,nodeId:two.id});
  // The actual HTTP wrapper enforces auth/origin and never exposes service credentials.
  const handlers=load('lib/server/halaOperationsHttp.ts').createHalaOperationsHandler({authenticate:async request=>{if(request.headers.get('authorization')!=='Bearer fixture')throw Object.assign(new (load('lib/server/workflowIssuesService.ts').WorkflowIssueError)('Unauthorized',401));return da;},administrator:async()=>admin,readBody:request=>request.json()});
  assert.equal((await handlers(new Request('https://fixture.invalid/api/hala-operations',{method:'POST',headers:{origin:'https://evil.invalid'}}))).status,403);
  assert.equal((await handlers(new Request('https://fixture.invalid/api/hala-operations',{method:'POST'}))).status,401);
  await admin.collection('comenzi').update(order.id,{status:'livrat'});await assert.rejects(service.change(da,input(branding,'pause','running',0,{nodeId:bn.id})),e=>e.status===409);
  const hidden=await admin.collection('comenzi').create({titlu:'Private order',owner:manager.id,status:'noua',tags_utilaje:[electrical.nume],tags_persoane:[dt.nume]});
  await assert.rejects(service.change(da,{...input(electrical,'start'),orderId:hidden.id}),e=>e.status===404);
  console.log('Hall department actions passed on isolated PocketBase: Denis/Dona membership, per-department status, auto-scheduling, workflow binding without clones, existing task bindings, optimistic conflicts, racing operators, replay safety, problem alerts, completion history, source ACLs and HTTP auth/origin. No company data accessed.');
} finally {child.kill();}
