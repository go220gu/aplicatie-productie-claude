import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const root=new URL('../',import.meta.url);
const read=file=>fs.readFileSync(new URL(file,root),'utf8');
function load(file,imports={}){const exports={};vm.runInNewContext(ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{assert(name in imports,name);return imports[name]}});return exports;}
const tools=load('lib/workflowDefinitions.ts'),plain=value=>JSON.parse(JSON.stringify(value));
const record=(id='custom',extra={})=>({id,nume:'De verificat',slug:'de_verificat',culoare:'#123456',ordine:20,...extra});
function fixture(statuses=[record()],priorities=[]){
 const collections={workflow_statuses:structuredClone(statuses),workflow_priorities:structuredClone(priorities)},writes=[],reads=[];let loseReply=false,readFail=false,used=0;
 const pb={collection:name=>({
  getOne:async id=>{reads.push({name,id});if(readFail)throw Error('Read denied');const row=collections[name].find(row=>row.id===id);if(!row)throw{status:404};return{...row}},
  getFullList:async()=>{reads.push({name});if(readFail)throw Error('Read denied');return collections[name].map(row=>({...row}))},
  getList:async(page,size,options)=>{reads.push({name,options});if(readFail)throw Error('Read denied');return{totalItems:used,items:used?[{id:'order'}]:[]}},
  create:async payload=>{assert(!collections[name].some(row=>row.id===payload.id));const row={...payload};collections[name].push(row);writes.push({name,method:'create',payload});if(loseReply){loseReply=false;throw Error('Reply lost')}return row},
  update:async(id,payload)=>{const row=collections[name].find(row=>row.id===id);Object.assign(row,payload);writes.push({name,method:'update',id,payload});return{...row}},
  delete:async id=>{writes.push({name,method:'delete',id});collections[name]=collections[name].filter(row=>row.id!==id)},
 })};
 return{pb,collections,writes,reads,lose(){loseReply=true},readFail(){readFail=true},used(value){used=value}};
}
test('codes normalize Romanian names and explicit new codes are validated',()=>{
 assert.equal(tools.workflowSlug(' În așteptare / Ștanțare! '),'in_asteptare_stantare');
 assert.equal(tools.workflowPayload('status',{...tools.workflowForm('status'),nume:'În curs'}).payload.slug,'in_curs');
 assert.throws(()=>tools.workflowPayload('status',{...tools.workflowForm('status'),nume:'Nume',slug:'un cod invalid'}));
});
test('ordering falls back to legacy priority levels and never mutates source records',()=>{
 const source=[record('b',{ordine:30,nivel:1}),record('a',{ordine:undefined,nivel:5})],before=plain(source);
 assert.deepEqual(plain(tools.sortWorkflowDefinitions('prioritate',source)).map(row=>row.id),['a','b']);assert.deepEqual(plain(source),before);
});
test('existing codes, legacy color values, flags and missing optional fields are preserved on name-only edit',()=>{
 const original=record('legacy',{culoare:tools.WORKFLOW_COLORS[0].legacy,ordine:undefined,is_system:true});
 const result=tools.workflowPayload('status',{...tools.workflowForm('status',original),nume:'Nume nou',slug:'tampered'},original);
 assert.deepEqual(plain(result.payload),{nume:'Nume nou',culoare:original.culoare});assert.equal(result.normalized.slug,original.slug);
});
test('priority level and list order can be edited independently, without touching the code',()=>{
 const original=record('p',{nivel:3});const {payload}=tools.workflowPayload('prioritate',{...tools.workflowForm('prioritate',original),nivel:'8',ordine:'5'},original);
 assert.equal(payload.nivel,8);assert.equal(payload.ordine,5);assert(!('slug' in payload));assert(!('is_system' in payload));
});
test('legacy zero levels and duplicate existing codes do not force unrelated changes on edit',async()=>{
 const original=record('p',{nivel:0,ordine:undefined}),f=fixture([],[original,record('duplicate',{nivel:2})]);
 const saved=await tools.saveWorkflowDefinition(f.pb,'prioritate',{...tools.workflowForm('prioritate',original),nume:'Redenumit'},'p','unused');assert.equal(saved.nivel,0);assert.equal(saved.slug,original.slug);assert.equal(saved.ordine,undefined);assert(!('ordine' in f.writes[0].payload));
});
test('invalid names, order and priority levels are rejected',()=>{
 for(const patch of [{nume:''},{ordine:'NaN'},{nivel:'0'}])assert.throws(()=>tools.workflowPayload('prioritate',{...tools.workflowForm('prioritate'),nume:'Prioritate',...patch}));
});
test('fresh duplicate codes are rejected before any write',async()=>{
 const f=fixture();await assert.rejects(tools.saveWorkflowDefinition(f.pb,'status',{...tools.workflowForm('status'),nume:'Altul',slug:'de_verificat'},null,'newid'));assert.equal(f.writes.length,0);
});
test('editing a definition updates the same record and retains unrelated properties',async()=>{
 const f=fixture([record('original',{is_system:true,custom_field:'keep'})]);const result=await tools.saveWorkflowDefinition(f.pb,'status',{...tools.workflowForm('status',f.collections.workflow_statuses[0]),nume:'Nou'},'original','unused');assert.equal(result.id,'original');assert.equal(result.is_system,true);assert.equal(result.custom_field,'keep');assert.equal(result.slug,'de_verificat');assert.equal(f.writes[0].method,'update');
});
test('a lost create response is recovered and retry never duplicates the definition',async()=>{
 const f=fixture([]),form={...tools.workflowForm('status'),nume:'Status nou'};f.lose();const saved=await tools.saveWorkflowDefinition(f.pb,'status',form,null,'stable');assert.equal(saved.id,'stable');await tools.saveWorkflowDefinition(f.pb,'status',form,null,'stable');assert.equal(f.collections.workflow_statuses.length,1);assert.equal(f.writes.length,1);
});
test('retry cannot claim a changed order was persisted by an earlier attempt',async()=>{
 const f=fixture([]),form={...tools.workflowForm('status'),nume:'Status nou'};await tools.saveWorkflowDefinition(f.pb,'status',form,null,'stable');await assert.rejects(tools.saveWorkflowDefinition(f.pb,'status',{...form,ordine:'99'},null,'stable'));assert.equal(f.writes.length,1);
});
test('read failures do not trigger blind creates or deletes',async()=>{
 const f=fixture();f.readFail();await assert.rejects(tools.saveWorkflowDefinition(f.pb,'status',{...tools.workflowForm('status'),nume:'Nou'},null,'new'));await assert.rejects(tools.deleteWorkflowDefinition(f.pb,'status','custom'));assert.equal(f.writes.length,0);
});
for(const [kind,row] of [['status',record('system',{slug:'noua'})],['status',record('flagged',{is_system:true})],['prioritate',record('priority',{is_system:true})]])test(`system definition protected by ${kind}/${row.id} cannot be deleted`,async()=>{
 const f=fixture(kind==='status'?[row]:[],kind==='prioritate'?[row]:[]);await assert.rejects(tools.deleteWorkflowDefinition(f.pb,kind,row.id));assert.equal(f.writes.length,0);assert(!f.reads.some(read=>read.name==='comenzi'));
});
test('a used definition cannot be deleted and its query escapes literal codes',async()=>{
 const f=fixture([record('custom',{slug:'old"code\\path'})]);f.used(1);await assert.rejects(tools.deleteWorkflowDefinition(f.pb,'status','custom'));assert.equal(f.writes.length,0);assert.equal(f.reads.find(read=>read.name==='comenzi').options.filter,'status="old\\"code\\\\path"');
});
test('an unused custom priority is deleted from the priority collection only',async()=>{
 const f=fixture([],[record('priority')]);await tools.deleteWorkflowDefinition(f.pb,'prioritate','priority');assert.equal(f.collections.workflow_priorities.length,0);assert.equal(f.writes.length,1);assert.equal(f.writes[0].name,'workflow_priorities');assert.equal(f.reads.find(read=>read.name==='comenzi').options.filter,'prioritate="de_verificat"');
});
test('the old workflow route redirects to the canonical status editor without database access',()=>{
 let destination;const {default:page}=load('app/admin/workflow/page.tsx',{'next/navigation':{redirect:path=>{destination=path}}});page();assert.equal(destination,'/admin/status');
});
