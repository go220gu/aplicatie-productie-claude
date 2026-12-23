import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import {spawn,spawnSync} from 'node:child_process';
import ts from 'typescript';
import PocketBase from 'pocketbase';
const root=path.resolve(import.meta.dirname,'../..');
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
function load(file,overrides={}){const testModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'frontend',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{module: testModule,exports:testModule.exports,window:{},URL,FormData,Date,console,require:name=>{if(name in overrides)return overrides[name];const filename=name.startsWith('@/')?name.slice(2):path.relative(path.join(root,'frontend'),path.resolve(path.dirname(path.join(root,'frontend',file)),name));return load(filename+'.ts',overrides);}});return testModule.exports;}
const delivery=load('lib/orderDelivery.ts');
test('delivered deadlines stop being late; partial delivery remains active; delivery-only tabs are detected',()=>{
  const past={status:'livrata',termen_limita:'2000-01-01'};assert(!delivery.orderDeadlineLate(past));assert(delivery.orderDeadlineLate({...past,status:'noua'}));assert(delivery.orderDeadlineLate({...past,status:'livrat_partial'}));
  assert(delivery.isDeliveredOnlyView({status_is:['livrata','livrat']}));assert(!delivery.isDeliveredOnlyView({status_is:[]}));assert(!delivery.isDeliveredOnlyView({status_is:['livrat','noua']}));
  assert.equal(delivery.deliveryTimestamp({status:'livrat'},'livrat'),null);assert.equal(delivery.deliveryTimestamp({status:'noua'},'livrat',[],new Date('2026-12-16T08:00:00Z')),'2026-12-16T08:00:00.000Z');
});
test('orders loader follows server page counts past 999 even when returned pages are smaller than requested',async()=>{
  const rows=Array.from({length:2207},(_,i)=>({id:String(i)})),calls=[];
  const {loadOrdersForList}=load('lib/ordersListLoading.ts');
  const client={collection:name=>{assert.equal(name,'comenzi');return {getList:async(page,perPage)=>{calls.push(page);assert.equal(perPage,500);return {items:rows.slice((page-1)*300,page*300),totalPages:Math.ceil(rows.length/300)};}};}};
  const result=await loadOrdersForList(client);assert.equal(result.length,2207);assert.equal(calls.length,8);
});
test('delivered deadlines are black and hidden columns can be selected individually or restored',()=>{
  const nodes=tree=>tree&&typeof tree==='object'?[tree,...[tree.props?.children].flat(Infinity).flatMap(nodes)]:[];
  const {default:Deadline}=load('components/OrderDeadline.tsx',{'react/jsx-runtime':jsx,'lucide-react':{}});
  const tree=Deadline({order:{id:'regular',status:'livrata',termen_limita:'2000-01-01'},statuses:[],t:key=>key});assert(nodes(tree).some(n=>n.props?.className?.includes('!text-black')));assert(!nodes(tree).some(n=>n.props?.className?.includes('text-red-600')));
  let hidden=['client','deadline'];const react={useRef:()=>({current:null}),useEffect:()=>{}};
  const {default:Menu}=load('components/OrderColumnsMenu.tsx',{react,'react/jsx-runtime':jsx,'lucide-react':{}}),menu=Menu({columns:[{id:'client',label:'Client'},{id:'deadline',label:'Deadline'}],hidden,onToggle:id=>hidden=hidden.filter(v=>v!==id),onRestore:()=>hidden=[]});
  const checkboxes=nodes(menu).filter(n=>n.type==='input');assert(checkboxes.every(n=>n.props.checked===false));checkboxes[0].props.onChange();assert.deepEqual(hidden,['deadline']);nodes(menu).find(n=>n.type==='button').props.onClick();assert.deepEqual(hidden,[]);
});
test('delivery dates are stamped with the status write, preserved on edits and restamped after reopening (isolated PB)',async()=>{
  const directory=path.join(root,'Test_Output',`order-delivery-${Date.now()}`);fs.mkdirSync(directory,{recursive:true});const binary=path.join(root,'Test_Output/pocketbase-0.40.6/pocketbase.exe'),args=['--dir',path.join(directory,'pb_data'),'--hooksDir',path.join(directory,'no_hooks')],email='delivery@example.invalid',password='Fixture-Only-Delivery-8273!';
  assert.equal(spawnSync(binary,['superuser','upsert',email,password,...args],{windowsHide:true}).status,0);const child=spawn(binary,['serve','--http=127.0.0.1:8273',...args],{windowsHide:true,stdio:'ignore'}),admin=new PocketBase('http://127.0.0.1:8273');admin.autoCancellation(false);
  try{
    for(let i=0;i<60;i++){try{await admin.health.check();break;}catch{await new Promise(r=>setTimeout(r,100));}}
    await admin.collection('_superusers').authWithPassword(email,password);
    await admin.collections.create({name:'workflow_statuses',type:'base',fields:[{name:'slug',type:'text'},{name:'nume',type:'text'}]});await admin.collection('workflow_statuses').create({slug:'livrat',nume:'Livrat'});
    let schema=await admin.collections.create({name:'comenzi',type:'base',fields:[{name:'status',type:'text'},{name:'titlu',type:'text'}]});const order=await admin.collection('comenzi').create({status:'noua'});
    load('lib/orderDeliveryTracking.ts').installOrderDeliveryTracking(admin);
    await assert.rejects(admin.collection('comenzi').update(order.id,{status:'livrat'}),error=>String(error.originalError?.message||error.message).includes('livrata_la'));assert.equal((await admin.collection('comenzi').getOne(order.id)).status,'noua');
    schema=await admin.collections.update(schema.id,{fields:[...schema.fields,{name:'livrata_la',type:'date'}]});
    const saved=await admin.collection('comenzi').update(order.id,{status:'livrat'});assert(saved.livrata_la);assert(Number.isFinite(Date.parse(saved.livrata_la)));
    const edited=await admin.collection('comenzi').update(order.id,{status:'livrat',titlu:'Edited later'});assert.equal(edited.livrata_la,saved.livrata_la);
    const legacy=await admin.collection('comenzi').create({status:'noua'});await admin.collection('comenzi').update(order.id,{status:'noua'});await new Promise(r=>setTimeout(r,10));const redelivered=await admin.collection('comenzi').update(order.id,{status:'livrat'});assert(Date.parse(redelivered.livrata_la)>Date.parse(saved.livrata_la));
    const partial=await admin.collection('comenzi').update(legacy.id,{status:'livrat_partial'});assert.equal(partial.livrata_la,'');
    const direct=await admin.collection('comenzi').create({status:'livrat'});assert(direct.livrata_la);
    await admin.collections.create({name:'calendar_entries',type:'base',fields:[
      {name:'comanda',type:'relation',collectionId:schema.id,maxSelect:1},
      {name:'done',type:'bool'},{name:'group_id',type:'text'},
    ]});
    const calendar=admin.collection('calendar_entries');
    const first=await calendar.create({comanda:direct.id});
    const second=await calendar.create({comanda:direct.id,group_id:'group'});
    const machine=await calendar.create({comanda:direct.id,group_id:'machine-task:1'});
    const unrelated=await calendar.create({comanda:legacy.id});
    const {syncCalendarChecks,calendarDeliveryRows}=load('lib/calendarDelivery.ts');
    for (const [status,done] of [['livrat',true],['in_productie',false]]) {
      await admin.collection('comenzi').update(direct.id,{status});
      await syncCalendarChecks(admin,direct.id,status,[]);
      const entries=await calendar.getFullList({expand:'comanda'});
      for (const id of [first.id,second.id]) {
        const row=entries.find(r=>r.id===id);
        assert.equal(row.done,done);
        assert.equal(calendarDeliveryRows([row],[])[0].orderInProduction,!done);
      }
      for (const id of [machine.id,unrelated.id]) assert.equal(entries.find(r=>r.id===id).done,false);
    }
    // Simulate an existing delivered record from before this feature, bypassing only the test hook.
    const raw=new PocketBase(admin.baseURL);raw.authStore.save(admin.authStore.token,admin.authStore.record);const historical=await raw.collection('comenzi').create({status:'livrat'});assert.equal((await admin.collection('comenzi').update(historical.id,{status:'livrat',titlu:'Old delivery'})).livrata_la,'');
  }finally{child.kill();}
});
