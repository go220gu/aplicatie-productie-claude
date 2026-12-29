import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(file,overrides={}){const url=new URL(file,import.meta.url),mod={exports:{}};new Function('exports','module','require',ts.transpileModule(fs.readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(mod.exports,mod,name=>{if(name in overrides)return overrides[name];if(name.startsWith('@/')||name.startsWith('.')){const base=name.startsWith('@/')?new URL('../'+name.slice(2),import.meta.url):new URL(name,url);const resolved=['.ts','.tsx'].map(ext=>new URL(base.href+ext)).find(f=>fs.existsSync(f));return load(resolved.href,overrides);}return require(name);});return mod.exports;}
const model=load('../lib/surveyJobs.ts'),jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
function nodes(tree,match){if(!tree||typeof tree!=='object')return [];return [...(match(tree)?[tree]:[]),...[tree.props?.children].flat(Infinity).flatMap(c=>nodes(c,match))];}

test('photo gestures distinguish swipe, pinch, pan, tap and cancelled or disabled gestures',()=>{
  const states=[],refs=[],swipes=[];let si=0,ri=0,enabled=true;
  const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],value=>states[i]=value];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial})};
  const {useSurveyPhotoGestures: runGestures}=load('../hooks/useSurveyPhotoGestures.ts',{react});
  let hook;const render=()=>{si=ri=0;hook=runGestures({enabled,width:1000,height:1000,onSwipe:direction=>swipes.push(direction)});};render();
  const element={getScreenCTM:()=>({a:hook.view.zoom,b:0,inverse:()=>({})}),createSVGPoint:()=>({x:0,y:0,matrixTransform(){return {x:this.x/hook.view.zoom+(hook.view.cx-.5/hook.view.zoom)*1000,y:this.y/hook.view.zoom+(hook.view.cy-.5/hook.view.zoom)*1000};}}),setPointerCapture:()=>{}};
  const event=(id,x,y)=>({pointerId:id,clientX:x,clientY:y,pointerType:'touch',currentTarget:element,preventDefault:()=>{}});
  const send=(handler,id,x,y)=>{hook.handlers[handler](event(id,x,y));render();};
  send('onPointerDownCapture',1,800,500);send('onPointerMoveCapture',1,600,510);send('onPointerUpCapture',1,600,510);assert.deepEqual(swipes,[1]);
  let blocked=0;hook.handlers.onClickCapture({preventDefault:()=>{},stopPropagation:()=>blocked++});assert.equal(blocked,1,'Swiping across a label does not open its editor');
  send('onPointerDownCapture',1,400,500);send('onPointerDownCapture',2,600,500);send('onPointerMoveCapture',2,620,500);
  hook.handlers.onLostPointerCapture({...event(2,620,500),target:{tagName:'image'}});render();
  send('onPointerMoveCapture',2,800,500);assert.equal(hook.view.zoom,2);assert.equal(hook.view.cx,.45,'Pinch zoom keeps tracking after implicit capture transfers from image to SVG');
  send('onPointerUpCapture',2,800,500);send('onPointerMoveCapture',1,300,500);send('onPointerUpCapture',1,300,500);assert.equal(hook.view.zoom,2);assert.deepEqual(swipes,[1],'Finishing a pinch never becomes a photo swipe');
  send('onPointerDownCapture',1,500,500);send('onPointerMoveCapture',1,2500,500);send('onPointerUpCapture',1,2500,500);assert.equal(hook.view.cx,.25,'Pan is clamped to image bounds');assert.deepEqual(swipes,[1]);
  hook.setZoom(20);render();assert.equal(hook.view.zoom,6);hook.reset();render();assert.deepEqual(hook.view,{zoom:1,cx:.5,cy:.5});
  send('onPointerDownCapture',1,600,500);send('onPointerMoveCapture',1,400,500);send('onPointerCancelCapture',1,400,500);send('onPointerUpCapture',1,400,500);assert.deepEqual(swipes,[1],'Cancelled swipes never navigate');
  send('onPointerDownCapture',1,500,500);send('onPointerUpCapture',1,500,500);blocked=0;hook.handlers.onClickCapture({preventDefault:()=>{},stopPropagation:()=>blocked++});assert.equal(blocked,0,'A normal tap still edits a measurement');
  send('onPointerDownCapture',1,800,500);send('onPointerMoveCapture',1,780,500);
  hook.handlers.onLostPointerCapture({...event(1,780,500),target:{tagName:'image'}});render();
  send('onPointerMoveCapture',1,600,500);send('onPointerUpCapture',1,600,500);assert.deepEqual(swipes,[1,1],'Bubbling capture loss on a child does not cancel a swipe');
  send('onPointerDownCapture',1,800,500);send('onPointerMoveCapture',1,780,500);
  hook.handlers.onLostPointerCapture({...event(1,780,500),target:element});render();
  send('onPointerMoveCapture',1,600,500);send('onPointerUpCapture',1,600,500);assert.deepEqual(swipes,[1,1],'A genuine loss on the SVG cancels the gesture');
  enabled=false;render();send('onPointerDownCapture',1,800,500);send('onPointerMoveCapture',1,400,500);send('onPointerUpCapture',1,400,500);assert.deepEqual(swipes,[1,1],'Dimension placement keeps control of touch input');
});

test('search suggestions support asynchronous results, arrows, Enter, Escape and scrolling without submitting',()=>{
  const states=[],refs=[],effects=[];let si=0,ri=0,selected='',scrolled=0,prevented=0,stopped=0;
  const react={useId:()=> 'search-test',useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>states[i]=v];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial}),useEffect:fn=>effects.push(fn)};
  const {default:Input}=load('../components/SearchSuggestionInput.tsx',{react,'react/jsx-runtime':jsx});
  let options=[],tree;
  const render=()=>{si=ri=0;effects.length=0;tree=Input({label:'Client',value:'client',options,onChange:()=>{},onSelect:id=>selected=id});refs[0].current={querySelector:()=>({scrollIntoView:opts=>{assert.equal(opts.block,'nearest');scrolled++;}})};effects.forEach(fn=>fn());return tree;};
  const input=()=>nodes(tree,n=>n.type==='input')[0];
  const key=name=>{input().props.onKeyDown({key:name,nativeEvent:{isComposing:false},preventDefault:()=>prevented++,stopPropagation:()=>stopped++});render();};
  render();input().props.onFocus();render();key('Enter');assert.equal(selected,'');
  options=Array.from({length:20},(_,i)=>({id:`id${i}`,label:`Client ${i}`}));render();assert.equal(input().props['aria-expanded'],true);
  for(let i=0;i<17;i++)key('ArrowDown');assert(input().props['aria-activedescendant'].endsWith('-id17'));assert(scrolled>0);
  key('ArrowUp');key('Enter');assert.equal(selected,'id16');assert.equal(input().props['aria-expanded'],false);
  key('ArrowUp');assert(input().props['aria-activedescendant'].endsWith('-id19'));
  key('Escape');assert.equal(input().props['aria-expanded'],false);assert.equal(prevented,stopped);
  input().props.onFocus();render();input().props.onBlur();render();assert.equal(input().props['aria-expanded'],false);
});

