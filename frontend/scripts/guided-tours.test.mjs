import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import {spawn,spawnSync} from 'node:child_process';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import PocketBase from 'pocketbase';
const root=path.resolve(import.meta.dirname,'../..');

test('every field tour uses registered, page-scoped anchors and independent progress',()=>{
  const load=loader(),model=load('lib/guidedTours.ts'),{fieldTours}=load('lib/fieldTours.ts');
  const pages={
    hall:['app/hala/page','components/SurveyLauncher'],
    hallProjects:['app/hala/proiecte/page','components/HalaDepartmentActions'],
    hallOrder:['app/hala/proiecte/[id]/page','components/HalaShell','components/HalaComandaDetaliiExpand'],
    hallClock:['app/hala/pontaj/page','components/PontajClockCard'],
    surveys:['components/SurveyJobsWorkspace'],surveyJob:['components/SurveyJobsWorkspace','components/SurveyJobOverview'],
    surveyForm:['components/SurveyJobForm','components/SurveyAddress','components/SurveyReferencesInput'],
    surveyPhoto:['components/SurveyPhotoMode'],surveyArchive:['app/relevee/arhiva/page'],
  };
  const keys=new Set();
  for(const [id,files] of Object.entries(pages)){
    const source=files.map(file=>fs.readFileSync(path.join(root,'frontend',file+'.tsx'),'utf8')).join('\n');
    const tour=fieldTours[id];
    assert.equal(model.tutorialId(tour.id),id);
    assert.equal(tour.version,model.TUTORIAL_VERSIONS[id]);
    keys.add(model.tutorialStorageKey('alice',id));
    assert.ok(tour.steps.length>=5);
    assert.equal(tour.steps.length,new Set(tour.steps.map(step=>step.id)).size);
    for(const step of tour.steps){
      assert.ok(step.description.length>30);
      assert.equal(step.selectors[0],'[data-guide="'+id+'"] [data-tour="'+step.id+'"]');
      assert.ok(source.includes('data-tour="'+step.id+'"')||source.includes('data-tour={canEdit ? "'+step.id+'"')||source.includes("anchor:'"+step.id+"'"),id+'/'+step.id);
    }
  }
  assert.equal(keys.size,Object.keys(pages).length);
});
test('calendar explains delivery and native drag only to editors',()=>{
  const model=loader()('lib/guidedTours.ts');
  const steps=readOnly=>model.calendarTour({readOnly,searchShortcut:''}).steps;
  assert.ok(steps(false).find(s=>s.id==='transfer').description.includes('Alt'));
  assert.ok(steps(false).find(s=>s.id==='delivery').description.includes('Livrate'));
  assert.ok(!steps(true).some(s=>['transfer','delivery'].includes(s.id)));
});
function loader(overrides={},globals={}){
  const cache=new Map();
  function load(relative){
    const file=path.join(root,'frontend',relative);if(cache.has(file))return cache.get(file).exports;
    const compiled={exports:{}};cache.set(file,compiled);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module:compiled,exports:compiled.exports,require:name=>{
      if(name in overrides)return overrides[name];if(name==='node:crypto')return crypto;if(name==='pocketbase')return PocketBase;
      return load((name.startsWith('@/')?name.slice(2):path.relative(path.join(root,'frontend'),path.resolve(path.dirname(file),name)))+'.ts');
    },console,Buffer,Request,Response,URL,AbortController,AbortSignal,setTimeout,clearTimeout,...globals});
    return compiled.exports;
  }
  return load;
}
const plain=value=>JSON.parse(JSON.stringify(value));

test('calendar tutorial content and geometry handle narrow screens, large targets and renamed shortcuts',()=>{
  const model=loader()('lib/guidedTours.ts');
  const tour=model.calendarTour({readOnly:true,searchShortcut:'Ctrl+K'});
  assert(tour.steps.some(s=>s.tip?.includes('Ctrl+K')));
  assert(tour.steps.find(s=>s.id==='grid').description.includes('consultare'));
  assert.equal(new Set(tour.steps.map(s=>s.id)).size,tour.steps.length);
  assert.throws(()=>model.tutorialId('__proto__'));assert.throws(()=>model.tutorialId('unknown'));
  assert.notEqual(model.tutorialStorageKey('alice','calendar'),model.tutorialStorageKey('bob','calendar'));
  assert.deepEqual(plain(model.normalizeTutorialProgress({completed:true})),{completed:true,dismissed:true});
  for(const viewport of [{width:320,height:640},{width:390,height:844},{width:844,height:320},{width:1440,height:900}]){
    for(const target of [{x:12,y:12,width:40,height:30},{x:0,y:100,width:viewport.width,height:viewport.height-110},{x:viewport.width-50,y:viewport.height-50,width:40,height:30}]){
      const card=model.placeTourCard(target,viewport,{width:360,height:300});
      assert(card.x>=12&&card.y>=12);assert(card.x+card.width<=viewport.width-12);assert(card.y+card.height<=viewport.height-12);
      const arrow=model.tourArrow(target,card);assert(!arrow.includes('NaN')&&!arrow.includes('Infinity'));
    }
  }
});

