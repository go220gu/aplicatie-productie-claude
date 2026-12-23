import assert from 'node:assert/strict';
import fs from 'node:fs';

import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const root=new URL('../',import.meta.url);
const read=file=>fs.readFileSync(new URL(file,root),'utf8');
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function load(file,imports={},globals={}){const exports={};vm.runInNewContext(compile(read(file)),{exports,Error,structuredClone,setTimeout,clearTimeout,Date,console,require:name=>{assert(name in imports,`Unexpected import ${name}`);return imports[name];},...globals});return exports;}

test('importul cumulează materialele fără format în bucăți și ajustează cantitatea după tiraj', () => {
  const { mergeEstimateMaterials } = load('lib/procurementImport.ts');
  const draft = [];
  const materials = [{ nume: 'Cutie', cantitate_necesara: 2 }, { nume: 'cutie', cantitate_necesara: 3 }];
  assert.equal(mergeEstimateMaterials(draft, materials, 10, 25, 'A'), 2);
  assert.equal(draft.length, 1);
  assert.equal(draft[0].format, 'buc');
  assert.equal(draft[0].cantitate, 12.5);
});

test('importul separă formatele și păstrează statusul și prețul rândului existent', () => {
  const { mergeEstimateMaterials } = load('lib/procurementImport.ts');
  const draft = [{ nume: 'Carton', format: 'A4', cantitate: 3, status: 'comandat', pret_unitate: 7 }];
  mergeEstimateMaterials(draft, [
    { nume: 'Carton', format: 'a4', cantitate_necesara: 1 },
    { nume: 'Carton', format: 'A3', cantitate_necesara: 2 }
  ], 1, 5, 'B');
  assert.equal(draft.length, 2);
  assert.deepEqual(draft[0], { nume: 'Carton', format: 'A4', cantitate: 8, status: 'comandat', pret_unitate: 7 });
  assert.equal(draft[1].cantitate, 10);
  assert.equal(draft[1].status, 'necomandat');
});
const row=(id='a',nume='Saved')=>({id,nume,format:'buc',cantitate:1,status:'necomandat',furnizor:''});
function draftFixture(initial=[]){
  const states=[],refs=[],listeners=new Map();let stateIndex=0,refIndex=0;
  const react={useState:initial=>{const index=stateIndex++;if(!(index in states))states[index]=typeof initial==='function'?initial():initial;return[states[index],next=>states[index]=typeof next==='function'?next(states[index]):next];},useRef:initial=>{const index=refIndex++;return refs[index]||(refs[index]={current:initial});},useCallback:callback=>callback,useEffect:effect=>effect(),useLayoutEffect:effect=>effect()};
  const globals={window:{confirm:()=>false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener(){}},document:{addEventListener(){},removeEventListener(){}}};
  const unsaved=load('hooks/useUnsavedChanges.ts',{react},globals);
  const {useAprovizionareDraft: runDraft}=load('hooks/useAprovizionareDraft.ts',{react,'@/hooks/useUnsavedChanges':unsaved},globals);
  const render=()=>{stateIndex=0;refIndex=0;return runDraft(initial);};
  return{render,listeners};
}
function extract(file,names){const ast=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),found={};function walk(node){if(ts.isVariableDeclaration(node)&&names.includes(node.name.getText(ast))&&!found[node.name.getText(ast)])found[node.name.getText(ast)]=node.getText(ast);ts.forEachChild(node,walk);}walk(ast);return Object.values(found).map(source=>'const '+source+';').join('\n');}
const surfaces=['app/aprovizionare/page.tsx','app/comenzi/[id]/estimari/TabAprovizionare.tsx'];