test('machine and people tag searches select the canonical database name instead of typed fragments',()=>{
  for(const category of ['utilaj','persoana']){
    let si=0,selection;
    const tag={id:'tag1',nume:category==='utilaj'?'CNC':'Denis Popescu',tip:category};
    const states=['n',[tag]],react={useState:initial=>{const i=si++;return [states[i]??initial,v=>states[i]=v];},useEffect:()=>{}};
    const Search=()=>null;
    const {default:Tags}=load('../components/SmartTagInput.tsx',{react,'react/jsx-runtime':jsx,'@/lib/pocketbase':{},'./SearchSuggestionInput':{default:Search,__esModule:true}});
    si=0;const tree=Tags({category,value:[],onChange:v=>selection=v,tagsPosition:'below'});
    const search=nodes(tree,n=>n.type===Search)[0];assert.equal(search.props.options.length,1);
    search.props.onSelect('tag1');assert.deepEqual(selection,[tag.nume]);assert.equal(states[0],'');
  }
});

test('clipboard reference images append to existing files and text paste stays native',()=>{
  const react={useRef:()=>({current:null}),useEffect:()=>{}};
  const {default:Input,clipboardImages}=load('../components/SurveyReferencesInput.tsx',{react,'react/jsx-runtime':jsx});
  const old=new File(['old'],'old.png',{type:'image/png'}),image=new File(['image'],'capture.png',{type:'image/png'});
  let next,prevented=0;
  const tree=Input({files:[old],onChange:files=>next=files});
  const zone=nodes(tree,n=>n.props.onPaste)[0];
  zone.props.onPaste({clipboardData:{items:[{kind:'string',type:'text/plain'},{kind:'file',type:'image/png',getAsFile:()=>image}],files:[image]},preventDefault:()=>prevented++});
  assert.deepEqual(next,[old,image]);assert.equal(prevented,1);
  assert.deepEqual(clipboardImages({items:[],files:[image]}),[image]);
  zone.props.onPaste({clipboardData:{items:[{kind:'string',type:'text/plain'}],files:[]},preventDefault:()=>prevented++});
  assert.equal(prevented,1);
  const locked=Input({files:[old,image],onChange:files=>next=files,lockedCount:1});
  const removes=nodes(locked,n=>n.type==='button'&&n.props['aria-label']);
  assert.equal(removes[0].props.disabled,true);removes[1].props.onClick();assert.deepEqual(next,[old]);
});