test('orders guide scopes targets to its workspace and adapts to permissions and layout',()=>{
  const model=loader()('lib/guidedTours.ts');
  const options={embedded:false,readOnly:false,canOpenContext:true,articlePreview:true,history:false,filtersHidden:false,canSchedule:true,searchShortcut:'Ctrl+K'};
  const full=model.ordersTour(options),embedded=model.ordersTour({...options,embedded:true});
  assert.equal(full.id,'orders');assert.equal(model.tutorialId('orders'),'orders');
  assert(!full.steps.some(step=>step.id==='schedule'));
  assert(embedded.steps.some(step=>step.id==='schedule'));
  for(const [tour,scope] of [[full,'page'],[embedded,'calendar']]){
    assert.equal(new Set(tour.steps.map(step=>step.id)).size,tour.steps.length);
    for(const step of tour.steps)for(const selector of step.selectors)assert(selector.startsWith(`[data-orders-workspace="${scope}"] `));
  }
  const restricted=model.ordersTour({...options,embedded:true,readOnly:true,canOpenContext:false,articlePreview:false,canSchedule:false,filtersHidden:true,history:true});
  assert(!restricted.steps.some(step=>step.id==='schedule'));
  assert(!restricted.steps.find(step=>step.id==='row').tip);
  assert(!restricted.steps.find(step=>step.id==='row').description.includes('Click dreapta'));
  assert(restricted.steps.find(step=>step.id==='filters-toggle').tip);
  assert(full.steps.find(step=>step.id==='search').tip.includes('Ctrl+K'));
  assert.notEqual(model.tutorialStorageKey('alice','calendar'),model.tutorialStorageKey('alice','orders'));
});

test('order sheet guide adapts creation, survey and read-only actions without requiring a tab change',()=>{
  const model=loader()('lib/guidedTours.ts');
  const options={newOrder:false,readOnly:false,surveyOrder:false};
  const tour=model.orderSheetTour(options),fresh=model.orderSheetTour({...options,newOrder:true}),view=model.orderSheetTour({...options,readOnly:true}),survey=model.orderSheetTour({...options,surveyOrder:true});
  assert.equal(model.tutorialId(tour.id),'orderSheet');
  assert.equal(new Set(tour.steps.map(step=>step.id)).size,tour.steps.length);
  for(const step of tour.steps)for(const selector of step.selectors)assert(selector.startsWith('[data-order-sheet] '));
  assert(tour.steps.some(step=>step.id==='save'));assert(tour.steps.some(step=>step.id==='pdf'));
  assert(!fresh.steps.some(step=>['pdf','discussion','references'].includes(step.id)));
  assert(fresh.steps.find(step=>step.id==='estimates').description.includes('Salveaz'));
  assert(!view.steps.some(step=>['save','preset'].includes(step.id)));
  assert(view.steps.find(step=>step.id==='identity').description.includes('consultare'));
  assert(!survey.steps.some(step=>['articles','estimates','logistics'].includes(step.id)));
  assert(tour.steps.find(step=>step.id==='sections').tip.includes('alege tabul'));
  assert.notEqual(model.tutorialStorageKey('alice','orders'),model.tutorialStorageKey('alice','orderSheet'));
});

test('procurement guide scopes material steps to the expanded order and adapts to features and rights',()=>{
  const model=loader()('lib/guidedTours.ts');
  const options={readOnly:false,expanded:false,orderedEnabled:true,receiptsEnabled:true,canOpenContext:true};
  const closed=model.procurementTour(options),open=model.procurementTour({...options,expanded:true}),view=model.procurementTour({...options,expanded:true,readOnly:true}),disabled=model.procurementTour({...options,orderedEnabled:false,receiptsEnabled:false});
  assert.equal(model.tutorialId(closed.id),'procurement');
  assert.equal(new Set(open.steps.map(step=>step.id)).size,open.steps.length);
  for(const step of open.steps)for(const selector of step.selectors)assert(selector.startsWith('[data-procurement-page] '));
  const editorIds=['attachments','prices','add','material','material-status','row-notes','draft','save'];
  assert(!closed.steps.some(step=>editorIds.includes(step.id)));
  for(const id of editorIds){const step=open.steps.find(step=>step.id===id);assert(step);assert(step.selectors.every(selector=>selector.includes('[data-procurement-expanded="true"]')));}
  assert(!view.steps.some(step=>['flow','order-notes','add','row-notes','draft','save'].includes(step.id)));
  assert(!disabled.steps.some(step=>step.id==='ordered'));
  assert(open.steps.find(step=>step.id==='material-status').tip.includes('Recep'));
  assert.notEqual(model.tutorialStorageKey('alice','procurement'),model.tutorialStorageKey('alice','orders'));
});