for (const file of surfaces) test(`${file}: import appends to the protected latest draft and survives a remote refresh`, async () => {
  const ast=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let callback;
  function walk(node){if(ts.isJsxAttribute(node)&&node.name.getText(ast)==='onImportRows')callback=node.initializer.expression.getText(ast);ts.forEachChild(node,walk);}walk(ast);assert(callback,'The shared table must receive its import callback');
  const helpers=load('lib/procurementImport.ts'),f=draftFixture([row('existing')]);let d=f.render();
  const original=[{...row('source','Old requirement'),status:'stoc',cantitate:2}],copied=helpers.cloneProcurementImport(original,{current:d.rows,sourceCurrency:'EUR',targetCurrency:'EUR',newId:()=> 'imported'});
  d.setRows(current=>[...current,row('typed-while-popup-open','Typed locally')]);
  const exports={};vm.runInNewContext(compile(`exports.apply=${callback};`),{exports,setNecesar:change=>f.render().setRows(change),appendProcurementImport:helpers.appendProcurementImport});
  exports.apply(copied);d=f.render();assert.equal(d.rows.length,3);assert.equal(d.rows[1].nume,'Typed locally');assert.equal(d.rows[2].status,'necomandat');assert(d.dirty);
  d.acceptRemote([{...row('existing'),nume:'Colleague update'}]);d=f.render();assert.equal(d.rows.length,3);assert.equal(d.rows[2].nume,'Old requirement');assert(d.externalChange);
  assert.equal(original[0].status,'stoc');
});

test('realtime refresh and delayed initial loading cannot replace an unsaved draft',()=>{
  const f=draftFixture([row()]);let d=f.render();d.setRows(current=>[...current,row('b','Typed before pause')]);
  d.acceptRemote([row()]);d=f.render();assert.equal(d.rows.length,2);assert.equal(d.rows[1].nume,'Typed before pause');assert(d.dirty);
  d.acceptRemote([{...row(),cantitate:30}]);d=f.render();assert.equal(d.rows[0].cantitate,1);assert(d.externalChange);
});

test('clean drafts follow remote material changes and full fields determine dirtiness',()=>{
  const f=draftFixture([row()]);let d=f.render();assert(d.acceptRemote([row('a','Remote')]));d=f.render();assert.equal(d.rows[0].nume,'Remote');assert(!d.dirty);
  d.setRows(current=>current.map(item=>({...item,furnizor:'Supplier',link_achizitie:['url']})));assert(f.render().dirty);assert.equal(d.acceptRemote([row('a','Remote')]),false);
});

for(const file of surfaces)test(`${file}: batched field changes and rapid row additions preserve every name and quantity`,()=>{
  const f=draftFixture([row('a',''),row('b','')]);const d=f.render();
  const code=extract(file,['patchRow','updateRow','addRow']);
  vm.runInNewContext(compile(code+`patchRow(0,{nume:'Material A'});patchRow(1,{nume:'Material B'});updateRow(0,'cantitate',12);addRow();addRow();`),{draft:d,necesar:d.rows,setNecesar:d.setRows,saveNecesar:()=>{throw Error('Adding rows must not write');},prefix:'test',setTimeout:()=>{},document:{getElementById:()=>null}});
  const actual=f.render();assert.equal(actual.rows.length,4);assert.equal(actual.rows[0].nume,'Material A');assert.equal(actual.rows[1].nume,'Material B');assert.equal(actual.rows[0].cantitate,12);
});

test('edits made during a slow save remain visible and unsaved until the next Save',async()=>{
  const f=draftFixture([row()]);let d=f.render();d.setRows(current=>[...current,row('b','Before save')]);
  let release,snapshot;const saving=d.save(async rows=>{snapshot=rows;await new Promise(resolve=>release=resolve);});
  assert(f.render().saving);d.setRows(current=>[...current,row('c','During request')]);d.acceptRemote([row()]);release();await saving;
  d=f.render();assert.equal(snapshot.length,2);assert.equal(d.rows.length,3);assert(d.dirty);assert(!d.saving);
  await d.save(async rows=>assert.equal(rows.length,3));assert(!f.render().dirty);
});

test('failed saves keep the complete draft and can be retried',async()=>{
  const f=draftFixture([row()]);let d=f.render();d.setRows(current=>current.map(item=>({...item,nume:'New name',cantitate:9})));
  assert.equal(await d.save(async()=>{throw Error('Offline');}),false);d=f.render();assert(d.dirty);assert.equal(d.rows[0].nume,'New name');assert.equal(d.error,'Offline');assert(!d.saving);
  assert.equal(await d.save(async rows=>assert.equal(rows[0].cantitate,9)),true);assert(!f.render().dirty);assert.equal(f.render().error,'');
});

test('browser close warns only while there are pending edits or writes',async()=>{
  const f=draftFixture([row()]);let d=f.render(),prevented=0;const event={preventDefault(){prevented++;}};
  f.listeners.get('beforeunload')(event);assert.equal(prevented,0);d.setRows([row('a','Edited')]);f.listeners.get('beforeunload')(event);assert.equal(prevented,1);
  await d.save(async()=>{});f.listeners.get('beforeunload')(event);assert.equal(prevented,1);
});

