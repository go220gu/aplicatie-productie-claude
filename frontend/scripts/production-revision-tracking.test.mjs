import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const modelModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/productionTaskTargets.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{module:modelModule,exports:modelModule.exports});
const testModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/productionRevisionTracking.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{module: testModule,exports:testModule.exports,URL,FormData,Response,require:key=>{if(key==='./appFeatureRuntime')return {runtimeAppFeatureEnabled:()=>true,runtimeAppFeaturesReady:()=>true};if(key==='./appFeatures')return {APP_FEATURES_EVENT:'app-features-updated'};assert.equal(key,'./productionTaskTargets');return modelModule.exports}});
const {productionMutation,createProductionRevisionTracker}=testModule.exports;
const url='https://fixture.invalid/api/collections/comenzi/records/aaaaaaaaaaaaaaa';
test('Tracker filters progress, price fields and unrelated collections; handles FormData and creates/deletes',()=>{
 assert.equal(productionMutation(url,{method:'PATCH',body:{planificare_resurse:{CNC:{progress:50}}}}),null);
 assert.equal(productionMutation(url,{method:'PATCH',body:{valoare_totala:50}}),null);
 assert(productionMutation(url,{method:'PATCH',body:{manual_path:'X:/Files'}}));
 const form=new FormData();form.set('json_materiale','[]');form.set('articol_id','bbbbbbbbbbbbbbb');assert(productionMutation(url.replace('comenzi','estimari'),{method:'POST',body:form}));
 assert.equal(productionMutation(url,{method:'DELETE'}),null);assert(productionMutation(url.replace('comenzi','estimari'),{method:'DELETE'}));assert.equal(productionMutation(url,{method:'GET'}),null);
});
function fixture(saved={},token='ccccccccccccccc'){const events=[],calls=[];let actor='actor',fail=false,enabled=true;const storage={getItem:key=>saved[key]||null,setItem:(key,value)=>saved[key]=value,removeItem:key=>delete saved[key],key:i=>Object.keys(saved)[i]||null,get length(){return Object.keys(saved).length}};const tracker=createProductionRevisionTracker({actor:()=>actor,enabled:()=>enabled,storage,random:()=> 'bbbbbbbbbbbbbbb',emit:state=>events.push(state),request:async(path,body)=>{calls.push({path,body});if(fail)throw Error('fixture offline');return{token}}});return{tracker,calls,events,saved,setEnabled:value=>enabled=value,setFail:value=>fail=value,setActor:value=>actor=value}}
test('Successful saves finish asynchronously, failed database writes never notify',async()=>{const f=fixture(),options={method:'PATCH',body:{manual_path:'X:/new'}};await f.tracker.before(url,options);f.tracker.after(new Response('{}',{status:400}),{},options);assert.equal(f.calls.length,1);await f.tracker.before(url,options);f.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},options);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(f.calls.at(-1).path,'finish');assert.equal(f.tracker.pending(),0)});
test('Failed delivery persists IDs only and survives reload under the original user',async()=>{const f=fixture(),options={method:'PATCH',body:{descriere:'Secret details'}};await f.tracker.before(url,options);f.setFail(true);f.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},options);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(f.tracker.pending(),1);assert(!JSON.stringify(f.saved).includes('Secret details'));const g=fixture(f.saved);g.setActor('other');await g.tracker.retry();assert.equal(g.calls.length,0);g.setActor('actor');await g.tracker.retry();assert.equal(g.tracker.pending(),0);assert.equal(g.calls[0].path,'finish')});
test('Capture failure uses an explicit fallback after a successful save',async()=>{const f=fixture(),options={method:'PATCH',body:{manual_path:'X:/new'}};f.setFail(true);await f.tracker.before(url,options);f.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},options);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(f.tracker.pending(),1);f.setFail(false);await f.tracker.retry();assert.equal(f.calls.at(-1).path,'fallback');assert.equal(f.tracker.pending(),0)});

test('Detached windows keep independent outbox entries without overwriting each other',async()=>{const saved={},a=fixture(saved,'ccccccccccccccc'),b=fixture(saved,'ddddddddddddddd'),optionsA={method:'PATCH',body:{manual_path:'X:/one'}},optionsB={method:'PATCH',body:{manual_path:'X:/two'}};await a.tracker.before(url,optionsA);await b.tracker.before(url,optionsB);a.setFail(true);b.setFail(true);a.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},optionsA);b.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},optionsB);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(Object.keys(saved).length,2);assert.equal(a.tracker.pending(),2);a.setFail(false);await a.tracker.retry();assert.equal(Object.keys(saved).length,0);assert.equal(b.tracker.pending(),0)});

