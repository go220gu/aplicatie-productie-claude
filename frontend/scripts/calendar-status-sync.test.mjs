import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file, imports = {}, globals = {}) { const compiled = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:compiled,exports:compiled.exports,require:name=>{assert(name in imports,name);return imports[name];},...globals});return compiled.exports; }
function fixture(status, accepted = true) {
  const row={id:'order',ibee_id:'19001',titlu:'Display',status,planificare_resurse:{CNC:{progress:73}}},writes=[],prompts=[],alerts=[];
  const pb={collection:name=>({getFullList:async()=>[{slug:'noua',nume:'Nouă'},{slug:'prod',nume:'În producție'},{slug:'livrat',nume:'Livrată'},{slug:'hold',nume:'On hold'}],getOne:async()=>({...row}),update:async(id,data)=>{assert.equal(name,'comenzi');writes.push(data);Object.assign(row,data);}})};
  const api=load('lib/calendarOrderStatus.ts',{'@/lib/pocketbase':{default:pb}},{window:{confirm:message=>{prompts.push(message);return accepted;},alert:message=>alerts.push(message)}});return {row,writes,prompts,alerts,api};
}
test('calendar placement resolves the configured production slug and changes only the status', async()=>{const f=fixture('noua');await f.api.calendarOrderInProduction('order');assert.equal(f.row.status,'prod');assert.equal(f.row.planificare_resurse.CNC.progress,73);assert.equal(f.prompts.length,0);assert.deepEqual(Object.keys(f.writes[0]),['status']);});
test('declining delivered/hold confirmation preserves status without rejecting placement',async()=>{for(const state of ['livrat','hold']){const f=fixture(state,false);await f.api.calendarOrderInProduction('order');assert.equal(f.row.status,state);assert.equal(f.writes.length,0);assert.equal(f.prompts.length,1);assert(f.prompts[0].includes('19001'));}});
test('accepting protected status changes it and already-production orders are not rewritten',async()=>{const f=fixture('livrat',true);await f.api.calendarOrderInProduction('order');assert.equal(f.row.status,'prod');await f.api.calendarOrderInProduction('order');assert.equal(f.writes.length,1);});
const sync=load('lib/workflowMachineSync.ts');
const machines=[{id:'cnc',name:'CNC',color:'#ccc'},{id:'epson',name:'Epson',color:'#ccc'}];
test('machine tags add disconnected nodes and preserve existing graph identities',()=>{const node={id:'stage',machineId:'cnc',label:'Debitare',x:10,y:20,incoming:['upstream'],instructions:'Keep'};const r=sync.reconcileMachineTags([node],['cnc','epson'],[],machines,id=>'tag-'+id);assert.equal(r.nodes.length,2);assert.equal(r.nodes[0].id,'stage');assert.equal(r.nodes[0].incoming[0],'upstream');assert.equal(r.nodes[1].machineId,'epson');assert.equal(r.nodes[1].incoming.length,0);});
test('removing unplanned tags removes their nodes and dangling links, while programmed machines are protected',()=>{const a={id:'a',machineId:'cnc',label:'CNC',x:0,y:0,incoming:[],instructions:''},b={...a,id:'b',machineId:'epson',incoming:['a'],binding:{type:'task',taskId:'task'}};const r=sync.reconcileMachineTags([a,b],[],['cnc','epson'],machines,id=>id);assert.equal(r.nodes.length,1);assert.equal(r.nodes[0].id,'b');assert.equal(r.nodes[0].incoming.length,0);assert.equal(r.protectedIds[0],'epson');});

test('an older order form preserves concurrent workflow additions while applying explicit removals',()=>{assert.deepEqual([...sync.mergeMachineTagEdits(['CNC','Epson'],['CNC'],['CNC'])],['CNC','Epson']);assert.deepEqual([...sync.mergeMachineTagEdits(['CNC','Epson'],['CNC'],[])],['Epson']);});
