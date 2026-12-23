import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import * as icons from 'lucide-react';
const root=path.resolve(import.meta.dirname,'..'),cache=new Map();
function load(file,overrides={}){if(!fs.existsSync(path.join(root,file))&&file.endsWith('.ts'))file+='x';if(cache.has(file)&&!Object.keys(overrides).length)return cache.get(file).exports;const testModule={exports:{}};cache.set(file,testModule);vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module: testModule,exports:testModule.exports,require:name=>{if(name in overrides)return overrides[name];if(name==='react')return React;if(name==='react/jsx-runtime')return jsx;if(name==='lucide-react')return icons;const target=name.startsWith('@/')?name.slice(2):path.relative(root,path.resolve(path.dirname(path.join(root,file)),name));return load(`${target}.ts`);},console,structuredClone});return testModule.exports;}
const manual=load('lib/surveyManual.ts'),surveys=load('lib/surveys.ts'),dimensions=load('lib/surveyDimensions.ts');
const geometry=load('lib/surveyGeometry.ts'),shortcutTools=load('lib/surveyToolShortcuts.ts');
const scene=()=>{let d=manual.addSurveySegment(manual.manualDrawing('Prepared'),{x:100,y:100},{x:500,y:100});d=manual.addSurveySegment(d,{x:100,y:100},{x:500,y:100},true);d.shapes=[{id:'s1',kind:'rect',x:100,y:100,width:400,height:300,stroke:'#112233',fill:'none',strokeWidth:3},{id:'s2',kind:'image',photoIndex:0,x:0,y:0,width:1000,height:1000,stroke:'#000000',fill:'none',strokeWidth:1,locked:true}];return d;};
test('Manual drafts can be empty, while scene input cannot inject HTML, SVG or external images',()=>{
  assert.equal(surveys.validateSurveyDrawing(manual.manualDrawing()).points.length,0);
  assert.equal(surveys.validateSurveyDrawing(scene()).shapes.length,2);
  for(const patch of [{kind:'script'},{stroke:'url(https://evil.invalid)'},{kind:'image',photoIndex:4},{x:999,width:100},{kind:'text',text:'safe',fontSize:999}])assert.throws(()=>manual.validateSurveyShapes([{...scene().shapes[0],...patch}]));
});
test('Group clone remaps endpoints and preserves originals and relative arrangement',()=>{
  const d=scene(),s={shapes:['s1'],lines:[d.lines[0].id],dimensions:[d.dimensions[0].id]},result=manual.moveSurveySelection(d,s,30,40,true);
  assert.equal(d.points[0].x,100);assert.equal(result.drawing.points.length,8);assert.equal(result.drawing.shapes.length,3);assert.equal(result.drawing.dimensions.length,2);
  const cloned=result.drawing.lines[1];assert.notEqual(cloned.a,d.lines[0].a);assert.equal(result.drawing.points.find(p=>p.id===cloned.a).x,130);assert.equal(result.drawing.points.find(p=>p.id===cloned.a).y,140);assert.equal(result.selection.shapes.length,1);
});
test('Locked backgrounds do not block moving selected overlays, and movement remains inside the page',()=>{
  const d=scene(),result=manual.moveSurveySelection(d,{shapes:['s1','s2'],lines:[],dimensions:[]},80,50).drawing;
  assert.equal(result.shapes[0].x,180);assert.equal(result.shapes[1].x,0);const clamped=manual.moveSurveySelection(d,{shapes:['s1'],lines:[],dimensions:[]},10000,-10000).drawing;assert.equal(clamped.shapes[0].x,600);assert.equal(clamped.shapes[0].y,0);
});
test('Deletion prunes unused points without removing locked backgrounds or unrelated dimensions',()=>{
  const d=scene(),next=manual.removeSurveySelection(d,{shapes:['s1','s2'],lines:[d.lines[0].id],dimensions:[]});assert.equal(next.shapes.length,1);assert.equal(next.points.length,2);assert.equal(next.dimensions.length,1);assert.equal(next.dimensions[0].label,'Cotă nouă');
});
test('Touch precision offset is above the finger and respects zoom and pan',()=>{
  const r={left:10,top:20,width:500,height:500},touch=manual.touchSurveyPosition(260,270,r,1,{x:0,y:0},true),mouse=manual.touchSurveyPosition(260,270,r,1,{x:0,y:0});assert.equal(mouse.x,500);assert.equal(mouse.y,500);assert.equal(touch.y,404);const zoom=manual.touchSurveyPosition(260,270,r,2,{x:100,y:100},true);assert.equal(zoom.x,200);assert.equal(zoom.y,152);
});
test('Photograph coordinates never derive physical measurements from perspective',()=>{
  const d=scene();d.mode='photo';d.dimensions=[{...d.dimensions[0],id:'A',axis:'horizontal',value:100},{...d.dimensions[0],id:'B',axis:'horizontal',value:null}];const result=dimensions.reconcileSurveyDimensions(d);assert.equal(result.drawing.dimensions[1].value,null);assert.equal(result.warnings.length,0);assert.equal(surveys.surveyLayout(d).calibrated,false);
});
test('Desktop and field canvas render vector primitives, protected image URLs, dimension arrows and tools',()=>{
  const Canvas=load('components/SurveyCanvas.tsx',{react:React,'react/jsx-runtime':jsx}).default,drawing=scene();drawing.shapes.push({id:'s3',kind:'text',x:10,y:10,width:400,height:80,text:'<script>not executable</script>',fontSize:24,stroke:'#000000',fill:'none',strokeWidth:1});
  const render=field=>renderToStaticMarkup(jsx.jsx(Canvas,{drawing,onChange:()=>{},images:{0:'blob:protected-fixture'},field,onFiles:()=>{},onFocus:()=>{}}));const desktop=render(false);assert(desktop.includes('blob:protected-fixture'));assert(desktop.includes('<marker'));assert(desktop.includes('Dreptunghi'));assert(desktop.includes('&lt;script&gt;'));assert(!desktop.includes('<script>'));
  const mobile=render(true);assert(mobile.includes('48 px'));assert(!mobile.includes('>Dreptunghi<'));assert(mobile.includes('Cotă cu denumire'));
});
test('Object snap picks real endpoints, segment midpoints and shape anchors with screen-derived tolerance',()=>{
  const d=scene();let hit=geometry.findSurveySnap(d,{x:103,y:99},8);assert.equal(hit.kind,'vertex');assert.equal(hit.reference.kind,'point');assert.equal(hit.x,100);
  hit=geometry.findSurveySnap(d,{x:300,y:103},8,['shape:s1','shape:s2']);assert.equal(hit.kind,'midpoint');assert.equal(hit.reference.kind,'line');assert.equal(hit.x,300);
  assert.equal(geometry.findSurveySnap(d,{x:800,y:800},5),null);assert.equal(geometry.findSurveySnap(d,{x:100,y:100},5,['shape:s1','shape:s2','point:p1','point:p2']),null);
  hit=geometry.findSurveySnap(d,{x:301,y:251},5);assert.equal(hit.kind,'center');assert.equal(hit.reference.kind,'shape');
});
test('A line snapped to an existing vertex shares the node instead of drawing an unrelated duplicate',()=>{
  let d=scene();d=manual.addSurveySegment(d,{x:500,y:100,reference:{kind:'point',id:'p2'}},{x:500,y:600});assert.equal(d.lines.at(-1).a,'p2');assert.equal(d.points.length,5);d.points.find(p=>p.id==='p2').x=550;assert.equal(d.points.find(p=>p.id===d.lines[0].b).x,550);assert.equal(d.points.find(p=>p.id===d.lines.at(-1).a).x,550);surveys.validateSurveyDrawing(d);
});
test('Named dimensions remain linked after a shape move and node edits; values are never guessed',()=>{
  let d=scene(),a={x:100,y:100,reference:{kind:'shape',id:'s1',anchor:'tl'}},b={x:500,y:100,reference:{kind:'shape',id:'s1',anchor:'tr'}};
  d=geometry.addNamedSurveyDimension(d,a,b,'Opening width');let named=d.dimensions.at(-1);assert.equal(named.label,'Opening width');assert.equal(named.displayName,true);assert.equal(named.value,null);assert.equal(named.axis,'horizontal');
  d=manual.moveSurveySelection(d,{shapes:['s1'],lines:[],dimensions:[]},80,50).drawing;named=d.dimensions.at(-1);assert.equal(d.points.find(p=>p.id===named.a).x,180);assert.equal(d.points.find(p=>p.id===named.a).y,150);
  d.shapes[0].width=450;d=geometry.syncSurveyAnchors(d);assert.equal(d.points.find(p=>p.id===named.b).x,630);assert.equal(d.dimensions.at(-1).value,null);
  const restored=surveys.validateSurveyDrawing(JSON.parse(JSON.stringify(d)));assert.equal(restored.dimensions.at(-1).aRef.id,'s1');assert.equal(restored.dimensions.at(-1).displayName,true);
  const label=load('lib/surveyDiagram.ts').surveyDimensionMark(named,0,d.points).label;assert(label.includes('Opening width'));
  d=geometry.addNamedSurveyDimension(d,{x:100,y:100,reference:{kind:'point',id:'p1'}},{x:500,y:100,reference:{kind:'point',id:'p2'}},'Segment');d.points.find(p=>p.id==='p2').x=700;d=geometry.syncSurveyAnchors(d);assert.equal(d.points.find(p=>p.id===d.dimensions.at(-1).b).x,700);
});
test('Cloned dimensions bind to cloned geometry; deletion detaches references without losing measured values',()=>{
  let d=scene();d=geometry.addNamedSurveyDimension(d,{x:100,y:100,reference:{kind:'shape',id:'s1',anchor:'tl'}},{x:500,y:100,reference:{kind:'shape',id:'s1',anchor:'tr'}},'Width');d.dimensions.at(-1).value=4200;
  const named=d.dimensions.at(-1),copy=manual.moveSurveySelection(d,{shapes:['s1'],lines:[],dimensions:[named.id]},40,30,true),cloned=copy.drawing.dimensions.at(-1);assert.notEqual(cloned.aRef.id,'s1');assert.equal(cloned.aRef.id,copy.selection.shapes[0]);assert.equal(cloned.value,4200);
  const removed=manual.removeSurveySelection(d,{shapes:['s1'],lines:[],dimensions:[]});assert.equal(removed.dimensions.at(-1).aRef,undefined);assert.equal(removed.dimensions.at(-1).value,4200);surveys.validateSurveyDrawing(removed);
  const forged=structuredClone(d);forged.dimensions.at(-1).aRef.id='missing';assert.throws(()=>surveys.validateSurveyDrawing(forged));
});
test('Tool shortcuts can be reassigned, disabled and restored without duplicate or reserved edit bindings',()=>{
  assert.equal(shortcutTools.surveyToolChord({key:'d'}),'D');assert.equal(shortcutTools.surveyToolChord({key:'r',ctrlKey:true,shiftKey:true}),'Ctrl+Shift+R');
  const saved=shortcutTools.restoreSurveyShortcuts({...shortcutTools.DEFAULT_SURVEY_SHORTCUTS,line:'Q',dimension:''});assert.equal(saved.line,'Q');assert.equal(saved.dimension,'');
  const invalid=shortcutTools.restoreSurveyShortcuts({select:'Ctrl+D',line:'A+A',rect:'Q',ellipse:'Q'}),keys=Object.values(invalid).filter(Boolean);assert.equal(new Set(keys).size,keys.length);assert(!keys.includes('Ctrl+D'));
});
test('Survey order tabs exclude logistics/material estimation, while normal order requirements are preserved',()=>{
  const policy=load('lib/surveyOrderMode.ts');assert.equal(policy.isSurveyOrderTitle(' [Releveu] Site visit'),true);assert.equal(policy.isSurveyOrderTitle('Display with a survey attached'),false);assert.equal(policy.surveyOrderRequirements(true).articles,false);assert.equal(policy.surveyOrderRequirements(true).logistics,false);assert.equal(policy.surveyOrderRequirements(false).articles,true);
  const Tabs=load('components/OrderSheetTabs.tsx',{react:React,'react/jsx-runtime':jsx}).default,render=hiddenSections=>renderToStaticMarkup(jsx.jsx(Tabs,{active:'general',onChange:()=>{},locale:'ro',hiddenSections}));const normal=render([]),survey=render(policy.surveyOrderHiddenSections);assert(normal.includes('Estimare și materiale'));assert(normal.includes('Logistică'));assert(!survey.includes('Estimare și materiale'));assert(!survey.includes('Logistică'));assert(survey.includes('Producție'));assert(survey.includes('Fișiere'));
});
test('Actual canvas handlers move vectors, edit nodes, show snap markers and create a named linked dimension',()=>{
  const slots=[];let cursor=0,drawing=scene(),tree;
  const hooks={useState:initial=>{const index=cursor++;if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;return[slots[index],value=>{slots[index]=typeof value==='function'?value(slots[index]):value;}];},useRef:initial=>{const index=cursor++;if(!(index in slots))slots[index]={current:initial};return slots[index];},useId:()=>{cursor++;return'canvas-fixture';},useEffect:()=>{}};
  const Canvas=load('components/SurveyCanvas.tsx',{react:hooks,'react/jsx-runtime':jsx}).default;
  const all=node=>!node||typeof node!=='object'?[]:[node,...React.Children.toArray(node.props?.children).flatMap(all)];
  const render=()=>{cursor=0;tree=Canvas({drawing,onChange:next=>{drawing=next;},images:{0:'blob:fixture'},field:false,onFiles:()=>{},onFocus:()=>{}});for(const node of all(tree)){if(node.type==='svg')node.props.ref.current={getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000}),setPointerCapture:()=>{}};if(node.props['data-survey-canvas']!==undefined)node.props.ref.current={focus:()=>{}};}return tree;};
  const svg=()=>all(tree).find(n=>n.type==='svg'),toolbar=()=>all(tree).find(n=>typeof n.type==='function'&&n.props.onTool),event=(x,y,key,point)=>({clientX:x,clientY:y,pointerType:'mouse',pointerId:1,button:0,ctrlKey:false,shiftKey:false,preventDefault(){},currentTarget:svg().props.ref.current,target:{closest:()=>key?{getAttribute:()=>key}:null,getAttribute:name=>name==='data-point'?point:undefined}});
  render();svg().props.onPointerDown(event(200,200,'s:s1'));svg().props.onPointerMove(event(250,220));render();svg().props.onPointerUp(event(250,220));render();assert.equal(drawing.shapes[0].x,150);assert.equal(drawing.shapes[0].y,120);
  toolbar().props.onTool('node');render();svg().props.onPointerDown(event(500,100,null,'p2'));svg().props.onPointerMove(event(520,80));render();svg().props.onPointerUp(event(520,80));render();assert.equal(drawing.points.find(p=>p.id==='p2').x,520);
  toolbar().props.onTool('dimension');render();svg().props.onPointerDown(event(102,101));svg().props.onPointerUp(event(102,101));render();svg().props.onPointerDown(event(521,81));svg().props.onPointerUp(event(521,81));render();
  let form=all(tree).find(n=>n.type==='form');assert(form,'two chosen points request a name');all(form).find(n=>n.type==='input').props.onChange({target:{value:'Measured opening'}});render();form=all(tree).find(n=>n.type==='form');form.props.onSubmit({preventDefault(){}});render();
  const dimension=drawing.dimensions.at(-1);assert.equal(dimension.label,'Measured opening');assert.equal(dimension.aRef.id,'p1');assert.equal(dimension.bRef.id,'p2');assert.equal(dimension.value,null);assert(all(tree).some(n=>n.props?.strokeDasharray==='2 5'));
  svg().props.onPointerMove(event(103,102));render();assert(all(tree).some(n=>n.props['aria-label']==='Snap vertex'));
  toolbar().props.onTool('node');render();svg().props.onPointerDown(event(520,80,null,'p2'));svg().props.onPointerMove(event(570,60));render();svg().props.onPointerUp(event(570,60));render();assert.equal(drawing.points.find(p=>p.id===dimension.b).x,570);
});