test('app navigation uses the same unsaved guard and clears it after a successful save',async()=>{
  const f=draftFixture([row()]);let d=f.render(),blocked=0;const event={preventDefault(){blocked++;}};
  f.listeners.get('app-before-navigation')(event);assert.equal(blocked,0);
  d.setRows([row('a','Unsaved')]);f.listeners.get('app-before-navigation')(event);assert.equal(blocked,1);
  await d.save(async()=>{});f.listeners.get('app-before-navigation')(event);assert.equal(blocked,1);
  d=f.render();assert(d.savedAt);assert(d.message.includes('salvată'));
});

test('duplicate save clicks cannot race the saved baseline',async()=>{
  const f=draftFixture([row()]),d=f.render();d.setRows([row('a','To save')]);let finish,calls=0;
  const first=d.save(async()=>{calls++;await new Promise(resolve=>finish=resolve)});
  assert.equal(await d.save(async()=>{calls++}),false);assert.equal(calls,1);
  finish();await first;assert(!f.render().dirty);
});

test('conflicts retain all local edits and compare against the original stored list',async()=>{
  const f=draftFixture([row()]);let d=f.render();d.setRows([row('a','Mine'),row('new','New local material')]);
  const remote=[{...row(),cantitate:8}];d.acceptRemote(remote);
  assert.equal(await d.save(async(snapshot,base)=>{assert.equal(base[0].nume,'Saved');throw Object.assign(Error('Conflict'),{code:'APROV_CONFLICT',remoteRows:remote});}),false);
  d=f.render();assert(d.conflict);assert.equal(d.conflict.local.length,2);assert.equal(d.conflict.remote[0].cantitate,8);assert.equal(d.rows[0].nume,'Mine');assert(d.dirty);
  d.resolveConflict([{...row('a','Mine'),cantitate:8},row('new','New local material')]);
  d=f.render();assert.equal(d.conflict,null);assert(d.dirty);assert(!d.externalChange);
  await d.save(async(snapshot,base)=>{assert.equal(base[0].cantitate,8);assert.equal(base[0].nume,'Saved');assert.equal(snapshot.length,2);});assert(!f.render().dirty);
});

test('a later colleague update after conflict resolution triggers another comparison and preserves the chosen list',async()=>{
  const f=draftFixture([row()]);let d=f.render();d.setRows([row('a','Mine')]);d.acceptRemote([{...row(),cantitate:2}]);d.compareRemote();
  d=f.render();d.resolveConflict([{...row('a','Mine'),cantitate:2}]);d=f.render();
  const newest=[{...row(),cantitate:5}];await d.save(async()=>{throw Object.assign(Error('Conflict again'),{code:'APROV_CONFLICT',remoteRows:newest});});
  d=f.render();assert.equal(d.conflict.base[0].cantitate,2);assert.equal(d.conflict.local[0].nume,'Mine');assert.equal(d.conflict.remote[0].cantitate,5);
});

test('database baselines stay separate from automatically filled display prices',async()=>{
  const f=draftFixture([]);let d=f.render();const stored=[row()];d.acceptRemote([{...row(),pret_unitate:12}],stored);d=f.render();
  assert(!d.dirty);assert.equal(d.rows[0].pret_unitate,12);
  d.acceptRemote([{...row(),pret_unitate:12}]);
  d.setRows(current=>current.map(row=>({...row,cantitate:3})));
  await d.save(async(snapshot,base)=>{assert.equal(base[0].pret_unitate,undefined);assert.equal(snapshot[0].pret_unitate,12);assert.equal(snapshot[0].cantitate,3);});
});

function actionFixture(){
  const states=[],refs=[];let si=0,ri=0;
  const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return[states[i],value=>states[i]=typeof value==='function'?value(states[i]):value]},useRef:initial=>refs[ri]||(refs[ri++]={current:initial}),useCallback:fn=>fn};
  // Every render must advance past existing refs as React does.
  react.useRef=initial=>{const i=ri++;return refs[i]||(refs[i]={current:initial})};
  const {default:runSaveAction}=load('hooks/useSaveAction.ts',{react});
  return{render(){si=0;ri=0;return runSaveAction()}};
}

