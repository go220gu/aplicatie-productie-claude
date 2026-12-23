import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file,imports={}) {
  const compiledModule={exports:{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:compiledModule,exports:compiledModule.exports,require:name=>{assert(name in imports,name);return imports[name];},crypto:globalThis.crypto,Date,Set,Error,console});
  return compiledModule.exports;
}
const plain=value=>JSON.parse(JSON.stringify(value));
const week=load('lib/calendarWeek.ts'),helpers=load('lib/machineCalendar.ts',{'@/lib/calendarWeek':week});
test('calendar rows retain linked orders and normalize empty notes and slots', () => {
  const order = { id: 'order', elemente_oferta: [{ denumire: 'Banner', cantitate: 3 }] };
  const [linked, note] = week.mapPbCalendarRows([
    { id: 'a', day: '2026-12-22', slot: '2', comanda: order.id, expand: { comanda: order }, pinned: true },
    { id: 'b', day: '2026-12-23', slot: null, comanda: null, text: 'Notă' },
  ]);
  assert.equal(linked.slot, 2);
  assert.equal(linked.expand.comanda, order);
  assert.equal(linked.pinned, true);
  assert.equal(linked.notes, '');
  assert.equal(note.slot, 0);
  assert.equal(note.comanda, undefined);
  assert.equal(note.text, 'Notă');
  assert.equal(note.done, false);
});
const standalone=load('lib/machineStandaloneTasks.ts',{'@/lib/machineCalendar':helpers});
const machine={id:'cnc',nume:'CNC'},actor={id:'planner',name:'Planner'};
const base={start:'2026-10-28T12:00:00.000Z',end:'2026-10-29T12:00:00.000Z',calendar_slot:2,day_order:{'2026-10-28':1},progress:35,status:'running',operator_details:'Keep details'};
function fixture(options={}) {
  const order={id:'order',ibee_id:'12345',client:'Client',titlu:'Lucrare',status:'in lucru',termen_limita:'2026-11-01',manual_path:'Z:/Cut',planificare_resurse:{CNC:structuredClone(base),CNC__second:{...base,progress:70},Laser:{status:'paused',progress:20}}};
  const record={id:'free',...standalone.standaloneTaskPayload({machineId:'cnc',title:'Free task',details:'Keep free details',serverPath:'Z:/Free',printServerPath:'P:/Free',start:'2026-10-28',end:'2026-10-29'})};
  const db={comenzi:new Map([['order',order]]),calendar_entries:new Map([['free',record]])},writes=[],alerts=[],history=[],comments=[];
  const pb={authStore:{record:actor},collection:name=>({
    getOne:async id=>{const value=db[name]?.get(id);if(!value)throw Error('Missing');return structuredClone(value);},
    update:async(id,patch)=>{if(options.failWrite)throw Error('Offline');writes.push({name,id,patch:structuredClone(patch)});Object.assign(db[name].get(id),structuredClone(patch));return structuredClone(db[name].get(id));},
    create:async data=>{if(name==='operator_completari'){if(options.failHistory)throw Error('History offline');history.push(structuredClone(data));}else if(name==='comentarii'){if(options.failComment)throw Error('Comment offline');comments.push(structuredClone(data));}else throw Error(name);return data;},
  })};
  const actions=load('lib/machineOperatorActions.ts',{'@/lib/pocketbase':{default:pb},'@/lib/calendarWeek':week,'@/lib/machineCalendar':helpers,'@/lib/machineStandaloneTasks':standalone,'@/lib/machineAlerts':{
    configuredOperatorAlertRecipients:async()=>['admin'],alertActorName:value=>value.name,deliverMachineAlert:async envelope=>{if(options.failAlert)throw Error('Delivery offline');alerts.push(plain(envelope));},
  }});
  const service=load('lib/calendarOperationActions.ts',{'@/lib/pocketbase':{default:pb},'@/lib/machineCalendar':helpers,'@/lib/machineStandaloneTasks':standalone,'@/lib/machineOperatorActions':actions});
  const task={order:structuredClone(order),machine,key:'CNC',plan:structuredClone(base)};
  const freeOrder=standalone.standaloneTasksAsOrders([record],[machine])[0],freeTask={order:freeOrder,machine,key:'CNC',plan:freeOrder.planificare_resurse.CNC};
  return {order,record,pb,db,writes,alerts,history,comments,task,freeTask,edit:(action,target=task,allowed=true,who=actor)=>service.editCalendarOperation(target,action,who,allowed)};
}
test('calendar Finish updates exactly one fresh operation and records operator completion',async()=>{
  const f=fixture();f.order.planificare_resurse.CNC.operator_details='Latest operator details';
  await f.edit({type:'finish'});
  const plan=f.order.planificare_resurse.CNC;
  assert.equal(plan.status,'finished');assert.equal(plan.progress,100);assert(plan.completed_at);assert.equal(plan.operator_details,'Latest operator details');
  assert.equal(f.order.planificare_resurse.CNC__second.progress,70);assert.equal(f.order.planificare_resurse.Laser.progress,20);assert.equal(f.order.status,'in lucru');assert.equal(f.order.termen_limita,'2026-11-01');assert.equal(plan.end,base.end);assert.deepEqual(plan.day_order,base.day_order);
  assert.equal(f.history.length,1);assert.equal(f.history[0].machine_key,'CNC');assert.equal(f.comments[0].user_id,'planner');
  await f.edit({type:'finish'});assert.equal(f.history.length,1,'A repeated finish does not duplicate completion history');
});
test('Reopen restores paused 90 percent, clears completion and preserves independent problem flags',async()=>{
  const f=fixture();Object.assign(f.order.planificare_resurse.CNC,{status:'finished',progress:100,completed_at:'2026-10-28T09:00:00Z',problem_active:true,problem_desc:'Files'});
  await f.edit({type:'reopen'});const plan=f.order.planificare_resurse.CNC;
  assert.equal(plan.status,'paused');assert.equal(plan.progress,90);assert(!('completed_at' in plan));assert.equal(plan.problem_active,true);assert.equal(plan.problem_desc,'Files');assert.equal(plan.end,base.end);
  await assert.rejects(f.edit({type:'reopen'}));
});
test('progress commits absolute values without starting work, finishing or clearing a problem',async()=>{
  const f=fixture();Object.assign(f.order.planificare_resurse.CNC,{status:'problem',problem_active:true,problem_desc:'Material missing'});
  await f.edit({type:'progress',value:68});assert.equal(f.order.planificare_resurse.CNC.progress,68);assert.equal(f.order.planificare_resurse.CNC.status,'problem');assert.equal(f.order.planificare_resurse.CNC.problem_active,true);
  await f.edit({type:'progress',value:100});assert.equal(f.order.planificare_resurse.CNC.status,'problem');assert.equal(f.history.length,0);
  f.order.planificare_resurse.CNC.status='finished';await assert.rejects(f.edit({type:'progress',value:40}),/Redeschide/);
});
test('standalone controls preserve both file paths, notes, dates and completion ranking',async()=>{
  const f=fixture();await f.edit({type:'finish'},f.freeTask);
  assert.equal(f.record.done,true);let meta=standalone.standaloneMetadata(f.record);const completed=meta.plan.completed_at;
  assert.equal(meta.details,'Keep free details');assert.equal(meta.serverPath,'Z:/Free');assert.equal(meta.printServerPath,'P:/Free');
  await f.edit({type:'problem',description:'Check print'},f.freeTask);assert(helpers.machineHasProblem(standalone.standaloneMetadata(f.record).plan));
  await f.edit({type:'resolveProblem'},f.freeTask);meta=standalone.standaloneMetadata(f.record);assert.equal(meta.plan.completed_at,completed);assert.equal(meta.plan.status,'finished');
  await f.edit({type:'reopen'},f.freeTask);meta=standalone.standaloneMetadata(f.record);assert.equal(f.record.done,false);assert.equal(meta.plan.progress,90);assert(!meta.plan.completed_at);assert.equal(f.history.length,0);assert(f.writes.every(write=>write.name==='calendar_entries'));
});
test('problem reporting uses the existing recipient outbox and resolving clears it',async()=>{
  const f=fixture();await f.edit({type:'problem',description:'  Nu am material  '});let plan=f.order.planificare_resurse.CNC;
  assert.equal(plan.status,'problem');assert.equal(plan.progress,35);assert.equal(plan.problem_desc,'Nu am material');assert.equal(f.alerts.length,1);assert(f.alerts[0].text.includes('Planner'));assert.equal(plan.pending_problem_alert,null);
  await f.edit({type:'resolveProblem'});plan=f.order.planificare_resurse.CNC;assert.equal(plan.status,'paused');assert(!helpers.machineHasProblem(plan));assert.equal(plan.progress,35);
});
test('failed notification delivery leaves a saved problem and retry sends no duplicate state write',async()=>{
  const options={failAlert:true},f=fixture(options);const result=await f.edit({type:'problem',description:'No files'});assert(result.warning?.startsWith('Problema a fost salvată'));assert(f.order.planificare_resurse.CNC.pending_problem_alert);const count=f.writes.length;
  options.failAlert=false;await f.edit({type:'retryProblem'});assert.equal(f.alerts.length,1);assert.equal(f.writes.length,count+1);assert.equal(f.order.planificare_resurse.CNC.pending_problem_alert,null);
});
test('failed writes preserve state and never claim a completion or send comments',async()=>{
  const f=fixture({failWrite:true});await assert.rejects(f.edit({type:'finish'}),/Offline/);assert.equal(f.order.planificare_resurse.CNC.status,'running');assert.equal(f.history.length,0);assert.equal(f.comments.length,0);
});
test('secondary history or audit failures are warnings after a successful state change',async()=>{
  const f=fixture({failHistory:true,failComment:true}),result=await f.edit({type:'finish'});assert(result.warning);assert.equal(f.order.planificare_resurse.CNC.status,'finished');assert.equal(result.changed,true);
});
test('read-only, expired sessions, missing operations and moved free tasks cannot write',async()=>{
  const f=fixture();await assert.rejects(f.edit({type:'finish'},f.task,false));await assert.rejects(f.edit({type:'finish'},f.task,true,{id:'other'}));
  delete f.order.planificare_resurse.CNC;await assert.rejects(f.edit({type:'finish'}));f.record.group_id='machine-task:laser';await assert.rejects(f.edit({type:'finish'},f.freeTask));assert.equal(f.writes.length,0);
});
test('invalid progress, delivered orders and empty problem descriptions are rejected',async()=>{
  const f=fixture();for(const value of [-1,101,NaN,Infinity])await assert.rejects(f.edit({type:'progress',value}));await assert.rejects(f.edit({type:'problem',description:' '}));f.order.status='livrat';await assert.rejects(f.edit({type:'finish'}));assert.equal(f.writes.length,0);
});
test('operator completed history excludes reopened live operations but retains removed work',()=>{
  const history=[{comanda_id:'order',machine_key:'CNC'},{comanda_id:'order',machine_key:'Laser'},{comanda_id:'removed',machine_key:'CNC'}];
  const orders=[{id:'order',planificare_resurse:{CNC:{status:'paused'},Laser:{status:'finished'}}}];
  assert.deepEqual(plain(helpers.operatorCompletionHistory(history,orders,new Set(['order:Laser']))),[{comanda_id:'removed',machine_key:'CNC'}]);
});