test('ordered materials guide follows receipt/invoice rights and ignored mode',()=>{
  const model=loader()('lib/guidedTours.ts');
  const options={canReceive:true,canInvoice:true,showIgnored:false};
  const full=model.orderedMaterialsTour(options),read=model.orderedMaterialsTour({...options,canReceive:false,canInvoice:false}),ignored=model.orderedMaterialsTour({...options,showIgnored:true});
  assert.equal(model.tutorialId(full.id),'orderedMaterials');
  assert.equal(new Set(full.steps.map(step=>step.id)).size,full.steps.length);
  for(const step of full.steps)for(const selector of step.selectors)assert(selector.startsWith('[data-ordered-materials-tour-root] '));
  assert(!read.steps.some(step=>['receive','partial','return','selection','invoice-actions'].includes(step.id)));
  assert(read.steps.some(step=>step.id==='history'));
  assert(!ignored.steps.some(step=>['receive','partial','return'].includes(step.id)));
  assert(full.steps.find(step=>step.id==='receive').description.includes('direct'));
  assert(full.steps.find(step=>step.id==='history').tip.includes('strânse'));
  assert.notEqual(model.tutorialStorageKey('alice','procurement'),model.tutorialStorageKey('alice','orderedMaterials'));
});

test('warehouse guide respects read-only rights and keeps material steps within the active editor',()=>{
  const model=loader()('lib/guidedTours.ts');
  const full=model.warehouseTour({readOnly:false,editing:false}),edit=model.warehouseTour({readOnly:false,editing:true}),read=model.warehouseTour({readOnly:true,editing:false});
  assert.equal(model.tutorialId(full.id),'warehouse');
  assert.equal(new Set(full.steps.map(step=>step.id)).size,full.steps.length);
  for(const step of full.steps)for(const selector of step.selectors)assert(selector.startsWith('[data-warehouse-tour-root] '));
  assert(!read.steps.some(step=>['create','batch','bulk','update','save-state'].includes(step.id)));
  assert(read.steps.some(step=>step.id==='inventory'));
  for(const id of ['card','stock','reservations','actions','sections','data','formats','history','update'])assert(edit.steps.find(step=>step.id===id).selectors.every(selector=>selector.includes('#warehouse-active-editor [data-material-id]')));
  assert(full.steps.find(step=>step.id==='stock').description.includes('stocul final'));
  assert(full.steps.find(step=>step.id==='batch').description.includes('stoc zero'));
  assert.notEqual(model.tutorialStorageKey('alice','warehouse'),model.tutorialStorageKey('alice','orderedMaterials'));
});

test('operator guide explains locked machines, selected tasks and optional milestones/dependencies',()=>{
  const model=loader()('lib/guidedTours.ts');
  const options={machineLocked:false,hasMachine:true,dependenciesEnabled:true,milestonesEnabled:true};
  const full=model.operatorTour(options),locked=model.operatorTour({...options,machineLocked:true}),empty=model.operatorTour({...options,hasMachine:false}),simple=model.operatorTour({...options,dependenciesEnabled:false,milestonesEnabled:false});
  assert.equal(model.tutorialId(full.id),'operator');
  assert.equal(new Set(full.steps.map(step=>step.id)).size,full.steps.length);
  for(const step of full.steps)for(const selector of step.selectors)assert(selector.startsWith('[data-operator-tour-root] '));
  assert(locked.steps.find(step=>step.id==='machine').description.includes('selectat automat'));
  assert(!empty.steps.some(step=>['chat','card','progress','finish','problem','completed'].includes(step.id)));
  assert(!simple.steps.some(step=>step.id==='dependencies'));
  assert(!simple.steps.find(step=>step.id==='progress').description.includes('repere'));
  assert(full.steps.find(step=>step.id==='progress').tip.includes('nu înlocuiește'));
  assert(full.steps.find(step=>step.id==='progress').selectors.every(selector=>selector.includes('[data-tour="operator-pending"]')));
  assert.notEqual(model.tutorialStorageKey('alice','operator'),model.tutorialStorageKey('alice','warehouse'));
});

