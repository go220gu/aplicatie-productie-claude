import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {spawn,spawnSync} from 'node:child_process';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import PocketBase from 'pocketbase';
import webPush from 'web-push';
const root=path.resolve(import.meta.dirname,'../..'),directory=path.join(root,'Test_Output','notification-center-'+Date.now());fs.mkdirSync(directory,{recursive:true});
const binary=path.join(root,'Test_Output/pocketbase-0.40.6/pocketbase.exe'),email='fixture@example.invalid',password='Fixture-'+crypto.randomUUID(),args=['--dir',path.join(directory,'pb_data'),'--hooksDir',path.join(directory,'no_hooks')];
assert.equal(spawnSync(binary,['superuser','upsert',email,password,...args],{windowsHide:true,stdio:'ignore'}).status,0);
const child=spawn(binary,['serve','--http=127.0.0.1:8211',...args],{windowsHide:true,stdio:'ignore'}),admin=new PocketBase('http://127.0.0.1:8211');admin.autoCancellation(false);
class WorkflowIssueError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const errors={WorkflowIssueError};
function load(file,imports={},extra={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'frontend/lib',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{assert(name in imports,name);return imports[name]},crypto:crypto.webcrypto,console,Buffer,Response,Request,URL,Date,...extra});return exports;}
const inboxModel=load('notificationInbox.ts');
const events=load('notificationEvents.ts'),model=load('notificationCenter.ts',{'./notificationEvents':events}),defaults=load('notificationDefaults.ts',{'./notificationCenter':model}),access=load('server/quickProgressAccess.ts',{'node:crypto':crypto,'./workflowIssuesService':errors}),serviceModule=load('server/notificationCenterService.ts',{'../notificationEvents':events,'../notificationDefaults':defaults,'./listeZi':{listeZi:async()=>()=>[]},'../notificationInbox':inboxModel,'./traducere':{traducereFirma:async()=>x=>x},'node:crypto':crypto,'../notificationCenter':model,'./quickProgressAccess':access,'./workflowIssuesService':errors});
const id=()=>crypto.randomUUID().replace(/-/g,'').slice(0,15);
try{
 for(let n=0;n<60;n++){try{await admin.health.check();break;}catch{await new Promise(r=>setTimeout(r,100));}}
 await admin.collection('_superusers').authWithPassword(email,password);await admin.settings.update({batch:{enabled:true,maxRequests:200,timeout:5,maxBodySize:3e6}});
 const schema=JSON.parse(fs.readFileSync(path.join(root,'pocketbase/notification-center/collections.json'),'utf8'));assert(schema.length===3&&schema.every(c=>c.id&&c.name),'Admin import review requires collection IDs');for(const collection of schema){assert(collection.fields.every(f=>f.id&&f.name),'Admin import requires field IDs to preserve all fields');assert.equal(new Set(collection.fields.map(f=>f.id)).size,collection.fields.length,'Admin UI must not collapse fields sharing an ID');}await admin.collections.import(schema,false);for(const collection of schema){const imported=await admin.collections.getOne(collection.name);assert.equal(imported.fields.length,collection.fields.length,'All declared fields survive merge import');} assert((await admin.collections.getOne('users')).id,'Merging the new schema preserves existing collections');
 const users=await admin.collections.getOne('users');await admin.collections.update(users.id,{fields:[...users.fields,{name:'roluri',type:'json'},{name:'assigned_machines',type:'json'}]});
 const manager=await admin.collection('users').create({email:'manager@example.invalid',password,passwordConfirm:password,roluri:['sales','admin']}),operator=await admin.collection('users').create({name:'Alex Operator',email:'operator@example.invalid',password,passwordConfirm:password,roluri:['operator']}),viewer=await admin.collection('users').create({email:'viewer@example.invalid',password,passwordConfirm:password,roluri:['viewer']});
 for(const [name,fields]of Object.entries({role_permissions:[{name:'role_name',type:'text'},{name:'role_id',type:'text'},{name:'permissions',type:'json'}],workflow_issue_commits:[{name:'cursor',type:'json'},{name:'revision',type:'number'}],global_tags:[{name:'nume',type:'text'},{name:'linked_operators',type:'json'},{name:'user_associated',type:'text'}],agenti_vanzari:[{name:'user_account',type:'text'}],workflow_statuses:[{name:'slug',type:'text'},{name:'nume',type:'text'}]}))await admin.collections.create({name,type:'base',fields});
 await admin.collection('role_permissions').create({role_name:'operator',permissions:{mod_operator:'edit'}});
 const person=await admin.collection('global_tags').create({nume:'Operator CNC',user_associated:operator.id}),machine=await admin.collection('global_tags').create({nume:'CNC',linked_operators:[person.id]}),agent=await admin.collection('agenti_vanzari').create({user_account:manager.id});
 const rule="@request.auth.id != ''";await admin.collections.create({name:'comenzi',type:'base',listRule:rule,viewRule:rule,fields:[...['titlu','client','ibee_id','status','prioritate','agent_vanzari_ref'].map(name=>({name,type:'text'})),{name:'termen_limita',type:'date'},...['status_flux','tags_utilaje','tags_persoane','planificare_resurse'].map(name=>({name,type:'json'})),{name:'updated',type:'autodate',onCreate:true,onUpdate:true}]});
 await admin.collections.create({name:'notificari',type:'base',listRule:'user_id=@request.auth.id',viewRule:'user_id=@request.auth.id',fields:[{name:'user_id',type:'relation',collectionId:users.id,maxSelect:1},{name:'text',type:'text'},{name:'link',type:'text'},{name:'citit',type:'bool'},{name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}]});
 const client=new PocketBase(admin.baseURL);await client.collection('users').authWithPassword(manager.email,password);const actor={id:manager.id,client},recipientClient=new PocketBase(admin.baseURL);await recipientClient.collection('users').authWithPassword(operator.email,password);
 let now=new Date('2026-11-27T07:30:00Z'),fail=0;const pushes=[],transport=async(sub,payload)=>{if(fail){fail--;throw Object.assign(Error('Fake transient failure'),{statusCode:503});}pushes.push({sub,payload});};
 const service=new serviceModule.NotificationCenterService(admin,transport,'Fixture-secret-not-used-in-production',()=>now);
 const change={...model.newCenterRule(),enabled:true,recipients:['operators','admins'],includeActor:true},daily={...model.newCenterRule(),enabled:true,name:'Azi',event:'programat',conditions:[{field:'deadline_days',op:'eq',value:'0'}],recipients:['operators'],time:'08:00',weekdays:[5]},legacy={...model.newCenterRule(),enabled:true,event:'sistem_existent',title:'Alertă',text:'{mesaj}'};
 assert.equal(model.bucharestClock(new Date('2026-10-25T01:30:00Z')).time,'03:30');assert.equal(model.bucharestClock(new Date('2026-03-29T01:30:00Z')).time,'04:30');
 assert.equal(model.validPushEndpoint('https://127.0.0.1/private'),false);assert.equal(model.validPushEndpoint('https://fcm.googleapis.com.evil.test/send'),false);assert.equal(model.validPushEndpoint('https://web.push.apple.com/Q'),true);assert.equal(model.safeNotificationLink('//evil.test'),'/');
 const settings={enabled:true,activatedAt:'',known:defaults.setariImplicite().known,rules:[change,daily,legacy]};await service.save(actor,{revision:0,settings});await assert.rejects(service.save(actor,{revision:0,settings}),e=>e.status===409);await assert.rejects(service.save({id:viewer.id,client},{revision:1,settings}),e=>e.status===403);
 await admin.collections.create({name:'notification_rules',type:'base',fields:[...['slug','label','template','recipients'].map(name=>({name,type:'text'})),{name:'recipients_config',type:'json'}]});
 await admin.collection('notification_rules').create({slug:'comanda_status',label:'Legacy status',template:'{client}: {status}',recipients_config:{admins:true}});
 const imported=await service.importLegacy(actor);assert.equal(imported.rules.length,1);assert.equal(imported.rules[0].enabled,false,'Legacy imports require explicit activation');assert(imported.rules[0].recipients.includes('admins'));assert.equal(imported.warnings.length,0);
 const order=await admin.collection('comenzi').create({titlu:'Display',client:'Client',ibee_id:'19124',status:'in_productie',agent_vanzari_ref:agent.id,tags_utilaje:[machine.id],tags_persoane:[person.id],termen_limita:'2026-11-26T22:00:00Z',planificare_resurse:{CNC:{progress:50}}});
 const legacyRecipients=load('notifications.ts',{'./pocketbase':{default:admin},'./notificationClient':{},'./notificationEvents':{NOTIFICATION_SLUGS:{}}});
 assert.deepEqual([...await legacyRecipients.getRecipientIdsForOrder(order.id,'admins')],[manager.id]);
 assert.deepEqual([...await legacyRecipients.getLinkedUserIdsForTags(['CNC'])],[operator.id]);
 assert.deepEqual([...await legacyRecipients.getRecipientIdsForOrder(order.id,'operators')],[operator.id]);
 const context=await service.context(order);assert.equal(context.deadline_days,0,'Deadline is interpreted in Bucharest, not UTC day');assert.equal(context.progres,50);
 assert.deepEqual(Array.from(await service.recipients(change,order,manager.id)).sort(),[manager.id,operator.id].sort(),'Machine operators resolve through personnel tags; multi-role admins are retained');
 const selfOnly={...change,recipients:['self'],users:[],includeActor:false};assert.deepEqual(Array.from(await service.recipients(selfOnly,order,manager.id)),[manager.id],'Explicit self recipient overrides exclusion from other groups');assert(!(await service.recipients({...change,includeActor:false},order,manager.id)).includes(manager.id),'Author excluded from other groups unless opted in');
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/fixture-only',keys:{p256dh:crypto.randomBytes(65).toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}};await service.register({id:operator.id,client:recipientClient},{subscription,label:'Android fixture'});await service.register({id:operator.id,client:recipientClient},{subscription,label:'Android fixture'});assert.equal((await admin.collection('notification_devices').getFullList()).length,1,'Registration is idempotent');
 const event={event:'comanda_status',orderId:order.id,eventId:id(),payload:{status:'FAKE',titlu:'FAKE'}};await service.event(actor,event);await service.event(actor,event);assert.equal((await admin.collection('notification_outbox').getFullList({filter:'kind="job"'})).length,3,'Retries do not duplicate inbox or push jobs');
 fail=1;await Promise.all([service.drain(),service.drain()]);assert.equal((await admin.collection('notificari').getFullList()).length,2,'Concurrent workers create one inbox message per recipient');let pending=await admin.collection('notification_outbox').getFullList({filter:'kind="job" && state="pending"'});if(pending.length!==1)console.log('Fixture queue states', (await admin.collection('notification_outbox').getFullList({filter:'kind="job"'})).map(j=>({state:j.state,data:j.data,attempts:j.attempts})),pushes.length);assert.equal(pending.length,1,'A transient push failure remains durable for retry');
 now=new Date(now.getTime()+61000);await service.drain();assert.equal(pushes.length,1);assert(pushes[0].payload.body.includes('in_productie'));assert(!pushes[0].payload.body.includes('FAKE'),'Order state comes from the source record');
 const payload = pushes[0].payload;
 await assert.rejects(service.receipt({...payload,action:'opened',token:'bad'}), e => e.status === 403);
 for (let attempt = 0; attempt < 8; attempt++) {
   if (attempt) await admin.collection('notification_outbox').update(payload.id, { displayed_at: '', opened_at: '' });
   const actions = attempt % 2 ? ['opened', 'displayed'] : ['displayed', 'opened'];
   await Promise.all(actions.map(action => service.receipt({ ...payload, action })));
   const received = await admin.collection('notification_outbox').getOne(payload.id);
   assert(received.displayed_at && received.opened_at, 'Concurrent device confirmations do not overwrite each other');
 }
 assert((await admin.collection('notificari').getOne(payload.messageId)).citit);
 await assert.rejects(service.markRead({id:viewer.id,client},{id:payload.messageId}),e=>e.status===403);
 const notesBefore=(await admin.collection('notificari').getFullList()).length;await service.scheduled();await service.scheduled();await service.drain();assert.equal((await admin.collection('notificari').getFullList()).length,notesBefore+1,'Scheduled alert is once per local day/order/rule');
 assert((await service.inbox({id:operator.id,client:recipientClient})).every(n=>n.user_id===operator.id));
 // No raw device subscriptions are returned by the administration panel.
 const panel=await service.panel(actor);assert(!JSON.stringify(panel.devices).includes('fixture-only'));
 const savedConfig=await admin.collection('notification_center_config').getOne(serviceModule.centerId('notification-center-config'));await admin.collection('notification_center_config').update(savedConfig.id,{data:{...savedConfig.data,activatedAt:'2000-01-01T00:00:00Z'}});
 const critical=await admin.collection('notificari').create({user_id:operator.id,text:'Program schimbat',link:'/operator?machine_alert=schedule&alert_group=test&machine_sender=test&machine_id=test',citit:false});await service.scanLegacy();await service.drain();const criticalPush=pushes.find(p=>p.payload.messageId===critical.id)?.payload;assert(criticalPush,'Existing subsystem alerts enter native push delivery');await service.receipt({...criticalPush,action:'opened'});assert.equal((await admin.collection('notificari').getOne(critical.id)).citit,false,'Opening a push never confirms a mandatory machine overlay');await service.markRead({id:operator.id,client:recipientClient},{id:critical.id});assert.equal((await admin.collection('notificari').getOne(critical.id)).citit,false);
 const sync=load('notificationSync.ts',{'./refreshWork':load('refreshWork.ts')});
 const http=load('server/notificationCenterHttp.ts',{'../notificationSync':sync,'web-push':{default:{sendNotification:async()=>{}}},'node:crypto':crypto,'./workflowIssuesHttp':{workflowServerAccess:{}},'./notificationCenterService':serviceModule,'./workflowIssuesService':errors},{process:{env:{NOTIFICATIONS_V2_ENABLED:'true',CRON_SECRET:'x'.repeat(40),VAPID_PRIVATE_KEY:'fixture'}}});
 const handlers=http.notificationCenterHandlers({authenticate:async request=>{if(request.headers.get('authorization')!=='Bearer fixture')throw new WorkflowIssueError('Authentication required',401);return actor;},administrator:async()=>admin,readBody:async request=>request.json()},transport);
 assert.equal((await handlers.GET(new Request('http://local.test/api/notification-center'))).status,401);assert.equal((await handlers.GET(new Request('http://local.test/api/notification-center/cron'))).status,401);assert.equal((await handlers.POST(new Request('http://local.test/api/notification-center/config',{method:'POST',headers:{authorization:'Bearer fixture',origin:'https://evil.test'}}))).status,403);
 await service.event(actor,{...event,eventId:id()});const unsentBefore=(await admin.collection('notification_outbox').getFullList({filter:'kind="job" && state="pending"'})).length;assert(unsentBefore>0);
 await service.save(actor,{revision:1,settings:{...settings,enabled:false}});
 const pausedResponse=await handlers.GET(new Request('http://local.test/api/notification-center',{headers:{authorization:'Bearer fixture'}}));const paused=await pausedResponse.json();assert.equal(paused.enabled,true);assert.equal(paused.paused,true,'Pausing delivery keeps V2 active rather than reviving retired senders');
 const testResponse=await handlers.POST(new Request('http://local.test/api/notification-center/test',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify({ruleId:change.id,testId:id()})}));assert.equal(testResponse.status,200);assert.equal((await admin.collection('notification_outbox').getFullList({filter:'kind="job" && state="pending"'})).length,unsentBefore,'Self-test during pause does not drain other queued recipients');
 const procurement={...model.newCenterRule(),enabled:true,event:'aprovizionare_modificata',recipients:['supplies','admins','self'],includeActor:false,name:'Procurement actual save',text:'{client}: {nume_utilizator}'};await service.save(actor,{revision:2,settings:{...settings,rules:[...settings.rules,procurement]}});
 const source=load('aprovizionareChanges.ts',{'@/lib/pocketbase':{default:{authStore:{token:'fixture-token',model:manager}}},'@/lib/notifications':{sendFromRule:async(slug,payload,context)=>{await service.event(actor,{event:slug,payload,orderId:context.comandaId,eventId:id()});}},'@/app/comenzi/[id]/estimari/TabAprovizionare':{normalizeNecesarAprovizionare:value=>value}},{structuredClone,AbortSignal,fetch:async(url)=>{assert.equal(url,'/api/aprovizionare/save');return{ok:true,status:200,json:async()=>({meta:null})};}});
 const rows=[{id:'one',nume:'Forex',format:'buc',cantitate:2,status:'comandat'}];await source.persistNecesarAprovizionare({comandaId:order.id,payload:rows,baseRows:[],previousFingerprint:source.fingerprintNecesar(rows),notify:true});await service.drain();const procurementJobs=await admin.collection('notification_outbox').getFullList({filter:'kind="job"'});assert(procurementJobs.some(j=>j.user_id===manager.id&&j.data?.ruleId===procurement.id&&j.state==='sent'),'Real procurement save reaches the configured rule and persists author inbox even after autosave');
 const allNotes=await service.inbox(actor,1,true);assert(allNotes.some(n=>n.orderLabel.includes('Display')),'Inbox groups carry a readable order label');
 const myNote=allNotes.find(n=>n.link.startsWith('/comenzi/'));assert(myNote);const foreign=await admin.collection('notificari').create({user_id:operator.id,text:'Private',link:'/calendar',citit:false});const mandatory=await admin.collection('notificari').create({user_id:manager.id,text:'Mandatory',link:'/probleme?workflow_alert=critical',citit:false});
 const selective=await service.clearInbox(actor,{ids:[myNote.id,foreign.id,mandatory.id]});assert(selective.ids.includes(myNote.id));assert.equal(selective.skipped,1);assert.equal((await admin.collection('notificari').getOne(foreign.id)).citit,false,'Clear cannot mutate another user inbox');assert.equal((await admin.collection('notificari').getOne(mandatory.id)).citit,false,'Clear cannot acknowledge critical overlays');assert(!(await service.inbox(actor)).some(n=>n.id===myNote.id));assert((await service.inbox(actor,1,true)).some(n=>n.id===myNote.id),'Cleared notifications remain in history');
 const batch=admin.createBatch();for(let index=0;index<105;index++)batch.collection('notificari').create({user_id:manager.id,text:'Bulk '+index,link:index<102?'/comenzi/'+order.id:'/calendar',citit:false});await batch.send();await admin.settings.update({batch:{enabled:true,maxRequests:10,timeout:5,maxBodySize:3e6}});let groupCursor='',groupCutoff=new Date(Date.now()+1000).toISOString(),groupCount=0;do{const result=await service.clearInbox(actor,{orderId:order.id,cursor:groupCursor,cutoff:groupCutoff});groupCursor=result.nextCursor;groupCutoff=result.cutoff;groupCount+=result.ids.length;}while(groupCursor);assert(groupCount>=102,'Clearing an order covers older pages in the group');const unrelated=await admin.collection('notificari').getFullList({filter:`user_id="${manager.id}" && citit=false && link="/calendar"`});assert.equal(unrelated.length,3,'Other orders and sections remain untouched');let cursor='',cutoff=new Date(Date.now()+1000).toISOString(),clearedCount=0;do{const result=await service.clearInbox(actor,{all:true,cursor,cutoff});cursor=result.nextCursor;cutoff=result.cutoff;clearedCount+=result.ids.length;}while(cursor);assert(clearedCount>=3,'Clear all includes the remaining notifications');assert.equal((await admin.collection('notificari').getOne(mandatory.id)).citit,false);assert((await service.inbox(actor,2,true)).length>0,'History pages reach older notifications');
 // Clearing does not depend on Batch API availability and isolates legacy validation failures.
 const directNote=await admin.collection('notificari').create({user_id:manager.id,text:'Direct clear fixture',link:'/calendar'});
 await admin.settings.update({batch:{enabled:false,maxRequests:10,timeout:5,maxBodySize:3e6}});
 await admin.collection('notification_outbox').update(payload.id, { displayed_at: '' });
 await service.receipt({ ...payload, action: 'displayed' });
 const fallbackReceipt = await admin.collection('notification_outbox').getOne(payload.id);
 assert(fallbackReceipt.displayed_at && fallbackReceipt.opened_at, 'A receipt still works with Batch API disabled');
 assert((await service.clearInbox(actor,{ids:[directNote.id]})).ids.includes(directNote.id),'Clear still works when Batch API is disabled');
 await admin.settings.update({batch:{enabled:true,maxRequests:10,timeout:5,maxBodySize:3e6}});
 const fallbackNote=await admin.collection('notificari').create({user_id:manager.id,text:'Rejected batch fixture',link:'/calendar'});
 const originalBatch=admin.createBatch.bind(admin);
 admin.createBatch=()=>({collection:()=>({update:()=>{}}),send:async()=>{throw Object.assign(Error('Rejected batch'),{status:400});}});
 try{assert((await service.clearInbox(actor,{ids:[fallbackNote.id]})).ids.includes(fallbackNote.id),'Rejected Batch request falls back to actor-scoped individual writes');}finally{admin.createBatch=originalBatch;}
 const legacyNote=await admin.collection('notificari').create({user_id:manager.id,text:'',link:'/calendar'}),notificationSchema=await admin.collections.getOne('notificari');
 await admin.collections.update(notificationSchema.id,{fields:notificationSchema.fields.map(field=>field.name==='text'?{...field,required:true}:field)});
 try{await assert.rejects(service.clearInbox(actor,{ids:[legacyNote.id]}),error=>error.status===503&&error.message.includes('text')&&error.message.includes('400'),'Legacy validation errors identify the field instead of a generic schema message');}finally{await admin.collections.update(notificationSchema.id,{fields:notificationSchema.fields});}
 assert((await service.clearInbox(actor,{ids:[legacyNote.id]})).ids.includes(legacyNote.id));
 const grouped=inboxModel.groupInbox([{...myNote,link:'/comenzi/'+order.id},{...myNote,id:id(),link:'/comenzi/'+order.id+'/estimari?tab=aprovizionare'}]);assert.equal(grouped.length,1);assert.equal(grouped[0].notes.length,2,'Order links from different sections group together');
 for(const anchor of [{left:0,right:40,top:790,bottom:830},{left:350,right:390,top:10,bottom:50}]){const pos=inboxModel.notificationPopoverPosition(anchor,390,844);assert(pos.left>=8&&pos.left+pos.width<=382&&pos.top>=8&&pos.top+pos.height<=836,'Popover fits beside either bell on mobile');}
 const handlersSW={},shown=[],receipts=[],navigation=[];
 const worker={location:{origin:'https://fixture.example.invalid'},addEventListener:(type,callback)=>handlersSW[type]=callback,registration:{showNotification:async(title,options)=>shown.push({title,options})},clients:{claim:async()=>{},matchAll:async()=>[{url:'https://fixture.example.invalid/calendar',focus:async()=>navigation.push('focus'),navigate:async url=>navigation.push(url),postMessage:message=>navigation.push(message.type)}],openWindow:async url=>navigation.push(url)},skipWaiting:async()=>{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'frontend/public/notifications-sw.js'),'utf8'),{self:worker,URL,fetch:async(url,options)=>{receipts.push({url,body:JSON.parse(options.body)});return{ok:true};}});
 let task;handlersSW.push({data:{json:()=>({...payload,url:'https://evil.test',silent:true})},waitUntil:promise=>task=promise});await task;assert.equal(shown[0].options.tag,payload.messageId);assert.equal(shown[0].options.silent,true);assert.equal(shown[0].options.data.url,'https://fixture.example.invalid/');assert.equal(receipts[0].body.action,'displayed');
 handlersSW.notificationclick({notification:{data:shown[0].options.data,close:()=>{}},waitUntil:promise=>task=promise});await task;assert(navigation.includes('https://fixture.example.invalid/'));assert(receipts.some(r=>r.body.action==='opened'));
 const vapid=crypto.createECDH('prime256v1');vapid.generateKeys();const browserKey=crypto.createECDH('prime256v1');browserKey.generateKeys();const details=webPush.generateRequestDetails({...subscription,keys:{p256dh:browserKey.getPublicKey().toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}},JSON.stringify(payload),{vapidDetails:{subject:'https://fixture.example.invalid',publicKey:vapid.getPublicKey().toString('base64url'),privateKey:vapid.getPrivateKey().toString('base64url')},TTL:86400});assert(details.body.length>0);assert(!details.body.includes(Buffer.from(payload.body)),'Web Push encrypts content; generating a request does not send it');
 // Overlapping roles/explicit groups form a union, never one notification per role.
 await admin.collection('users').update(manager.id,{roluri:['sales','admin','aprovizionare']});
 const fresh=()=>new serviceModule.NotificationCenterService(admin,transport,'Fixture-secret-not-used-in-production',()=>now);
 const overlap={...procurement,recipients:['admins','supplies','agent','self'],users:[manager.id],includeActor:true};
 assert.deepEqual(Array.from(await fresh().recipients(overlap,order,manager.id)),[manager.id],'Administrator + supplies + explicit user + author + agent is one recipient');
 const sameSave=id(),sameFrame=serviceModule.centerId('event',actor.id,sameSave),sameMessage=serviceModule.centerId('message',sameFrame,procurement.id,manager.id);
 const countBeforeOverlap=(await admin.collection('notificari').getList(1,1,{filter:`user_id="${manager.id}"`})).totalItems;
 await Promise.all([fresh().event(actor,{event:'aprovizionare_modificata',orderId:order.id,eventId:sameSave}),fresh().event(actor,{event:'aprovizionare_modificata',orderId:order.id,eventId:sameSave})]);await fresh().drain(sameMessage);
 assert.equal((await admin.collection('notificari').getList(1,1,{filter:`user_id="${manager.id}"`})).totalItems,countBeforeOverlap+1,'Actual immediate delivery stays unique across overlapping roles and concurrent retries');
 const quietRule={...overlap,id:id(),name:'Quiet procurement',title:'Quiet fixture {numar}',text:'{titlu} · {nume_utilizator}',delayMinutes:3,push:true};
 const quietSettings={enabled:true,activatedAt:'',known:defaults.setariImplicite().known,rules:[quietRule]};
 await fresh().save(actor,{revision:(await fresh().settings()).revision,settings:quietSettings});
 assert.throws(()=>model.validateCenterSettings({...quietSettings,rules:[{...quietRule,delayMinutes:-1}]}));
 assert.throws(()=>model.validateCenterSettings({...quietSettings,rules:[{...quietRule,delayMinutes:1.5}]}));
 const oldRule={...quietRule};
 delete oldRule.delayMinutes;
 assert.equal(model.validateCenterSettings({...quietSettings,rules:[oldRule]}).rules[0].delayMinutes,0,'Old saved rules retain immediate behavior');
 const quietOrder=await admin.collection('comenzi').create({titlu:'First draft',client:'Quiet client',ibee_id:'QUIET',agent_vanzari_ref:agent.id});
 const otherOrder=await admin.collection('comenzi').create({titlu:'Independent order',client:'Quiet client',ibee_id:'OTHER',agent_vanzari_ref:agent.id});
 const emit=(target=quietOrder.id,as=actor,eventId=id())=>fresh().event(as,{event:'aprovizionare_modificata',orderId:target,eventId});
 const notes=()=>admin.collection('notificari').getFullList({filter:`text~"Quiet fixture" && user_id="${manager.id}"`});
 const start=now.getTime(),firstEvent=id(),pushesBeforeDelay=pushes.length;await emit(quietOrder.id,actor,firstEvent);
 const firstQuiet=(await admin.collection('notification_outbox').getFullList({filter:'kind="cursor" && data.quiet=true'}))[0],due=firstQuiet.due;
 now=new Date(start+30000);await emit(quietOrder.id,actor,firstEvent);assert.equal((await admin.collection('notification_outbox').getOne(firstQuiet.id)).due,due,'Retrying the same event never restarts its timer');
 assert((await fresh().panel(actor)).log.some(row=>row.channel==='delay'),'Durable waiting windows are visible in administration');
 now=new Date(start+60000);await admin.collection('comenzi').update(quietOrder.id,{titlu:'Final version from colleague'});await emit(quietOrder.id,{id:operator.id,client:recipientClient});
 await emit(quietOrder.id,actor,firstEvent); // An old browser retry must not replace the newer colleague's event.
 now=new Date(start+90000);await emit(otherOrder.id);
 now=new Date(start+180000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,0,'An expired older timer is suppressed by the later save');
 now=new Date(start+239000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,0,'No message before three minutes after the latest save');
 now=new Date(start+240000);await Promise.all([fresh().delayed(),fresh().delayed()]);await Promise.all([fresh().drain(),fresh().drain()]);
 assert.equal((await notes()).length,1,'Concurrent workers deliver one inbox message to a multi-role user');assert((await notes())[0].text.includes('Final version from colleague'));assert((await notes())[0].text.includes('Alex Operator'),'The last author is retained across colleagues');assert(!(await notes())[0].text.includes(operator.email),'Email stays private');
 assert.equal(pushes.slice(pushesBeforeDelay).filter(push=>push.payload.body.includes('Final version from colleague')).length,1,'The delayed window also creates exactly one native push per active device');
 now=new Date(start+270000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,2,'Another order keeps its own independent window');
 // Even prepared but undelivered jobs are gated against a more recent save.
 now=new Date(start+300000);await emit();now=new Date(start+480000);await fresh().delayed();
 now=new Date(start+481000);await emit();await fresh().drain();assert.equal((await notes()).length,2,'A new save suppresses an older message already prepared for delivery');
 now=new Date(start+661000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,3,'Only the replacement window is eventually delivered');
 await emit();await fresh().save(actor,{revision:(await fresh().settings()).revision,settings:{...quietSettings,rules:[{...quietRule,enabled:false}]}});
 now=new Date(start+900000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,3,'Disabling a rule cancels its pending windows');
 await fresh().save(actor,{revision:(await fresh().settings()).revision,settings:quietSettings});
 await emit();now=new Date(now.getTime()+180000);
 const brokenPreparation=fresh();brokenPreparation.context=async()=>{throw Error('Temporary source read failure');};await brokenPreparation.delayed();
 assert.equal((await notes()).length,3,'A failed preparation does not create an incomplete inbox message');
 const retryWindow=(await admin.collection('notification_outbox').getFullList({filter:'kind="cursor" && data.quiet=true && state="pending"'}))[0];assert(retryWindow&&retryWindow.attempts===1,'Temporary preparation failures remain durable');
 now=new Date(now.getTime()+31000);await fresh().delayed();await fresh().drain();assert.equal((await notes()).length,4,'Another worker recovers the failed preparation');
 const immediateTest=await fresh().test(actor,{ruleId:quietRule.id,testId:id()});await fresh().drain(immediateTest.messageId);
 assert((await admin.collection('notificari').getOne(immediateTest.messageId)).text.startsWith('Probă · '),'The admin self-test bypasses the configured delay');

 // Measure actual HTTP requests against the isolated PocketBase instance.
 const previousHook=admin.beforeSend, measured=[];
 admin.beforeSend=async(url,options)=>{measured.push({url,method:options.method});return previousHook?await previousHook(url,options):{url,options};};
 try {
   const ignored=await handlers.POST(new Request('http://local.test/api/notification-center/events',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify({event:'comanda_prioritate',orderId:id(),eventId:id()})}));
   assert.equal(ignored.status,200);assert.equal((await ignored.json()).ignored,true);
   assert.equal(measured.length,1,'A disabled event reads only its current configuration: no order, rights lookup, empty frame or queue drain');
   assert(measured[0].url.includes('/notification_center_config/'));
   measured.length=0;
   const cronResponse=await handlers.GET(new Request('http://local.test/api/notification-center/cron',{headers:{authorization:'Bearer '+'x'.repeat(40)}}));
   assert.equal(cronResponse.status,200);
   assert.equal(measured.filter(request=>request.url.includes('/notification_center_config/')).length,1,'All worker phases share one request-scoped configuration, not five reads');
   assert(!measured.some(request=>request.url.includes('/collections/comenzi/records')),'With only procurement enabled, cron does not scan orders for inactive scheduled/legacy rules');
 } finally {admin.beforeSend=previousHook;}
 console.log('Notification center passed on isolated PocketBase 0.40.6, including multi-role recipient union, durable resettable delays, cross-author and per-order scopes, replay safety, concurrent workers, queued-job supersession and disabled rules. No real push or company data accessed.');
}finally{child.kill();}