test('creating a survey from calendar or orders closes the form without navigation',()=>{
  const states=[];let index=0;
  const react={useEffect:()=>{},useState:initial=>{const i=index++;if(!(i in states))states[i]=initial;return [states[i],value=>states[i]=value];}};
  const Form=()=>null;
  const {default:Actions}=load('../components/CalendarCreateActions.tsx',{react,'react/jsx-runtime':jsx,'next/link':{default:'link',__esModule:true},'@/hooks/usePermissions':{usePermissions:()=>({can:()=> 'edit',loading:false})},'@/lib/surveyJobsClient':{},'./SurveyJobForm':{default:Form,__esModule:true}});
  const render=()=>{index=0;return Actions();};
  render();states[0]=true;
  nodes(render(),n=>n.type==='button')[0].props.onClick();
  const form=nodes(render(),n=>n.type===Form)[0];assert(form);
  form.props.onSaved({id:'rv2abcdef123456'});assert.equal(nodes(render(),n=>n.type===Form).length,0);
});
test('photo mode performs two touch points → name → measurement → autosave → idle, with edit and undo',async()=>{
  const states=[],refs=[],navigations=[];let si=0,ri=0,closed=0,more=0,saves=0,failSave=false;
  const react={useState:initial=>{const index=si++;if(!(index in states))states[index]=initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];},useRef:initial=>refs[ri++]|| (refs[ri-1]={current:initial}),useEffect:()=>{}};
  const {default:Mode,SURVEY_TOUCH_CURSOR_OFFSET,SurveyPrecisionLoupe}=load('../components/SurveyPhotoMode.tsx',{react,'react/jsx-runtime':jsx,'@/lib/surveyJobs':model,'@/lib/surveyJobsClient':{}});
  let photo={id:'photo1234567890',project:'rv2abcdef123456',revision:1,data:{version:2,dimensions:[]}};
  const render=()=>{si=ri=0;return Mode({job:photo.project,photo,photoIndex:0,photoCount:2,onNavigate:direction=>navigations.push(direction),onSave:async (dimensions,title)=>{if(failSave)throw Error('Network failed');saves++;photo={...photo,revision:photo.revision+1,data:{...photo.data,dimensions,...(title===undefined?{}:{title})}};},onMore:()=>more++,onDone:()=>closed++});};
  let tree=render();states[0]='blob:local-test';tree=render();
  const button=label=>nodes(tree,n=>n.type==='button'&&n.props['aria-label']===label)[0];
  button('Adaugă dimensiune').props.onClick();tree=render();
  const matrix={inverse:()=>({})},element={getScreenCTM:()=>matrix,createSVGPoint:()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}}),setPointerCapture:()=>{}};refs[0].current=element;
  function point(x,y){const svg=nodes(tree,n=>n.type==='svg'&&n.props['aria-label']==='Fotografie cotată')[0],event={clientX:x,clientY:y+SURVEY_TOUCH_CURSOR_OFFSET,pointerType:'touch',pointerId:1,currentTarget:element,preventDefault:()=>{}};svg.props.onPointerDown(event);tree=render();assert(nodes(tree,n=>n.type===SurveyPrecisionLoupe).length===1,'Live loupe appears during positioning');svg.props.onPointerUp(event);tree=render();assert(nodes(tree,n=>n.type===SurveyPrecisionLoupe).length===0,'Loupe disappears on release');}
  const fisa=()=>nodes(tree,n=>n.props?.litera&&n.props.onSave)[0]?.props,salveaza=async v=>{fisa().onSave(v);await new Promise(r=>setImmediate(r));tree=render();};
  point(100,200);assert.equal(states[3].length,1);point(700,200);assert.equal(states[2],'cota');assert.equal(fisa().litera,'A');assert.equal(fisa().onDelete,undefined);
  await salveaza({value:2300,name:'Lățime perete',notes:''});
  assert.equal(SURVEY_TOUCH_CURSOR_OFFSET,96);assert.equal(saves,1);assert.equal(photo.data.dimensions[0].value,2300);assert.equal(photo.data.dimensions[0].letter,'A');assert.equal(photo.data.dimensions[0].a.y,.2,'Precision cursor offset is applied in screen pixels');assert.equal(states[2],'idle');
  const apasa=()=>{nodes(tree,n=>n.props?.dimensions&&n.props.onEdit)[0].props.onEdit(photo.data.dimensions[0]);tree=render();};
  assert.equal(button('Poziționează cota'),undefined);apasa();assert.equal(states[2],'idle','Apăsarea literei nu deschide formularul');assert(button('Poziționează cota')&&button('Reglează punctele'));assert.equal(button('Salvează titlul fotografiei')||nodes(tree,n=>n.props?.['aria-label']==='Titlul fotografiei')[0],undefined,'sus rămân numai acțiunile cotei');assert(nodes(tree,n=>n.props?.['aria-label']==='Legenda cotelor').length,'legenda se deschide singură');
  apasa();assert.equal(nodes(tree,n=>n.props?.['aria-label']==='Legenda cotelor').length,0,'a doua apăsare deselectează și închide legenda deschisă automat');apasa();
  button('Editează cota A').props.onClick({stopPropagation:()=>{}});tree=render();assert.equal(fisa().cota.value,2300);fisa().onClose();tree=render();assert.equal(states[2],'idle');assert.equal(saves,1,'Renunță nu salvează');
  button('Editează cota A').props.onClick({stopPropagation:()=>{}});tree=render();await salveaza({value:2400,name:'Lățime perete',notes:''});assert.equal(photo.data.dimensions[0].value,2400);
  button('Undo').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.equal(photo.data.dimensions[0].value,2300);
  const first=structuredClone(photo.data.dimensions[0]),nearby={...structuredClone(first),id:'neighbor',letter:'B',name:'Nearby detail',a:{x:.101,y:.201},b:{x:.701,y:.201}};
  photo.data.dimensions.push(nearby);tree=render();
  button('Deselectează cota').props.onClick();tree=render();button('Reglează punctele unei cote sau suprafețe').props.onClick();tree=render();{const lista=nodes(tree,n=>n.props?.onCota)[0].props;assert.equal(lista.cote.length,2);lista.onCota(first);}tree=render();assert.equal(states[2],'adjust');
  button('Mută punctul B').props.onClick();tree=render();point(750,220);
  assert.deepEqual(photo.data.dimensions[0].b,first.b,'Adjustment remains a local draft until confirmed');assert.equal(states[3][1].x,.75);
  button('Undo').props.onClick();tree=render();assert.deepEqual(states[3],[first.a,first.b],'Undo restores previous endpoint positions locally');
  point(760,230);button('Salvează punctele').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();
  assert.deepEqual(photo.data.dimensions[0].a,first.a);assert.deepEqual(photo.data.dimensions[0].b,{x:.76,y:.23});assert.deepEqual(photo.data.dimensions[1],nearby,'Close neighboring dimensions are untouched');assert.equal(photo.data.dimensions[0].value,2300);assert.equal(states[2],'idle');
  button('Undo').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.deepEqual(photo.data.dimensions[0],first,'Saved point adjustments participate in global Undo');
  if(!button('Poziționează cota'))apasa();
  button('Pozi\u021bioneaz\u0103 cota').props.onClick();tree=render();assert.equal(states[2],'layout');
  point(420,420);assert.deepEqual(photo.data.dimensions[0],first,'Moving the rail is only a local preview');
  button('Doar litera').props.onClick();tree=render();point(150,650);
  failSave=true;button('Salveaz\u0103 pozi\u021bionarea cotei').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.equal(states[2],'layout');assert.deepEqual(photo.data.dimensions[0],first,'Failed save preserves stored measurement and draft');
  failSave=false;button('Salveaz\u0103 pozi\u021bionarea cotei').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();
  assert.deepEqual(photo.data.dimensions[0].placement,{rail:{x:.42,y:.42},label:{x:.15,y:.65}});
  assert.deepEqual(photo.data.dimensions[0].a,first.a);assert.deepEqual(photo.data.dimensions[0].b,first.b);
  assert.equal(photo.data.dimensions[0].value,2300);assert.deepEqual(photo.data.dimensions[1],nearby);
  button('Undo').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.deepEqual(photo.data.dimensions[0],first,'Undo restores automatic placement');

  button('Deselectează cota').props.onClick();tree=render();
  button('Ascunde cotele').props.onClick();tree=render();assert.equal(nodes(tree,n=>n.props?.dimensions&&n.props.onEdit).length,0,'Clean photo hides all existing measurements');button('Arată cotele').props.onClick();tree=render();assert.equal(nodes(tree,n=>n.props?.dimensions&&n.props.onEdit).length,1);
  nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Titlul fotografiei')[0].props.onChange({target:{value:' Wall detail '}});tree=render();button('Salvează titlul fotografiei').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.equal(photo.data.title,'Wall detail');assert.deepEqual(photo.data.dimensions[0],first,'Saving a title preserves measurement geometry');
  assert(!('notes' in photo.data.dimensions[0]),'Empty optional notes do not create data');
  if(!nodes(tree,n=>n.props?.['aria-label']==='Legenda cotelor').length){button('Legendă cote').props.onClick();tree=render();}assert(nodes(tree,n=>n.props?.['aria-label']==='Legenda cotelor').length);
  button('Evidențiază cota A').props.onClick();tree=render();assert.equal(nodes(tree,n=>n.props?.dimensions&&n.props.onEdit)[0].props.selectedId,first.id);
  button('Editează cota A').props.onClick({stopPropagation:()=>{}});tree=render();await salveaza({value:2300,name:first.name,notes:'Verifică peretele\nNu găuri lângă cablu'});
  assert.equal(photo.data.dimensions[0].notes,'Verifică peretele\nNu găuri lângă cablu');assert(nodes(tree,n=>n.type==='td'&&n.props.children===photo.data.dimensions[0].notes).length,'Saved notes appear immediately in the in-app legend');
  button('Închide legenda').props.onClick();tree=render();assert.equal(nodes(tree,n=>n.props?.['aria-label']==='Legenda cotelor').length,0);
  button('Deselectează cota').props.onClick();tree=render();
  assert.equal(button('Fotografia anterioară').props.disabled,true,'Gallery stops at its first photo');
  nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Titlul fotografiei')[0].props.onChange({target:{value:'Before switching'}});tree=render();button('Fotografia următoare').props.onClick();assert.deepEqual(navigations,[],'Dirty titles are saved before switching');await new Promise(resolve=>setImmediate(resolve));tree=render();assert.deepEqual(navigations,[1]);assert.equal(photo.data.title,'Before switching');
  failSave=true;nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Titlul fotografiei')[0].props.onChange({target:{value:'Unsaved title'}});tree=render();button('Fotografia următoare').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();assert.deepEqual(navigations,[1],'A failed save blocks navigation and keeps the photo open');assert.equal(nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Titlul fotografiei')[0].props.value,'Unsaved title');
  failSave=false;button('Salvează titlul fotografiei').props.onClick();await new Promise(resolve=>setImmediate(resolve));tree=render();
  button('Adaugă fotografie').props.onClick();assert.equal(more,1);button('Termină cotarea').props.onClick();assert.equal(closed,1);
});