test('independent immediate-save errors remain actionable until each failed field is retried',async()=>{
  const f=actionFixture();let actions=f.render(),offline=true;
  assert.equal(await actions.run('images','Imagini',async()=>{if(offline)throw Error('Offline')}),false);
  actions=f.render();assert(actions.error.includes('Imagini'));assert(actions.hasUnsaved());
  await actions.run('currency','Monedă',async()=>{});assert(f.render().error.includes('Imagini'),'Saving another field must not hide the failed image save');
  offline=false;await actions.retry();actions=f.render();assert(!actions.error);assert(!actions.hasUnsaved());assert(actions.savedAt);
});

test('older same-field failures cannot replace a newer successful immediate save',async()=>{
  const f=actionFixture(),actions=f.render();let failOlder;
  const older=actions.run('currency','Monedă',()=>new Promise((_,reject)=>failOlder=reject));
  await actions.run('currency','Monedă',async()=>{});failOlder(Error('Stale failure'));await older;
  assert(!f.render().error);assert(!f.render().hasUnsaved());
});

function extrasFixture(){
  let extra={moneda_preturi:'EUR',show_preturi:false,screenshots:['data:image/png;base64,old']},readFailure=false;
  const writes=[],releases=[];
  const api={collection:()=>({getOne:async()=>{if(readFailure)throw Error('Read denied');return{aprovizionare_extra:structuredClone(extra)}},update:async(id,payload)=>{writes.push({id,payload:structuredClone(payload)});await new Promise(resolve=>releases.push(resolve));extra=payload.aprovizionare_extra}})};
  const testModule=load('lib/aprovizionareExtras.ts',{'@/lib/pocketbase':{default:api},'@/lib/transferAprovPriceToMagazie':{}},{createImageBitmap(){}});
  return{...testModule,writes,releases,readFailure(value){readFailure=value},extra:()=>extra};
}

test('currency, visibility and image saves for one order merge in sequence without losing another setting',async()=>{
  const f=extrasFixture();
  const a=f.saveAprovizionareExtra('order',{moneda_preturi:'RON'}),patch={screenshots:['data:image/png;base64,new']};
  const b=f.saveAprovizionareExtra('order',patch),c=f.saveAprovizionareExtra('order',{show_preturi:true});patch.screenshots[0]='mutated';
  await tick();assert.equal(f.writes.length,1);f.releases.shift()();await a;
  await tick();assert.equal(f.writes.length,2);f.releases.shift()();await b;
  await tick();f.releases.shift()();await c;
  assert.equal(f.extra().moneda_preturi,'RON');assert.equal(f.extra().show_preturi,true);assert.equal(f.extra().screenshots[0],'data:image/png;base64,new');
});

test('failed settings reads never overwrite the existing image or currency and retry is possible',async()=>{
  const f=extrasFixture();f.readFailure(true);await assert.rejects(f.saveAprovizionareExtra('order',{show_preturi:true}));assert.equal(f.writes.length,0);
  f.readFailure(false);const retry=f.saveAprovizionareExtra('order',{show_preturi:true});await tick();f.releases.shift()();await retry;
  assert.equal(f.extra().screenshots[0],'data:image/png;base64,old');assert.equal(f.extra().show_preturi,true);
});