test('modal tutorial exception allows only the exact parent and preserves other dialog priority',()=>{
  const element=()=>({getClientRects:()=>[{}],contains(other){return this===other;},hidden:false});
  const parent=element(),own=element(),child=element();let dialogs=[parent,own];
  const {hasOtherTourDialog}=loader({}, {document:{querySelectorAll:()=>dialogs},getComputedStyle:node=>({visibility:node.hidden?'hidden':'visible'})})('lib/guidedTourDom.ts');
  assert.equal(hasOtherTourDialog(own),true,'Normal guides remain blocked by existing modals');
  assert.equal(hasOtherTourDialog(own,parent),false);
  dialogs=[parent,own,child];assert.equal(hasOtherTourDialog(own,parent),true,'Child and unrelated dialogs still interrupt');
  child.hidden=true;assert.equal(hasOtherTourDialog(own,parent),false);
});

test('tutorial preference requests are cached, scoped to the current account and repair pending local completion',async()=>{
  const stored=new Map(),storage={getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)};
  const pb={authStore:{record:{id:'alice'},token:'fixture'}},calls=[];
  const load=loader({'./pocketbase':{__esModule:true,default:pb}},{localStorage:storage,fetch:async(url,options)=>{calls.push({url,method:options.method,body:options.body});return Response.json(options.method==='POST'?{dismissed:true,completed:JSON.parse(options.body).action==='complete'}:{dismissed:false,completed:false});}});
  const client=load('lib/guidedToursClient.ts'),model=load('lib/guidedTours.ts');
  await Promise.all([client.requestTutorialProgress('alice','calendar'),client.requestTutorialProgress('alice','calendar')]);assert.equal(calls.length,1);
  await client.requestTutorialProgress('alice','calendar','complete');await client.requestTutorialProgress('alice','calendar');assert.equal(calls.length,2);
  assert(!calls.some(c=>c.body?.includes('alice')),'The server derives ownership from authentication');
  pb.authStore.record={id:'bob'};await client.requestTutorialProgress('bob','calendar');assert.equal(calls.length,3);
  assert.equal(client.localTutorialProgress('bob','calendar').completed,false);assert.equal(client.localTutorialProgress('alice','calendar').completed,true);
  await assert.rejects(client.requestTutorialProgress('alice','calendar','dismiss'),/Sesiunea/);
  stored.set(model.tutorialStorageKey('carol','calendar'),JSON.stringify({completed:true,dismissed:true}));pb.authStore.record={id:'carol'};
  assert.equal((await client.requestTutorialProgress('carol','calendar')).completed,true);assert.equal(calls.at(-1).method,'POST');assert.equal(JSON.parse(calls.at(-1).body).action,'complete');
  const count=calls.length;await new Promise(resolve=>setTimeout(resolve,35));assert.equal(calls.length,count,'No polling or background timer calls');
});