test('photo surfaces select measured sides, persist hidden sources, snap a contour closed and create a net-area formula',async()=>{
  const states=[],refs=[];let si=0,ri=0;
  const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>states[i]=typeof v==='function'?v(states[i]):v];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial}),useEffect:()=>{}};
  const areas=load('../lib/surveyPhotoSurfaces.ts'),testModule=load('../components/SurveyPhotoMode.tsx',{react,'react/jsx-runtime':jsx,'@/lib/surveyJobs':model,'@/lib/surveyJobsClient':{}});
  const dimensions=[3000,2000,1000,1000].map((value,i)=>({id:`dim${i}`,letter:model.surveyLetter(i),name:`Side ${i}`,value,a:{x:.1,y:.1+i*.1},b:{x:.8,y:.1+i*.1}}));
  let photo={id:'photo1234567890',project:'rv2abcdef123456',revision:1,data:{version:2,dimensions,surfaces:[]}},tree;
  const render=()=>{si=ri=0;tree=testModule.default({job:photo.project,photo,onSave:async(d,title,s)=>{photo={...photo,revision:photo.revision+1,data:{...photo.data,dimensions:d,surfaces:areas.validatePhotoSurfaces(s??photo.data.surfaces,d)}};},onMore:()=>{},onDone:()=>{}});return tree;};
  const button=label=>nodes(tree,n=>n.type==='button'&&(n.props['aria-label']===label||[n.props.children].flat().includes(label)))[0];
  const click=label=>{const found=button(label);assert(found,`Missing button ${label}`);found.props.onClick();render();};
  const flush=async()=>{await new Promise(r=>setImmediate(r));render();};
  const setOption=(label,checked)=>{const parent=nodes(tree,n=>n.type==='label'&&[n.props.children].flat().includes(label))[0];assert(parent);nodes(parent,n=>n.type==='input')[0].props.onChange({target:{checked}});render();};
  const nameSurface=name=>{nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Denumirea suprafeței')[0].props.onChange({target:{value:name}});render();nodes(tree,n=>n.type==='form')[0].props.onSubmit({preventDefault:()=>{}});render();};
  const choose=(a,b)=>{click('Adaugă suprafață');const marks=nodes(tree,n=>n.type===testModule.PhotoMarks)[0];marks.props.onEdit(photo.data.dimensions[a]);marks.props.onEdit(photo.data.dimensions[b]);render();click('Continuă');};
  render();states[0]='blob:surface-fixture';render();
  choose(0,1);nameSurface('Wall');setOption('Apare în legendă (aplicație și PDF)',false);setOption('Desenez conturul pe fotografie',false);click('Salvează suprafața');await flush();
  assert.equal(photo.data.surfaces.length,1);assert.equal(photo.data.surfaces[0].area,6);assert.equal(photo.data.surfaces[0].showLegend,false);assert.equal(states[2],'idle');
  choose(2,3);nameSurface('Window');click('Desenează conturul');
  const element={getScreenCTM:()=>({a:1,b:0,inverse:()=>({})}),createSVGPoint:()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}}),setPointerCapture:()=>{}};refs[0].current=element;
  const point=(x,y)=>{const svg=nodes(tree,n=>n.type==='svg'&&n.props['aria-label']==='Fotografie cotată')[0],e={clientX:x,clientY:y+testModule.SURVEY_TOUCH_CURSOR_OFFSET,pointerType:'touch',pointerId:1,currentTarget:element,preventDefault:()=>{}};svg.props.onPointerDown(e);render();nodes(tree,n=>n.type==='svg'&&n.props['aria-label']==='Fotografie cotată')[0].props.onPointerUp(e);render();};
  point(100,100);point(700,100);point(700,700);assert.equal(nodes(tree,n=>n.type===testModule.PhotoMarks).length,0,'Dimension letters stay hidden during contour drawing');point(105,105);assert.equal(states[2],'surface-review','First-vertex snap closes the contour without an extra point');
  click('Confirmă suprafața');await flush();assert.equal(photo.data.surfaces[1].polygon.length,3);assert.equal(photo.data.surfaces[1].area,1);assert.equal(states[2],'idle');assert(button('Arată suprafețele'));
  const originalContour=structuredClone(photo.data.surfaces[1].polygon),surfaceId=photo.data.surfaces[1].id;
  click('Suprafețe și calcule');nodes(tree,n=>n.props.onFormula)[0].props.onEdit(surfaceId);render();assert.equal(states[2],'surface-adjust');
  nodes(tree,n=>n.type==='select'&&n.props['aria-label']==='Punctul conturului')[0].props.onChange({target:{value:'2'}});render();point(650,600);assert.equal(nodes(tree,n=>n.type===testModule.PhotoMarks).length,0,'Only the contour and numbered vertices remain visible while adjusting');
  click('Undo');assert.deepEqual(states[3],originalContour,'Local Undo restores the previous vertex placement');point(650,600);click('Salvează conturul');await flush();
  assert.deepEqual(photo.data.surfaces[1].polygon[2],{x:.65,y:.6});assert.equal(photo.data.surfaces[1].area,1,'Visual edits preserve the measured area and its source');
  click('Undo');await flush();assert.deepEqual(photo.data.surfaces[1].polygon,originalContour,'Saved contour edits participate in global Undo');
  click('Legendă cote');click('Evidențiază suprafața S2');assert(button('Ascunde suprafețele'),'Selecting a legend surface reveals its hidden contour');
  click('Suprafețe și calcule');let panel=nodes(tree,n=>n.props.onFormula)[0];panel.props.onFormula({kind:'formula',a:photo.data.surfaces[0].id,b:photo.data.surfaces[1].id,operation:'subtract'});render();nameSurface('Net wall');setOption('Desenez conturul pe fotografie',false);click('Salvează suprafața');await flush();assert.equal(photo.data.surfaces[2].area,5);assert.equal(photo.data.surfaces[2].showLegend,true);
  click('Suprafețe și calcule');const oldConfirm=globalThis.confirm;globalThis.confirm=()=>true;
  try{panel=nodes(tree,n=>n.props.onFormula)[0];panel.props.onDelete(photo.data.surfaces[0].id);await flush();assert.equal(photo.data.surfaces.length,3,'A source used by the formula cannot be deleted');assert(nodes(tree,n=>n.props.role==='alert').length);panel=nodes(tree,n=>n.props.onFormula)[0];panel.props.onDelete(photo.data.surfaces[2].id);await flush();assert.equal(photo.data.surfaces.length,2);}finally{globalThis.confirm=oldConfirm;}
});

test('short dimensions keep exact feature points, separate the badge and use external arrow tails',()=>{
  const {surveyDimensionLayout}=load('../lib/surveyDimensionLayout.ts');
  const dimension={a:{x:.5,y:.5},b:{x:.502,y:.5}};
  const short=surveyDimensionLayout(dimension,1000,1000,24);
  assert(short.short);assert.deepEqual(short.a,{x:500,y:500});assert.deepEqual(short.b,{x:502,y:500});assert(short.start.y!==short.a.y);assert(short.label.y!==short.start.y);assert(short.arrows[0][1].x<short.start.x);assert(short.arrows[1][1].x>short.end.x);
  const long=surveyDimensionLayout({...dimension,b:{x:.9,y:.5}},1000,1000,24);
  assert(!long.short);assert.deepEqual(long.start,long.a);assert.deepEqual(long.end,long.b);assert(long.haloStart.x>long.start.x);assert(long.haloEnd.x<long.end.x,'White contrast never goes past the arrow tip');
});

