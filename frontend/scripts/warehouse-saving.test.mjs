import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const root=new URL('../',import.meta.url);
function load(file,imports={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file,root),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{assert(name in imports,name);return imports[name]},crypto:globalThis.crypto});return exports;}
const formats=load('lib/magazieFormate.ts');
const tools=load('lib/warehouseSaving.ts',{'./magazieFormate':formats});
const draft=()=>({name:'Forex test',categoryId:'rigide',price:'12.5',unit:'mp',supported:['catalog-format'],formats:[{id:'f1',nume:'1000x2000 mm',factor:'',stoc:'3'},{id:'f2',nume:'1000x1000 mm',factor:'',stoc:'1'}]});
function fixture(){
 const rows={materiale:new Map(),formate:new Map(),categorii_materiale:new Map()},writes=[];let failFormat=null,loseReply=null,deny=false;
 const pb={collection:name=>({
   getOne:async id=>{if(deny)throw{status:403};if(!rows[name].has(id))throw{status:404};return rows[name].get(id)},
   create:async payload=>{if(name==='formate'&&payload.nume===failFormat){failFormat=null;throw Error('Format save failed')}assert(!rows[name].has(payload.id),'Duplicate create');rows[name].set(payload.id,{...payload});writes.push({name,payload});if(name===loseReply){loseReply=null;throw Error('Reply lost')}return{...payload}}
 })};
 return{pb,rows,writes,failFormat:value=>failFormat=value,loseReply:value=>loseReply=value,deny:value=>deny=value};
}
test('validate every material and format field before the first write',async()=>{
 const f=fixture();for(const invalid of [{...draft(),price:'-2'},{...draft(),formats:[{id:'x',nume:'Format',factor:'0',stoc:'0'}]},{...draft(),formats:[{id:'x',nume:'',factor:'2',stoc:'1'}]},{...draft(),categoryId:''}])await assert.rejects(tools.saveWarehouseMaterialDraft(f.pb,invalid,{}));assert.equal(f.writes.length,0);
});
test('partial format failure resumes the same material and preserves stocks, factors and supported formats',async()=>{
 const f=fixture(),progress={},value=draft();f.failFormat('1000x1000 mm');await assert.rejects(tools.saveWarehouseMaterialDraft(f.pb,value,progress));assert.equal(f.rows.materiale.size,1);assert.equal(f.rows.formate.size,1);
 const id=await tools.saveWarehouseMaterialDraft(f.pb,value,progress);assert.equal(f.rows.materiale.size,1);assert.equal(f.rows.formate.size,2);assert.equal(f.rows.materiale.get(id).formate_suportate[0],'catalog-format');assert.equal([...f.rows.formate.values()][0].stoc,3);assert.equal([...f.rows.formate.values()][0].factor_conversie,2);
});
for(const collection of ['materiale','formate'])test(`lost ${collection} create response is recovered without a duplicate`,async()=>{
 const f=fixture();f.loseReply(collection);await tools.saveWarehouseMaterialDraft(f.pb,draft(),{});assert.equal(f.rows.materiale.size,1);assert.equal(f.rows.formate.size,2);assert.equal(f.writes.length,3);
});
test('a forbidden read cannot trigger a blind create; the planned ID is retained for retry',async()=>{
 const f=fixture(),progress={};f.deny(true);await assert.rejects(tools.saveWarehouseMaterialDraft(f.pb,draft(),progress));const planned=progress.material.id;assert.equal(f.writes.length,0);f.deny(false);assert.equal(await tools.saveWarehouseMaterialDraft(f.pb,draft(),progress),planned);
});
test('a mismatched record at a retained ID is rejected',async()=>{
 const f=fixture(),progress={material:{id:'differentrecord',complete:false}};f.rows.materiale.set('differentrecord',{id:'differentrecord',nume:'Other material'});await assert.rejects(tools.saveWarehouseMaterialDraft(f.pb,draft(),progress));assert.equal(f.writes.length,0);
});
test('blank optional rows are skipped and decimal commas remain numeric',async()=>{
 const f=fixture(),value={...draft(),price:'2,5',formats:[{id:'empty',nume:'',factor:'',stoc:'0'}]};await tools.saveWarehouseMaterialDraft(f.pb,value,{});assert.equal(f.rows.formate.size,0);assert.equal([...f.rows.materiale.values()][0].pret_unitar,2.5);
});
