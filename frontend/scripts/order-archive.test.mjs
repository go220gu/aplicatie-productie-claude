import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import {spawn,spawnSync} from 'node:child_process';
import ts from 'typescript';
import PocketBase from 'pocketbase';
const root=path.resolve(import.meta.dirname,'../..');
function load(file){const testModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'frontend',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module: testModule,exports:testModule.exports,window:{},URL,FormData,Date,console,require:name=>load(path.relative(path.join(root,'frontend'),path.resolve(path.dirname(path.join(root,'frontend',file)),name))+'.ts')});return testModule.exports;}
const archive=load('lib/orderArchive.ts'),delivery=load('lib/orderDeliveryTracking.ts');
test('history tabs are added without replacing saved tabs; custom mixed histories use server filters',()=>{
  const views=archive.ensureOrderHistoryViews([{id:'toate',name:'Toate'},{id:'delivered',rules:{status_is:['livrat']}}],[]);
  assert.equal(views.length,3);assert.equal(views[1].id,'delivered');assert(views[2].rules.archive_only);
  assert(archive.isHistoryView({id:'mixed',rules:{status_is:['noua','livrat']}},[]));
  assert.equal(archive.orderHistorySort('invalid','desc'),'-created,-id');
});
test('archive/search/pagination, native access rules and atomic reopen are verified on isolated PocketBase',async()=>{
  const directory=path.join(root,'Test_Output',`order-archive-${Date.now()}`);fs.mkdirSync(directory,{recursive:true});
  const binary=path.join(root,'Test_Output/pocketbase-0.40.6/pocketbase.exe'),args=['--dir',path.join(directory,'pb_data'),'--hooksDir',path.join(directory,'no_hooks')],email='archive@example.invalid',password='Fixture-Only-Archive-8274!';
  assert.equal(spawnSync(binary,['superuser','upsert',email,password,...args],{windowsHide:true}).status,0);
  const child=spawn(binary,['serve','--http=127.0.0.1:8274',...args],{windowsHide:true,stdio:'ignore'}),admin=new PocketBase('http://127.0.0.1:8274');admin.autoCancellation(false);
  try{
    for(let i=0;i<60;i++){try{await admin.health.check();break;}catch{await new Promise(r=>setTimeout(r,100));}}
    await admin.collection('_superusers').authWithPassword(email,password);
    await admin.settings.update({batch:{enabled:true,maxRequests:100,timeout:10,maxBodySize:8*1024*1024}});
    const users=await admin.collections.getOne('users');
    const actor=await admin.collection('users').create({email:'actor@example.invalid',password,passwordConfirm:password});
    const agentSchema=await admin.collections.create({name:'agenti_vanzari',type:'base',listRule:'',viewRule:'',fields:[{name:'nume',type:'text'},{name:'user_account',type:'relation',collectionId:users.id,maxSelect:1}]});
    const agent=await admin.collection('agenti_vanzari').create({nume:'Agent test',user_account:actor.id});
    await admin.collections.create({name:'workflow_statuses',type:'base',listRule:'',viewRule:'',fields:[{name:'slug',type:'text'},{name:'nume',type:'text'}]});
    const schema=await admin.collections.create({name:'comenzi',type:'base',listRule:'@request.auth.id!=""',viewRule:'@request.auth.id!=""',updateRule:'@request.auth.id!=""',fields:[
      ...['status','titlu','client','ibee_id','numar','descriere','manual_path','path_nas_print','prioritate','info_livrare','tip_deadline'].map(name=>({name,type:'text'})),
      ...['tags_utilaje','tags_persoane','elemente_oferta'].map(name=>({name,type:'json'})),
      ...['arhivata_la','livrata_la','termen_limita'].map(name=>({name,type:'date'})),
      ...['in_productie','montaj','livrare_curier','este_ferma'].map(name=>({name,type:'bool'})),
      {name:'agent_vanzari_ref',type:'relation',collectionId:agentSchema.id,maxSelect:1},
      {name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true},
    ]});
    const cereriSchema=await admin.collections.create({name:'cereri',type:'base',listRule:'@request.auth.id!=""',viewRule:'@request.auth.id!=""',fields:[{name:'stare',type:'text'}]});
    const cuCerere=await admin.collections.getOne('comenzi');await admin.collections.update('comenzi',{fields:[...cuCerere.fields,{name:'cerere_ref',type:'relation',collectionId:cereriSchema.id,maxSelect:1}]});
    const batch=admin.createBatch();for(let i=0;i<75;i++)batch.collection('comenzi').create({status:'livrat',titlu:`Old work ${i}`,client:'Client A',ibee_id:`${1000+i}`,livrata_la:'2026-01-02T10:00:00Z'});await batch.send();
    const target=await admin.collection('comenzi').create({status:'livrat',titlu:'Unique history',client:'Hidden client',ibee_id:'2200',livrata_la:'2026-01-01T10:00:00Z',tags_utilaje:['tag-cnc'],tags_persoane:['person-one'],elemente_oferta:[{denumire:'Memorie articol'}],descriere:'Foarte detaliat',manual_path:'\\server\\keep',agent_vanzari_ref:agent.id,termen_limita:'2026-12-16T10:00:00Z'});
    const active=await admin.collection('comenzi').create({status:'noua',titlu:'Active work'});
    const survey=await admin.collection('comenzi').create({id:'rv2abc123456789',status:'releveu',titlu:'Survey'});
    const member=new PocketBase(admin.baseURL);member.autoCancellation(false);await member.collection('users').authWithPassword('actor@example.invalid',password);
    delivery.installOrderDeliveryTracking(member);
    const history={id:'livrate',rules:{status_is:['livrat']}},query=(view=history,options={})=>member.collection('comenzi').getList(1,50,{filter:archive.orderHistoryFilter(view,[],{archiveReady:true,...options}),sort:archive.orderHistorySort('custom','desc'),requestKey:null});
    assert.equal((await query()).totalItems,76);assert.equal((await query()).items.length,50);
    assert.equal((await query(history,{search:'Unique'})).items[0].id,target.id);
    assert.equal((await query(history,{search:'Memorie',deep:true})).items[0].id,target.id);
    assert.equal((await query(history,{search:'" || id!="'})).totalItems,0);
    for(const rules of [{tags_has:['tag-cnc']},{tags_has:['person-one']},{only_mine:true},{date_mode:'today'}]){
      assert.equal((await query({id:'filtered',rules:{...history.rules,...rules}},{user:actor,now:new Date('2026-12-16T10:00:00Z')})).totalItems,1);
    }
    assert.equal((await query({id:'filtered',rules:{...history.rules,tags_has:['tag-cn']}})).totalItems,0);
    const allFilter=archive.orderHistoryFilter({id:'toate',rules:{status_is:['noua']}},[],{archiveReady:true});
    const activeOnly=await member.collection('comenzi').getFullList({filter:allFilter});
    assert(activeOnly.some(row=>row.id===active.id));assert(!activeOnly.some(row=>row.id===survey.id),'All tab must respect deselected survey status');
    const applyRules=load('lib/viewHelpers.ts').applyRules;
    for(const rules of [{status_is:['noua']},{status_is:['noua','releveu']},{status_is:['releveu']},{status_is:[]},{status_not:['releveu']}]){
      const view={id:'toate',rules},rows=await query(view),allRows=await member.collection('comenzi').getFullList({filter:archive.orderHistoryFilter(view,[],{archiveReady:true})}),ids=allRows.map(row=>row.id);
      assert.equal(ids.includes(survey.id),applyRules(survey,rules),'Server rows/count filters and client fallback agree for survey inclusion');
      assert.equal(ids.includes(active.id),applyRules(active,rules));
      const count=await member.collection('comenzi').getList(1,1,{filter:archive.orderHistoryFilter(view,[],{archiveReady:true}),fields:'id',requestKey:null});
      assert.equal(count.totalItems,rows.totalItems,'Tab counts use the same filter as their rows');
    }
    // Tipologia: serverul și navigatorul trebuie să aleagă aceleași rânduri, inclusiv pentru taburile salvate înainte de 1.7.
    const temporare=[];for(const [stare,rand] of [['preluata',{status:'cerere'}],['completata',{status:'cerere'}],['refuzata',{status:'anulata'}],['acceptata',{status:'noua',numar:'CMD-9'}]]){const q=await admin.collection('cereri').create({stare});temporare.push(await admin.collection('comenzi').create({titlu:'Cerere '+stare,...rand,cerere_ref:q.id}));}
    temporare.push(await admin.collection('comenzi').create({titlu:'Anulată',status:'anulata',numar:'CMD-10'}));
    const toate=await member.collection('comenzi').getFullList({expand:'cerere_ref'});
    for(const rules of [{tipologie_is:['cerere']},{tipologie_is:['comanda']},{tipologie_is:['releveu']},{tipologie_is:['comanda','cerere']},{tipologie_is:['cerere'],status_is:['cerere:completata']},{tipologie_is:['cerere','comanda'],status_is:['noua']},{tipologie_is:['releveu','comanda'],status_is:['noua']},{status_is:['cerere']},{status_is:['cerere','noua']},{status_is:['releveu','cerere:preluata']},{status_is:['cerere','cerere:refuzata']},{tipologie_is:['cerere'],status_is:['cerere:refuzata']},{tipologie_is:['comanda'],status_not:['noua']}]){
      const server=(await member.collection('comenzi').getFullList({filter:archive.orderHistoryFilter({id:'x',rules},[],{archiveReady:true})})).map(c=>c.id).sort(),aici=toate.filter(c=>applyRules(c,rules)).map(c=>c.id).sort();
      assert.deepEqual(server,aici,JSON.stringify(rules));assert(server.length,JSON.stringify(rules));
    }
    for(const c of temporare)await admin.collection('comenzi').delete(c.id);
    assert.equal(await archive.archiveOrders(member,[target.id],false,[]),1);
    const archived=await member.collection('comenzi').getOne(target.id);assert(archived.arhivata_la);assert.equal(archived.status,'livrat');assert.equal(archived.manual_path,target.manual_path);assert.equal(archived.livrata_la,target.livrata_la);
    assert.equal((await query()).totalItems,75);assert.equal((await query(history,{includeArchive:true,search:'Unique'})).totalItems,1);
    const archiveView={id:'arhiva',rules:{archive_only:true}};assert.equal((await query(archiveView,{search:'Unique'})).items[0].id,target.id);
    await archive.archiveOrders(member,[target.id],false,[]);assert.equal((await member.collection('comenzi').getOne(target.id)).arhivata_la,archived.arhivata_la);
    await archive.archiveOrders(member,[target.id],true,[]);assert.equal((await query(archiveView)).totalItems,0);
    await archive.archiveOrders(member,[target.id],false,[]);await member.collection('comenzi').update(target.id,{status:'noua'});
    const reopened=await member.collection('comenzi').getOne(target.id);assert.equal(reopened.arhivata_la,'');assert.equal(reopened.livrata_la,target.livrata_la);
    assert.equal((await member.collection('comenzi').getFullList({filter:archive.activeOrdersFilter([])})).length,3);
    await assert.rejects(archive.archiveOrders(member,[active.id],false,[]));assert.equal((await member.collection('comenzi').getOne(active.id)).arhivata_la,'');
    await member.collection('comenzi').update(target.id,{status:'livrat'});await archive.archiveOrders(member,[target.id],false,[]);
    await admin.collections.update(schema.id,{updateRule:null});await assert.rejects(archive.archiveOrders(member,[target.id],true,[]));
    assert.equal((await admin.collection('comenzi').getOne(target.id)).titlu,target.titlu);
  }finally{child.kill();}
});