test('dimension placement keeps measured anchors, validates normalized positions and shares SVG/PDF geometry',()=>{
  const {surveyDimensionLayout,placeSurveyDimension}=load('../lib/surveyDimensionLayout.ts');
  const original={id:'measure',name:'Width',letter:'A',value:100,a:{x:.4,y:.5},b:{x:.42,y:.5}};
  const placement=placeSurveyDimension(undefined,{x:.6,y:.7},'rail');
  const positioned={...original,placement:placeSurveyDimension(placement,{x:.2,y:.8},'label')};
  assert.deepEqual(model.validatePhotoDimensions([positioned])[0].placement,positioned.placement);
  const svg=surveyDimensionLayout(positioned,1000,800,24),pdf=surveyDimensionLayout(positioned,200,160,3.8);
  assert.deepEqual(svg.a,{x:400,y:400});assert.deepEqual(svg.b,{x:420,y:400});
  assert.equal(svg.start.y,560);assert.equal(svg.end.y,560);assert(svg.extended&&svg.labelLeader);
  assert.deepEqual(svg.label,{x:200,y:640});assert.deepEqual(pdf.label,{x:40,y:128});
  assert.equal(pdf.start.y,svg.start.y*.2);assert.equal(pdf.end.x,svg.end.x*.2);
  assert.deepEqual(placeSurveyDimension(positioned.placement,{x:.5,y:.3},'rail'),{rail:{x:.5,y:.3}},'Moving the rail carries its badge back to the rail');
  const diagonal=surveyDimensionLayout({...positioned,a:{x:.2,y:.2},b:{x:.5,y:.5}},1000,800,24);
  assert(Math.abs((diagonal.end.x-diagonal.start.x)*240-(diagonal.end.y-diagonal.start.y)*300)<1e-6,'Moved rail remains parallel');
  for(const placement of [null,[],{label:{x:2,y:0}},{rail:{x:0,y:NaN}},{label:{x:'0.3',y:.2}}])assert.throws(()=>model.validatePhotoDimensions([{...original,placement}]));
  assert.equal(model.validatePhotoDimensions([original])[0].placement,undefined,'Existing surveys retain automatic placement');
});

test('precision loupe samples around the exact cursor at four times the displayed image scale',()=>{
  const react={};
  const {SurveyPrecisionLoupe}=load('../components/SurveyPhotoMode.tsx',{react,'react/jsx-runtime':jsx,'@/lib/surveyJobs':model,'@/lib/surveyJobsClient':{}});
  const tree=SurveyPrecisionLoupe({url:'blob:private-photo',point:{x:.4,y:.3},size:{w:2000,h:1000},scale:.2});
  const view=nodes(tree,n=>n.type==='svg')[0].props.viewBox.split(' ').map(Number);
  assert.equal(view[0]+view[2]/2,800);assert.equal(view[1]+view[3]/2,300);assert.equal(view[2],152/(.2*4));assert.equal(nodes(tree,n=>n.type==='image')[0].props.href,'blob:private-photo');assert(tree.props.className.includes('right-3'));
});
test('measurement validation rejects invalid coordinates and values; labels extend beyond Z',()=>{
  const dimension={id:'d1',letter:'X',name:'Width',value:100,a:{x:.1,y:.2},b:{x:.5,y:.2}};
  assert.equal(model.validatePhotoDimensions([dimension])[0].letter,'A');assert.equal(model.surveyLetter(26),'AA');assert.equal(model.surveyLetter(51),'AZ');
  for(const patch of [{value:0},{value:Infinity},{name:''},{a:{x:NaN,y:0}},{b:dimension.a}])assert.throws(()=>model.validatePhotoDimensions([{...dimension,...patch}]));
  assert.equal(model.validatePhotoDimensions([{...dimension,notes:'  ok\nnext  '}])[0].notes,'ok\nnext');
  assert(!('notes' in model.validatePhotoDimensions([{...dimension,notes:'  '}])[0]));
  assert.throws(()=>model.validatePhotoDimensions([{...dimension,notes:'x'.repeat(1001)}]));assert.throws(()=>model.validatePhotoDimensions([{...dimension,notes:23}]));
  const source=fs.readFileSync(new URL('../app/relevee/page.tsx',import.meta.url),'utf8');assert(!source.includes('SurveyEditor'));assert(source.includes('SurveyJobsWorkspace'));
});
test('calendar scheduling preserves survey status and still transitions normal production orders',async()=>{
  let reads=0,writes=0;const order={id:'normalorder1234',status:'noua'};
  const pb={collection:()=>({getFullList:async()=>{reads++;return [{slug:'in_productie',nume:'În producție'}];},getOne:async()=>{reads++;return {...order};},update:async(id,data)=>{writes++;Object.assign(order,data);}})};
  const {calendarOrderInProduction}=load('../lib/calendarOrderStatus.ts',{'./surveyJobs':model,'@/lib/pocketbase':pb});
  await calendarOrderInProduction('rv2abcdef123456');assert.equal(reads,0);assert.equal(writes,0);
  await calendarOrderInProduction(order.id);assert.equal(order.status,'in_productie');assert.equal(writes,1);
});

