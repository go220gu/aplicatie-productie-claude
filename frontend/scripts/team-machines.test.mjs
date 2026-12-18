import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file, imports={}) { const result={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:result,exports:result.exports,crypto:globalThis.crypto,require:name=>{assert(name in imports,name);return imports[name]}});return result.exports; }
const formats=load('lib/magazieFormate.ts'),warehouse=load('lib/warehouseSaving.ts',{'./magazieFormate':formats});
const tools=load('lib/teamMachines.ts',{'./warehouseSaving':warehouse}),plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  const db={global_tags:new Map,users:new Map},writes=[];let failUser='',loseCreate=false,failFinalRead=false;
  const pb={collection:name=>({getOne:async id=>{if(failFinalRead&&name==='global_tags'&&db[name].has(id)){failFinalRead=false;throw Error('Late read failed')}const row=db[name].get(id);if(!row)throw Object.assign(Error('Not found'),{status:404});return structuredClone(row)},create:async data=>{const row=structuredClone(data);db[name].set(row.id,row);writes.push({name,kind:'create',data});if(loseCreate){loseCreate=false;throw Object.assign(Error('Reply lost'),{status:503})}return structuredClone(row)},update:async(id,data)=>{if(id===failUser){failUser='';throw Error('User update failed')}writes.push({name,id,kind:'update',data:plain(data)});Object.assign(db[name].get(id),structuredClone(data));return structuredClone(db[name].get(id))}})};
  return{db,pb,writes,failUser:id=>failUser=id,loseCreate:()=>loseCreate=true,failFinalRead:()=>failFinalRead=true};
}
test('effective access is the union of direct assignments and mapped people, without duplicate users',()=>{
 const machine={id:'cnc',nume:'CNC',linked_operators:['p1','p2']},tags=[{id:'p1',tip:'persoana',nume:'One',user_associated:'u1'},{id:'p2',tip:'persoana',nume:'Two',user_associated:'u1'}],users=[{id:'u1',assigned_machines:['cnc']},{id:'u2',assigned_machines:['cnc']},{id:'u3',assigned_machines:[]}];
 const access=tools.machineAccess(machine,tags,users);assert.equal(access.length,2);assert.equal(access[0].people.length,2);assert.equal(access[0].direct,true);
});
test('tag save preserves metadata and HSL colors, changing only existing administration fields',async()=>{
 const f=fixture(),tag={id:'cnc',nume:'CNC',tip:'utilaj',culoare:'hsl(120, 70%, 40%)',linked_operators:['p1'],custom:'keep',user_associated:'legacy'};f.db.global_tags.set(tag.id,tag);
 const draft=tools.teamTagDraft(tag);draft.activ=false;draft.linked_operators=['p1','p1','p2'];await tools.saveTeamTag(f.pb,tag.id,draft,{},true);
 assert.deepEqual(plain(f.db.global_tags.get('cnc').linked_operators),['p1','p2']);assert.equal(tag.custom,'keep');assert.equal(tag.user_associated,'legacy');assert.equal(tag.culoare,'hsl(120, 70%, 40%)');
});
test('direct assignment reads fresh account data and preserves roles, account fields and other machines',async()=>{
 const f=fixture();f.db.users.set('u1',{id:'u1',assigned_machines:['other','new-remote'],roluri:['admin','operator'],email:'keep@example.test'});
 await tools.saveDirectMachineUsers(f.pb,'cnc',[{id:'u1',assigned_machines:['other']}],['u1'],()=>{},true);
 assert.deepEqual(plain(f.db.users.get('u1').assigned_machines),['other','new-remote','cnc']);assert.deepEqual(f.writes[0].data,{assigned_machines:['other','new-remote','cnc']});assert.equal(f.db.users.get('u1').email,'keep@example.test');assert.deepEqual(f.db.users.get('u1').roluri,['admin','operator']);
});
test('partial assignment save can be retried without duplicating or overwriting completed updates',async()=>{
 const f=fixture();let users=[{id:'u1',assigned_machines:['cnc','other']},{id:'u2',assigned_machines:['other2']}];for(const user of users)f.db.users.set(user.id,structuredClone(user));const accept=user=>{users=users.map(row=>row.id===user.id?user:row)};
 f.failUser('u2');await assert.rejects(tools.saveDirectMachineUsers(f.pb,'cnc',users,['u2'],accept,true));assert.deepEqual(plain(f.db.users.get('u1').assigned_machines),['other']);await tools.saveDirectMachineUsers(f.pb,'cnc',users,['u2'],accept,true);assert.equal(f.writes.length,2);assert.deepEqual(plain(f.db.users.get('u2').assigned_machines),['other2','cnc']);
});
test('lost creation replies and final-read failures recover the same record and latest edits',async()=>{
 const f=fixture(),progress={};f.loseCreate();const draft=tools.teamTagDraft(null);draft.nume='Nou';await tools.saveTeamTag(f.pb,null,draft,progress,true);await tools.saveTeamTag(f.pb,null,draft,progress,true);assert.equal(f.db.global_tags.size,1);assert.equal(f.writes.filter(row=>row.kind==='create').length,1);
 const second=fixture(),track={};second.failFinalRead();await assert.rejects(tools.saveTeamTag(second.pb,null,draft,track,true));draft.activ=false;await tools.saveTeamTag(second.pb,null,draft,track,true);assert.equal(second.db.global_tags.size,1);assert.equal([...second.db.global_tags.values()][0].activ,false);
});
test('read-only access, missing names, invalid types and unknown account IDs cannot write',async()=>{
 const f=fixture(),draft=tools.teamTagDraft(null);await assert.rejects(tools.saveTeamTag(f.pb,null,draft,{},false));await assert.rejects(tools.saveTeamTag(f.pb,null,draft,{},true));draft.nume='Name';draft.tip='bad';await assert.rejects(tools.saveTeamTag(f.pb,null,draft,{},true));await assert.rejects(tools.saveDirectMachineUsers(f.pb,'cnc',[],['unknown'],()=>{},true));await assert.rejects(tools.saveDirectMachineUsers(f.pb,'cnc',[],[],()=>{},false));assert.equal(f.writes.length,0);
});