test('tutorial state is immutable, cross-device, private per user and respects global disabling (isolated PocketBase)',async()=>{
  const directory=path.join(root,'Test_Output',`guided-tours-${Date.now()}`);fs.mkdirSync(directory,{recursive:true});
  const binary=path.join(root,'Test_Output/pocketbase-0.40.6/pocketbase.exe'),args=['--dir',path.join(directory,'pb_data'),'--hooksDir',path.join(directory,'no_hooks')],password='Fixture-Tutorial-Only-8293!';
  assert.equal(spawnSync(binary,['superuser','upsert','fixture@example.invalid',password,...args],{windowsHide:true}).status,0);
  const child=spawn(binary,['serve','--http=127.0.0.1:8293',...args],{windowsHide:true,stdio:'ignore'}),admin=new PocketBase('http://127.0.0.1:8293');admin.autoCancellation(false);
  try{
    for(let i=0;i<60;i++){try{await admin.health.check();break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
    await admin.collection('_superusers').authWithPassword('fixture@example.invalid',password);
    await admin.collections.import(JSON.parse(fs.readFileSync(path.join(root,'pocketbase/workflow-issues/repair-commits.json'),'utf8')),false);
    const alice=await admin.collection('users').create({email:'alice@example.invalid',password,passwordConfirm:password}),bob=await admin.collection('users').create({email:'bob@example.invalid',password,passwordConfirm:password});
    const load=loader({'./workflowIssuesHttp':{workflowServerAccess:{}}});
    const {GuidedToursService}=load('lib/server/guidedToursService.ts'),service=new GuidedToursService(admin);
    assert.deepEqual(plain(await service.read(alice,'calendar')),{dismissed:false,completed:false});
    await Promise.all([service.save(alice,{tour:'calendar',action:'dismiss'}),service.save(alice,{tour:'calendar',action:'complete'})]);
    await service.save(alice,{tour:'calendar',action:'dismiss'});
    assert.deepEqual(plain(await new GuidedToursService(admin).read(alice,'calendar')),{dismissed:true,completed:true});
    assert.deepEqual(plain(await service.read(bob,'calendar')),{dismissed:false,completed:false});
    assert.equal((await admin.collection('workflow_issue_commits').getFullList()).length,2,'Retries never duplicate records or downgrade completion');
    assert.deepEqual(plain(await service.read(alice,'orders')),{dismissed:false,completed:false});
    await service.save(alice,{tour:'orders',action:'dismiss'});
    assert.deepEqual(plain(await service.read(alice,'orders')),{dismissed:true,completed:false});
    assert.equal((await service.read(alice,'calendar')).completed,true,'Guides retain independent progress');
    assert.equal((await service.read(bob,'orders')).dismissed,false);
    await service.save(alice,{tour:'orderSheet',action:'complete'});
    assert.equal((await service.read(alice,'orderSheet')).completed,true);
    assert.equal((await service.read(alice,'orders')).completed,false);
    assert.equal((await service.read(bob,'orderSheet')).completed,false);
    await service.save(alice,{tour:'procurement',action:'complete'});
    assert.equal((await service.read(alice,'procurement')).completed,true);
    assert.equal((await service.read(bob,'procurement')).completed,false);
    await service.save(alice,{tour:'orderedMaterials',action:'complete'});
    assert.equal((await service.read(alice,'orderedMaterials')).completed,true);
    assert.equal((await service.read(bob,'orderedMaterials')).completed,false);
    await service.save(alice,{tour:'warehouse',action:'complete'});
    assert.equal((await service.read(alice,'warehouse')).completed,true);
    assert.equal((await service.read(bob,'warehouse')).completed,false);
    for(const tour of Object.keys(loader()('lib/fieldTours.ts').fieldTours)){
      assert.equal((await service.read(alice,tour)).completed,false);
      await service.save(alice,{tour,action:'complete'});
      assert.equal((await service.read(alice,tour)).completed,true);
      assert.equal((await service.read(bob,tour)).completed,false);
    }
    await service.save(alice,{tour:'operator',action:'complete'});
    assert.equal((await service.read(alice,'operator')).completed,true);
    assert.equal((await service.read(bob,'operator')).completed,false);
    for(const body of [{tour:'calendar',action:'reset'},{tour:'other',action:'complete'},{tour:'calendar',action:'complete',userId:bob.id}])await assert.rejects(service.save(alice,body),e=>e.status===400);
    const {WorkflowIssueError}=load('lib/server/workflowIssuesService.ts');
    let authenticated=0;
    const {createGuidedToursHandlers}=load('lib/server/guidedToursHttp.ts');
    const handlers=createGuidedToursHandlers({authenticate:async request=>{authenticated++;const user=request.headers.get('authorization');if(!user)throw new WorkflowIssueError('Authentication required',401);return user==='bob'?bob:alice;},administrator:async()=>admin,readBody:request=>request.json()});
    const request=(method='GET',user='alice',body,origin)=>new Request('https://app.example/api/guided-tours?tour=calendar',{method,headers:{...(user?{authorization:user}:{}),...(origin?{origin}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    assert.equal((await handlers.GET(request('GET',''))).status,401);
    const before=authenticated;assert.equal((await handlers.POST(request('POST','alice',{tour:'calendar',action:'dismiss'},'https://evil.example'))).status,403);assert.equal(authenticated,before);
    const response=await handlers.GET(request('GET','bob'));assert.deepEqual(await response.json(),{dismissed:false,completed:false});assert.equal(response.headers.get('cache-control'),'no-store');
    const marker=crypto.createHash('sha256').update('app-features:state').digest('hex').slice(0,15);
    await admin.collection('workflow_issue_commits').create({id:marker,kind:'cursor',cursor:{flags:{guidedTutorials:false}}});
    assert.equal((await handlers.POST(request('POST','bob',{tour:'calendar',action:'complete'}))).status,403);
    assert.equal((await service.read(bob,'calendar')).completed,false);
    console.log('Isolated tutorial storage and HTTP checks passed. Artifact:',directory);
  }finally{child.kill();}
});