test('photo callouts support one/two segments, precise point adjustment, edit, layers, legend, undo and deletion',async()=>{
  const states=[],refs=[];let si=0,ri=0,fail=false;
  const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial}),useEffect:()=>{}};
  const {default:Mode,SURVEY_TOUCH_CURSOR_OFFSET,SurveyPrecisionLoupe}=load('../components/SurveyPhotoMode.tsx',{react,'react/jsx-runtime':jsx,'@/lib/surveyJobsClient':{}});
  const {default:Marks}=load('../components/SurveyCalloutMarks.tsx',{'react/jsx-runtime':jsx});
  let photo={id:'photo1234567890',project:'rv2abcdef123456',revision:1,data:{version:2,dimensions:[],surfaces:[],callouts:[]}};
  const render=()=>{si=ri=0;return Mode({job:photo.project,photo,onSave:async(dimensions,title,surfaces,callouts)=>{if(fail)throw Error('Network failed');photo={...photo,revision:photo.revision+1,data:{...photo.data,dimensions,...(title===undefined?{}:{title}),...(surfaces===undefined?{}:{surfaces}),...(callouts===undefined?{}:{callouts})}};},onMore:()=>{},onDone:()=>{}});};
  let tree=render();states[0]='blob:fixture';tree=render();
  const buttons=()=>nodes(tree,n=>n.type==='button'),click=label=>{const b=buttons().find(n=>n.props['aria-label']===label||n.props.children===label);assert(b,'Missing '+label);b.props.onClick();tree=render();};
  assert.equal(nodes(tree,n=>n.type==='footer')[0].props.children.props?.children?.length||buttons().filter(n=>['Adaugă dimensiune','Mod ruletă','Adaugă fotografie','Adaugă suprafață','Callout nou','Termină cotarea'].includes(n.props['aria-label'])).length,6);
  const element={getScreenCTM:()=>({a:1,b:0,inverse:()=>({})}),createSVGPoint:()=>({x:0,y:0,matrixTransform(){return{x:this.x,y:this.y};}}),setPointerCapture:()=>{}};refs[0].current=element;
  const point=(x,y)=>{const svg=nodes(tree,n=>n.type==='svg'&&n.props['aria-label']==='Fotografie cotată')[0],e={clientX:x,clientY:y+SURVEY_TOUCH_CURSOR_OFFSET,pointerType:'touch',pointerId:1,currentTarget:element,preventDefault:()=>{}};svg.props.onPointerDown(e);tree=render();assert(nodes(tree,n=>n.type===SurveyPrecisionLoupe).length);svg.props.onPointerUp(e);tree=render();};
  const submit=async text=>{nodes(tree,n=>n.type==='textarea'&&n.props['aria-label']==='Text callout')[0].props.onChange({target:{value:text}});tree=render();nodes(tree,n=>n.type==='form')[0].props.onSubmit({preventDefault:()=>{}});await new Promise(r=>setImmediate(r));tree=render();};
  click('Callout nou');point(120,250);point(700,300);assert(nodes(tree,n=>n.type==='textarea'&&n.props['aria-label']==='Text callout').length);
  await submit('  Atenție cablu\nNu găuri  ');assert.equal(photo.data.callouts[0].text,'Atenție cablu\nNu găuri');assert.equal(photo.data.callouts[0].points.length,2);
  click('Ascunde callout-urile');assert.equal(nodes(tree,n=>n.type===Marks).length,0);click('Arată callout-urile');
  click('Callout nou');nodes(tree,n=>n.type==='select'&&n.props['aria-label']==='Segmente callout')[0].props.onChange({target:{value:'2'}});tree=render();point(200,350);point(400,450);point(750,450);await submit('A doua mențiune');assert.equal(photo.data.callouts[1].points.length,3);
  click('Legendă cote');assert.equal(nodes(tree,n=>n.props?.['data-callout-row']).length,2);
  buttons().find(n=>n.props['aria-label']==='Editează callout !1').props.onClick({stopPropagation:()=>{}});tree=render();click('Reglează punctele');
  const labelButton=buttons().find(n=>n.props.children==='Etichetă');labelButton.props.onClick();tree=render();point(800,320);click('Confirmă punctele');await submit('Modificat');assert.equal(photo.data.callouts[0].points[1].x,.8);
  click('Undo');await new Promise(r=>setImmediate(r));tree=render();assert.equal(photo.data.callouts[0].text,'Atenție cablu\nNu găuri');
  buttons().find(n=>n.props['aria-label']==='Editează callout !1').props.onClick({stopPropagation:()=>{}});tree=render();fail=true;await submit('Nesalvat');assert.equal(photo.data.callouts[0].text,'Atenție cablu\nNu găuri');assert(nodes(tree,n=>n.props?.role==='alert').length);fail=false;
  await submit('Salvat ulterior');assert.equal(photo.data.callouts[0].text,'Salvat ulterior');assert.equal(photo.data.dimensions.length,0);
  buttons().find(n=>n.props['aria-label']==='Editează callout !1').props.onClick({stopPropagation:()=>{}});tree=render();
  const priorConfirm=globalThis.confirm;try{globalThis.confirm=()=>true;click('Șterge callout');await new Promise(r=>setImmediate(r));tree=render();}finally{globalThis.confirm=priorConfirm;}
  assert.equal(photo.data.callouts.length,1);assert.equal(photo.data.callouts[0].text,'A doua mențiune');
});

test('survey symbols have stable vector definitions and cannot collide with dimension labels',()=>{
  const {SURVEY_SYMBOLS}=load('../lib/surveySymbols.ts'),{validatePhotoCallouts,calloutLabel}=load('../lib/surveyPhotoCallouts.ts'),{drawSurveySymbolPdf}=load('../lib/surveySymbolPdf.ts'),{jsPDF}=require('jspdf');
  assert(SURVEY_SYMBOLS.length>=35);assert.equal(new Set(SURVEY_SYMBOLS.map(s=>s.id)).size,SURVEY_SYMBOLS.length);
  const doc=new jsPDF();SURVEY_SYMBOLS.forEach((s,i)=>{for(const line of s.lines)for(const p of line)assert(p.length===2&&p.every(Number.isFinite));drawSurveySymbolPdf(doc,s.id,15+(i%7)*27,20+Math.floor(i/7)*28,12);});
  assert(doc.output().includes('/Type /Page'));assert.equal(calloutLabel(0,1,'voltage'),'[V]');assert.notEqual(calloutLabel(0,1,'voltage'),'V');
  assert.throws(()=>validatePhotoCallouts([{id:'note',text:'Note',points:[{x:0,y:0},{x:1,y:1}],symbol:'unknown'}]));
});

test('detail crops validate shape/bounds and the contextual legend uses visible geometry, not only bounding boxes',()=>{
  const {validateDetailCrop,validatePhotoDetails,cropIntersects,detailLegend}=load('../lib/surveyPhotoDetails.ts');
  const crop={x:.4,y:.4,w:.2,h:.2,shape:'rounded'};assert.deepEqual(validateDetailCrop(crop),crop);
  for(const invalid of [{...crop,w:0},{...crop,x:.9},{...crop,shape:'free'},{...crop,y:NaN}])assert.throws(()=>validateDetailCrop(invalid));
  const detail={id:'d1',photoId:'detailphoto0001',points:[{x:.1,y:.1},{x:.7,y:.7}],crop};assert.equal(validatePhotoDetails([detail])[0].id,'d1');assert.throws(()=>validatePhotoDetails([detail,detail]));assert.throws(()=>validatePhotoDetails([detail],['d1']));
  assert(cropIntersects(crop,[{x:0,y:.5},{x:1,y:.5}]),'A segment crossing the crop is visible even if both endpoints are outside');
  assert(!cropIntersects(crop,[{x:0,y:.3},{x:.5,y:1}]),'A bounding-box overlap alone cannot put an invisible line into the legend');
  assert(!cropIntersects({...crop,shape:'circle'},[{x:.405,y:.405},{x:.41,y:.41}]),'Corners outside a circular crop are excluded');
  const photo={data:{dimensions:[{id:'yes',a:{x:0,y:.5},b:{x:1,y:.5}},{id:'no',a:{x:0,y:0},b:{x:.1,y:.1}}],callouts:[],surfaces:[{id:'enclosing',polygon:[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}]}]}};
  assert.deepEqual(detailLegend(photo,crop).dimensions.map(d=>d.id),['yes']);assert.equal(detailLegend(photo,crop).surfaces[0].id,'enclosing');
});

test('detail inspection resizes about the gesture anchor and stays inside the visible photo',()=>{
  const {fitDetailInspection,transformDetailInspection}=load('../lib/surveyDetailInspection.ts');
  const bounds={x:100,y:200,width:800,height:600},frame={x:300,y:350,side:200};
  assert.deepEqual(transformDetailInspection(frame,bounds,2),{x:200,y:250,side:400});
  assert.deepEqual(transformDetailInspection(frame,bounds,1,{x:25,y:-20}),{...frame,x:325,y:330});
  assert.deepEqual(transformDetailInspection(frame,bounds,1.5,{x:10,y:15},{x:300,y:350}),{x:310,y:365,side:300});
  for(const ratio of [-10,0,.01,1,100]){
    const result=transformDetailInspection(frame,bounds,ratio,{x:10000,y:-10000});
    assert(result.side>=180&&result.side<=576);
    assert(result.x>=100&&result.x+result.side<=900);
    assert(result.y>=200&&result.y+result.side<=800);
  }
  assert.deepEqual(frame,{x:300,y:350,side:200},'Inspection must not mutate saved geometry');
  assert.deepEqual(fitDetailInspection({x:0,y:0,side:400},{x:400,y:400,width:200,height:200}),{x:400,y:400,side:192});
});

