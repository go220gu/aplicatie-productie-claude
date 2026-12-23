import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const testModule={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/productionTaskTargets.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{module: testModule,exports:testModule.exports});
const model=testModule.exports,id='aaaaaaaaaaaaaaa',machine='bbbbbbbbbbbbbbb';
test('Only valid machine task records become preparation targets',()=>{
 const notes=JSON.stringify({version:1,details:'PVC',plan:{progress:40}});
 assert.equal(model.standaloneProductionOrder({id,group_id:'calendar-text',notes}),null);
 assert.equal(model.standaloneProductionOrder({id,group_id:'machine-task:'+machine,notes:'bad JSON'}),null);
 const task=model.standaloneProductionOrder({id,group_id:'machine-task:'+machine,text:'Display',notes});
 assert.equal(task.id,'machine-task:'+id);assert.equal(task.descriere,'PVC');assert(model.productionTargetValid(task.id));
 assert(!model.productionTargetValid('machine-task:../../anything'));assert(!model.productionTargetValid('machine-task:'+id+'x'));
});
test('Converted source must match both operation suffix and source ID; clones have independent identity',()=>{
 const key='CNC__task_'+id,plan={source_task_id:id,source_task:{title:'Free task',details:'PVC',machineId:machine,serverPath:'X:/Old'},status:'running'};
 const order={id:'ccccccccccccccc',manual_path:'',planificare_resurse:{[key]:plan}};
 const task=model.linkedProductionOrder(order,id);assert.equal(task.manual_path,'','An explicitly cleared path must not reappear from the source archive');
 assert.equal(task._linkedOrderId,order.id);assert.equal(task._taskMachine,machine);
 assert.equal(model.machineProductionTarget(order,key),'machine-task:'+id);
 assert.equal(model.machineProductionTarget({...order,planificare_resurse:{CNC__clone_1:plan}},'CNC__clone_1'),order.id);
 assert.equal(model.linkedProductionOrder({...order,planificare_resurse:{CNC__clone_1:plan}},id),null);
});