function persistenceFixture(){const writes=[],started=[],releases=[],notifications=[];let fail=false;
  const api={authStore:{token:'fixture-token',model:{id:'test',name:'Test'}}};
  const fetch=async(url,options)=>{assert.equal(url,'/api/aprovizionare/save');assert.equal(options.headers.Authorization,'Bearer fixture-token');const body=JSON.parse(options.body),id=body.comandaId,data={necesar_aprovizionare:body.rows};assert(Array.isArray(body.baseRows));started.push({id,data});if(fail)throw Error('Offline');await new Promise(resolve=>releases.push(resolve));writes.push({id,data});return{ok:true,status:200,json:async()=>({rows:body.rows,meta:null,changed:true})};};
  const testModule=load('lib/aprovizionareChanges.ts',{'@/lib/pocketbase':{default:api},'@/lib/notifications':{sendFromRule:async(...args)=>{notifications.push(args);}},'@/app/comenzi/[id]/estimari/TabAprovizionare':{normalizeNecesarAprovizionare:value=>Array.isArray(value)?value:[]}},{fetch,AbortSignal});
  return{...testModule,persistNecesarAprovizionare:options=>testModule.persistNecesarAprovizionare({baseRows:[],...options}),writes,started,releases,notifications,setFail:value=>fail=value};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
test('writes for one order are serialized and capture immutable complete snapshots',async()=>{
  const f=persistenceFixture(),payload=[row('a','First')];
  const first=f.persistNecesarAprovizionare({comandaId:'order',payload,notify:false});payload[0].nume='Second';
  const second=f.persistNecesarAprovizionare({comandaId:'order',payload,notify:false});await tick();assert.equal(f.started.length,1);assert.equal(f.started[0].data.necesar_aprovizionare[0].nume,'First');
  f.releases.shift()();await first;await tick();assert.equal(f.started.length,2);f.releases.shift()();await second;
  assert.equal(f.writes[1].data.necesar_aprovizionare[0].nume,'Second');
});

test('different orders can save independently and a rejected write does not poison the queue',async()=>{
  const f=persistenceFixture();const first=f.persistNecesarAprovizionare({comandaId:'a',payload:[row()],notify:false});const second=f.persistNecesarAprovizionare({comandaId:'b',payload:[row()],notify:false});await tick();assert.equal(f.started.length,2);f.releases.splice(0).forEach(release=>release());await Promise.all([first,second]);
  f.setFail(true);await assert.rejects(f.persistNecesarAprovizionare({comandaId:'a',payload:[row()],notify:false}));f.setFail(false);
  const retry=f.persistNecesarAprovizionare({comandaId:'a',payload:[row('a','Retry')],notify:false});await tick();f.releases.shift()();await retry;assert.equal(f.writes.at(-1).data.necesar_aprovizionare[0].nume,'Retry');
});

test('procurement autocomplete publishes free text immediately',()=>{
  const code=extract('components/ui/SearchableSelect.tsx',['handleChange']);let text='',published='';
  vm.runInNewContext(compile(code+`handleChange({target:{value:'Free material'}});`),{commitOnType:true,setSearch:value=>text=value,setIsOpen(){},onChange:value=>published=value});assert.equal(text,'Free material');assert.equal(published,text);
});

test('portal option clicks do not run the outside-click commit with an obsolete partial label',()=>{
  const file='components/ui/SearchableSelect.tsx',ast=ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let effect;function walk(node){if(ts.isCallExpression(node)&&node.expression.getText(ast)==='useEffect'&&node.arguments[0]?.getText(ast).includes('function handleClickOutside'))effect=node.arguments[0].getText(ast);ts.forEachChild(node,walk);}walk(ast);
  let listener,changes=0;const target={};
  vm.runInNewContext(compile(`const run=${effect};run();`),{wrapperRef:{current:{contains:()=>false}},listRef:{current:{contains:node=>node===target}},commitOnType:false,search:'Partial',value:'',setIsOpen(){},onChange(){changes++;},document:{addEventListener:(type,callback)=>listener=callback,removeEventListener(){}}});
  listener({target});assert.equal(changes,0);listener({target:{}});assert.equal(changes,1,'Legacy non-procurement fields retain their outside-commit behavior');
});


test('explicit procurement save emits after persistence even if autosave already stored the same rows',async()=>{
 const f=persistenceFixture(),payload=[row()],previousFingerprint=f.fingerprintNecesar(payload);
 const save=f.persistNecesarAprovizionare({comandaId:'order',payload,previousFingerprint,notify:true});
 await tick();assert.equal(f.notifications.length,0,'No event before the successful write');f.releases.shift()();await save;
 assert.equal(f.notifications.length,1);assert.equal(f.notifications[0][0],'aprovizionare_modificata');assert.equal(f.notifications[0][2].comandaId,'order');
 const unchanged=f.persistNecesarAprovizionare({comandaId:'order',payload,previousFingerprint,notify:'if_changed'});await tick();f.releases.shift()();await unchanged;assert.equal(f.notifications.length,1,'Unchanged automatic saves remain silent');
 const changed=f.persistNecesarAprovizionare({comandaId:'order',payload:[row('a','Changed')],previousFingerprint,notify:'if_changed'});await tick();f.releases.shift()();await changed;assert.equal(f.notifications.length,2,'Real material edits emit automatically');
 f.setFail(true);await assert.rejects(f.persistNecesarAprovizionare({comandaId:'order',payload,notify:true}));assert.equal(f.notifications.length,2,'Failed writes never emit success events');
});