test('saved photo framing initializes gestures and keeps a stable normalized crop',()=>{
  const {validatePhotoView,photoViewCrop}=load('../lib/surveyPhotoGestures.ts'),initialView={zoom:2,cx:.6,cy:.4};
  const states=[],refs=[];let si=0,ri=0;const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=v];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial})};
  const {useSurveyPhotoGestures: runGestures}=load('../hooks/useSurveyPhotoGestures.ts',{react});let hook;
  const render=()=>{si=ri=0;hook=runGestures({enabled:true,width:1000,height:800,onSwipe:()=>{},initialView});};render();assert.deepEqual(hook.view,initialView);hook.setZoom(3);render();assert.equal(hook.view.zoom,3,'Rerendering with saved settings must not reset an active gesture');hook.reset();render();assert.equal(hook.view.zoom,1);
  const crop=photoViewCrop(initialView);assert(Math.abs(crop.x-.35)<1e-8&&Math.abs(crop.y-.15)<1e-8);assert.equal(crop.w,.5);assert.equal(crop.h,.5);
  for(const view of [{zoom:0,cx:.5,cy:.5},{zoom:9,cx:.5,cy:.5},{zoom:2,cx:1,cy:.5},{zoom:2,cx:.5,cy:Infinity}])assert.throws(()=>validatePhotoView(view));
});

test('modul ruletă: linii fără întrebări, măsurători venite de la ruletă, trecere automată și anulare',async()=>{
  const states=[],refs=[],effects=[],asculta=new Set();let si=0,ri=0,saves=0,max=0,acum=0;
  const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial}),useEffect:(f,deps)=>effects.push([f,deps])};
  const {default:Mode}=load('../components/SurveyPhotoMode.tsx',{react,'react/jsx-runtime':jsx,'@/lib/surveyJobsClient':{surveyJobAsset:()=>new Promise(()=>{})},'@/lib/ruletaBluetooth':{ascultaRuleta:f=>{asculta.add(f);return()=>asculta.delete(f);}},'./SurveyRulerMode':{RulerLegend:'legenda',RulerConnectButton:'conectare',RulerRawLog:'jurnal',RulerLive:'viu',useRuleta:()=>({stare:'conectata',jurnal:[]})}});
  let photo={id:'photo1234567890',project:'rv2abcdef123456',revision:1,data:{version:2,dimensions:[]}},first=true,tree;
  const render=()=>{si=ri=0;effects.length=0;tree=Mode({job:photo.project,photo,onSave:async dimensions=>{max=Math.max(max,++acum);await new Promise(r=>setTimeout(r,5));acum--;saves++;photo={...photo,revision:photo.revision+1,data:{...photo.data,dimensions}};render();},onMore:()=>{},onDone:()=>{}});for(const [f,deps] of effects)if(!deps||first&&!deps.length)f();first=false;};
  globalThis.confirm=()=>true;render();states[0]='blob:local';render();
  const button=label=>nodes(tree,n=>n.type==='button'&&(n.props['aria-label']===label||[n.props.children].flat().includes(label)))[0],click=label=>{const b=button(label);assert(b,'Lipsește '+label);b.props.onClick();render();},legend=()=>nodes(tree,n=>n.type==='legenda')[0]?.props,gata=()=>new Promise(r=>setTimeout(r,150)).then(render);
  const element={getScreenCTM:()=>({a:1,b:0,inverse:()=>({})}),createSVGPoint:()=>({x:0,y:0,matrixTransform(){return{x:this.x,y:this.y};}}),setPointerCapture:()=>{}};refs[0].current=element;
  const eveniment=(tip,x,y,pointerType='mouse')=>{nodes(tree,n=>n.type==='svg'&&n.props['aria-label']==='Fotografie cotată')[0].props[tip]({clientX:x,clientY:y+(pointerType==='touch'?96:0),pointerType,pointerId:1,currentTarget:element,preventDefault:()=>{}});render();};
  click('Mod ruletă');click('Dimensiuni');
  for(const y of [100,200]){eveniment('onPointerDown',100,y);eveniment('onPointerMove',400,y);eveniment('onPointerUp',800,y);}
  for(const x of [100,800]){eveniment('onPointerDown',x,300,'touch');eveniment('onPointerUp',x,300,'touch');}
  await gata();assert.equal(states[2],'ruleta-linii','desenatul nu se oprește după o linie');assert.equal(max,1,'salvările merg pe rând');assert.deepEqual(photo.data.dimensions.map(d=>[d.letter,d.value,d.name]),[['A',0,''],['B',0,''],['C',0,'']]);
  click('Gata cu liniile');const trimite=mm=>{asculta.forEach(f=>f(mm));render();};
  trimite(982);await gata();assert.equal(photo.data.dimensions.some(d=>d.value),false,'fără literă aleasă, măsurătoarea așteaptă');assert.equal(legend(),undefined);
  const [,b]=photo.data.dimensions;nodes(tree,n=>typeof n.type==='function'&&n.props.largeTargets)[0].props.onEdit(b);render();await gata();
  assert.equal(photo.data.dimensions[1].value,982);assert.equal(legend().aleasa,photo.data.dimensions[2].id,'urmează prima literă nemăsurată');
  trimite(1500);await gata();assert.equal(legend().aleasa,photo.data.dimensions[0].id);trimite(300);await gata();assert.deepEqual(photo.data.dimensions.map(d=>d.value),[300,982,1500]);assert.equal(legend().aleasa,'','după ultima cotă nu rămâne nimic ales');
  legend().onAlege(b.id);render();trimite(990);await gata();assert.equal(photo.data.dimensions[1].value,990);click('Undo');await gata();assert.equal(photo.data.dimensions[1].value,982,'remăsurarea se poate anula');
  legend().onText(b.id,'name','Ușă');render();await gata();assert.equal(photo.data.dimensions[1].name,'Ușă');
  // Corectarea punctelor: Undo păstrează primul punct al liniei; un capăt prins se mută cu deplasarea degetului.
  click('Dimensiuni');eveniment('onPointerDown',50,400);eveniment('onPointerMove',300,400);eveniment('onPointerUp',600,400);await gata();assert.equal(photo.data.dimensions.length,4);
  click('Anulează ultimul punct');await gata();assert.equal(photo.data.dimensions.length,3);assert.deepEqual(states[3],[{x:.05,y:.4}],'rămâne primul punct');
  for(const tip of ['onPointerDown','onPointerUp'])eveniment(tip,700,450,'touch');await gata();assert.deepEqual(photo.data.dimensions[3].b,{x:.7,y:.45});
  click('Reglează punctele liniilor');assert.equal(states[2],'ruleta-puncte');const brut=(tip,x,y)=>eveniment(tip,x,y-96,'touch');
  brut('onPointerDown',705,455);brut('onPointerUp',705,455);await gata();assert.deepEqual(photo.data.dimensions[3].b,{x:.7,y:.45},'atingerea nu mută punctul');
  brut('onPointerDown',55,405);brut('onPointerMove',80,425);brut('onPointerUp',105,445);await gata();const mutat=photo.data.dimensions[3];assert(Math.abs(mutat.a.x-.1)<1e-9&&Math.abs(mutat.a.y-.44)<1e-9);assert.deepEqual(mutat.b,{x:.7,y:.45});
  click('Anulează ultimul punct');await gata();assert.deepEqual(photo.data.dimensions[3].a,{x:.05,y:.4});click('Gata cu punctele');assert.equal(states[2],'ruleta-linii');click('Gata cu liniile');
  click('Termină modul ruletă');await gata();assert.equal(states[2],'idle');
});
test('cotele rapide pot fi incomplete, cele clasice nu; suprafețele cer cote măsurate',()=>{
  const c={id:'a',name:'',value:0,a:{x:0,y:0},b:{x:1,y:0}},{validatePhotoSurfaces}=load('../lib/surveyPhotoSurfaces.ts'),r=load('../lib/surveyRuler.ts',{'./surveyJobs':model});
  assert.throws(()=>model.validatePhotoDimensions([c]));const [q]=model.validatePhotoDimensions([{...c,quick:true}]);assert.equal(q.quick,true);assert.equal(model.dimensionValue(q),'—');assert.equal(model.dimensionName(q),'Cota A');
  assert.throws(()=>model.validatePhotoDimensions([{...c,quick:true,value:-1}]));assert.throws(()=>model.validatePhotoDimensions([{...c,quick:'da'}]));
  const d=model.validatePhotoDimensions([{...c,quick:true},{...c,id:'b',quick:true,value:1000}]);assert.throws(()=>validatePhotoSurfaces([{id:'s',label:'S1',name:'X',showLegend:true,color:'#f97316',source:{kind:'dimensions',a:'a',b:'b'},polygon:[]}],d),/nemăsurată/);
  assert.equal(r.valoareScrisa('1300,5'),1300.5);assert.equal(r.valoareScrisa(''),0);for(const t of ['abc','-3','0','1e3','1.300,5'])assert.equal(r.valoareScrisa(t),null,t);
  assert.equal(r.urmatoareaCota(d,'b'),'a');assert.equal(r.urmatoareaCota([d[1]],'b'),'');
});