test('Free tasks skip progress, dates, problems and main-calendar text but capture saved specifications',async()=>{
 const f=fixture(),taskUrl=url.replace('comenzi','calendar_entries');
 const metadata={version:1,details:'Forex 5mm',serverPath:'X:/Files',plan:{status:'idle',progress:0,start:'2026-11-13'}};
 const record={id:'aaaaaaaaaaaaaaa',collectionName:'calendar_entries',group_id:'machine-task:bbbbbbbbbbbbbbb',text:'Display',notes:JSON.stringify(metadata)};
 f.tracker.after(new Response('{}'),{items:[record]},{});
 assert.equal(productionMutation(taskUrl,{method:'POST',body:{text:'New task'}}),null,'Creation is initial preparation, not a revision');
 assert.equal(productionMutation(taskUrl,{method:'DELETE'}),null,'Deletion is handled separately');
 const progress={method:'PATCH',body:{notes:JSON.stringify({...metadata,plan:{status:'running',progress:50,start:'2026-11-14',problem_active:true,problem_desc:'Problem'}})}};
 await f.tracker.before(taskUrl,progress);assert.equal(f.calls.length,0,'No preparation request on slider/start/problem/schedule');
 const changed={method:'PATCH',body:{notes:JSON.stringify({...metadata,details:'Forex 10mm'})}};
 await f.tracker.before(taskUrl,changed);assert.equal(f.calls[0].body.collection,'calendar_entries');
 f.setFail(true);f.tracker.after(new Response('{}'),record,changed);await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(f.tracker.pending(),1);assert(!JSON.stringify(f.saved).includes('Forex'),'Outbox never stores task descriptions');
 const normal=fixture();normal.tracker.after(new Response('{}'),{...record,group_id:'ordinary-calendar-group'},{});
 await normal.tracker.before(taskUrl,{method:'PATCH',body:{text:'Normal calendar note'}});assert.equal(normal.calls.length,0);
});

test('Converted task specification edits keep their own revision stream; operator progress is ignored',async()=>{
 const f=fixture(),id='bbbbbbbbbbbbbbb',key='CNC__task_'+id;
 const plan={source_task_id:id,source_task:{machineId:'ccccccccccccccc',title:'Original task',details:'Forex'},operator_details:'Cut carefully',status:'idle',progress:0};
 const order={id:'aaaaaaaaaaaaaaa',collectionName:'comenzi',manual_path:'X:/Files',path_nas_print:'',planificare_resurse:{[key]:plan}};
 f.tracker.after(new Response('{}'),order,{});
 await f.tracker.before(url,{method:'PATCH',body:{planificare_resurse:{[key]:{...plan,status:'finished',progress:100}}}});assert.equal(f.calls.length,0);
 const options={method:'PATCH',body:{planificare_resurse:{[key]:{...plan,operator_details:'Cut to 600mm'}}}};
 await f.tracker.before(url,options);assert.equal(f.calls.length,1);assert.equal(f.calls[0].body.collection,'calendar_entries');assert.equal(f.calls[0].body.id,id);
 const pathFixture=fixture();pathFixture.tracker.after(new Response('{}'),order,{});
 await pathFixture.tracker.before(url,{method:'PATCH',body:{manual_path:''}});
 assert.equal(pathFixture.calls.length,2,'Shared file edits capture both order and original task');
});

test('Disabled tracking pauses captures and preserves pending outbox entries until reactivation',async()=>{
 const f=fixture(),options={method:'PATCH',body:{manual_path:'X:/new'}};
 f.setEnabled(false);await f.tracker.before(url,options);assert.equal(f.calls.length,0);
 f.setEnabled(true);await f.tracker.before(url,options);assert.equal(f.calls.length,1);
 f.setEnabled(false);f.tracker.after(new Response('{}'),{id:'aaaaaaaaaaaaaaa'},options);
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(f.tracker.pending(),1);
 await f.tracker.retry();assert.equal(f.calls.length,1);
 f.setEnabled(true);await f.tracker.retry();assert.equal(f.tracker.pending(),0);assert.equal(f.calls.at(-1).path,'finish');
});
