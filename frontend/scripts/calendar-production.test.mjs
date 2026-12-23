import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const testModule={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/calendarProduction.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module: testModule,exports:testModule.exports});
const {activeCalendarEntry,activeMachinePlan,terminalProductionOrder,calendarProductionStatus}=testModule.exports;
test('Active calendar excludes the waiting drawer, completed entries and invalid dates',()=>{
 assert(activeCalendarEntry({day:'2026-11-13',done:false}));assert(activeCalendarEntry({day:'2026-01-01'}),'Overdue unfinished work remains active');
 for(const entry of [{day:'0000-00-00'},{day:'2026-02-30'},{day:'2026-11-13',done:true},{day:''}])assert.equal(activeCalendarEntry(entry),false);
});
test('Only dated unfinished machine operations activate planning',()=>{
 assert(activeMachinePlan({CNC:{start:'2026-11-13',status:'paused'}}));
 assert(activeMachinePlan({CNC:{start:'2026-11-13T08:00:00.000Z',status:'idle'}}),'Stored timestamp plans match the date used by machine calendars');
 assert.equal(activeMachinePlan({CNC:{start:'2026-11-13',status:'finished'}}),false);
 assert.equal(activeMachinePlan({CNC:{progress:20,status:'running'}}),false);
 assert.equal(activeMachinePlan({metadata:{start:'invalid'}}),false);
 assert(terminalProductionOrder({status:'livrat'}));assert(terminalProductionOrder({status:'anulata'}));assert(!terminalProductionOrder({status:'in_lucru'}));
});
const signatures={files:'f',technical:'t',materials:'m'};
const valid=()=>Object.fromEntries(Object.entries(signatures).map(([section,signature])=>[section,{section,status:'confirmed',signature}]));
const input=()=>({orderId:'order',active:true,signatures,confirmations:{},pendingReceipts:0,revisions:[]});
test('Grey and green derive from all three current preparation confirmations',()=>{
 assert.equal(calendarProductionStatus(input()).state,'unreviewed');
 const value={...input(),confirmations:valid()};assert.equal(calendarProductionStatus(value).state,'confirmed');
 value.confirmations.materials.status='not_required';assert.equal(calendarProductionStatus(value).state,'confirmed');
 value.confirmations.technical.status='pending';assert.equal(calendarProductionStatus(value).state,'unreviewed');
});
test('Orange persists for outdated preparation, new unreviewed changes or pending recipients',()=>{
 const value={...input(),confirmations:valid()};value.confirmations.files.signature='old';
 let status=calendarProductionStatus(value);assert.equal(status.state,'attention');assert.deepEqual(Array.from(status.outdated),['files']);
 value.confirmations=valid();value.pendingReceipts=2;assert.equal(calendarProductionStatus(value).state,'attention');
 value.pendingReceipts=0;value.revisions=[{id:'event',at:'2026-11-13',sections:['files']}];assert.equal(calendarProductionStatus(value).state,'confirmed');
 value.confirmations.files.status='pending';status=calendarProductionStatus(value);assert.equal(status.state,'attention');assert.equal(status.latestRevisionId,'event');
});