test('ruleta METEC: mesajele reale devin milimetri; banda este live, laserul confirmat',async()=>{
  const r=load('../lib/ruletaBluetooth.ts'),text=hex=>hex.split('-').map(b=>String.fromCharCode(parseInt(b,16))).join('');
  for(const [hex,mm,live] of [['4D-20-30-2E-31-30-30-20-6D-20-46-0D-0A',100,true],['4D-20-30-2E-34-39-39-20-6D-20-46-0D-0A',499,true],['4D-20-31-2E-30-30-30-20-6D-20-46-0D-0A',1000,true],['4D-20-32-2E-35-30-30-20-66-74-20-46-0D-0A',762,true],['42-20-31-20-30-2E-35-38-39-20-6D-20-42-0D-0A',589,false],['42-20-31-20-31-2E-33-30-38-20-6D-20-42-0D-0A',1308,false]])assert.deepEqual(r.decodeazaMetec(text(hex)),{mm,live},hex);
  for(const t of ['','M','M 0.1 km F','M -0.100 m F','M 0.100 m2 F','B 1 2 3.000 m B','M 1.2.3 m F','Err 204'])assert.equal(r.decodeazaMetec(t),null,t);
  const canal=new EventTarget(),aparat=new EventTarget();canal.startNotifications=async()=>{};Object.assign(aparat,{name:'SOLA_METEC_1',gatt:{connect:async()=>({getPrimaryService:async s=>{assert.equal(s,'0000fff0-0000-1000-8000-00805f9b34fb');return{getCharacteristic:async c=>{assert.equal(c,'0000fff1-0000-1000-8000-00805f9b34fb');return canal;}};}}),disconnect(){aparat.dispatchEvent(new Event('gattserverdisconnected'));}}});
  Object.defineProperty(globalThis.navigator,'bluetooth',{value:{requestDevice:async()=>aparat},configurable:true});
  const citiri=[];r.ascultaRuleta(mm=>citiri.push(mm));await r.conecteazaRuleta();assert.equal(r.stareRuleta().stare,'conectata');
  const trimite=t=>{canal.value=new DataView(new TextEncoder().encode(t).buffer);canal.dispatchEvent(new Event('characteristicvaluechanged'));};
  trimite('M 0.499 m F\r\n');assert.equal(r.stareRuleta().viu,499);assert.deepEqual(citiri,[],'banda live nu scrie singură nicio cotă');
  trimite('B 1 0.5');assert.deepEqual(citiri,[]);trimite('89 m B\r\nM 0.500 m F\r\n');assert.deepEqual(citiri,[589],'mesajul rupt în două se citește întreg');assert.equal(r.stareRuleta().viu,500);
  trimite('Err 204\r\n');assert.deepEqual(r.stareRuleta().jurnal,['Err 204']);aparat.gatt.disconnect();assert.equal(r.stareRuleta().stare,'pierduta');assert.equal(r.stareRuleta().viu,null);
});

test('butonul „înapoi”: urcă un nivel, rămâne pe loc când ecranul refuză și nu lasă pași în plus după închidere',async()=>{
  const g=globalThis,vechi={window:g.window,history:g.history},w=new EventTarget(),stiva=[{}];let loc=0;
  const muta=n=>{loc+=n;setTimeout(()=>w.dispatchEvent(new Event('popstate')),1);},pauza=()=>new Promise(r=>setTimeout(r,20));
  Object.defineProperty(g,'window',{value:w,configurable:true,writable:true});Object.defineProperty(g,'history',{value:{get state(){return stiva[loc];},pushState(s){stiva.length=loc+1;stiva.push(s);loc++;},go:muta},configurable:true,writable:true});
  try{
    const refs=[],vechiDeps=[];let ri=0,ei=0;const react={useRef:v=>refs[ri++]||(refs[ri-1]={current:v}),useEffect:(f,d)=>{const i=ei++;if(!d||!vechiDeps[i]||d.some((x,k)=>x!==vechiDeps[i][k])){vechiDeps[i]=d;f();}}};
    const {useNivelInapoi}=load('../hooks/useEcranFoto.ts',{react});let accepta=true,cereri=0,adanc=0;const pune=n=>{adanc=n;ri=ei=0;useNivelInapoi(n,()=>{cereri++;if(!accepta)return false;pune(adanc-1);return true;});};
    pune(0);assert.equal(loc,0);pune(1);pune(2);assert.equal(loc,2);
    accepta=false;muta(-1);await pauza();assert.equal(loc,2,'refuzul reface pasul');assert.equal(adanc,2);
    accepta=true;muta(-1);await pauza();assert.deepEqual([loc,adanc,cereri],[1,1,2]);
    pune(2);pune(0);await pauza();assert.deepEqual([loc,cereri],[0,2],'închiderea din butoane nu cere din nou ieșirea');pune(1);assert.equal(loc,1);
  }finally{for(const k of ['window','history'])if(vechi[k]===undefined)delete g[k];else g[k]=vechi[k];}
});
