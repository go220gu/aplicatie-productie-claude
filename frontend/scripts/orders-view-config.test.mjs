import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
function load(file,overrides={}){const testModule={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(testModule,testModule.exports,name=>{if(name in overrides)return overrides[name];throw Error('Unexpected dependency '+name);});return testModule.exports;}
const comercial=load('../lib/comercial.ts'),helpers=load('../lib/viewHelpers.ts',{'./comercial':comercial});
function nodes(tree,match){if(!tree||typeof tree!=='object')return [];return [...(match(tree)?[tree]:[]),...[tree.props?.children].flat(Infinity).flatMap(child=>nodes(child,match))];}
function setup(){let search='',view={id:'custom-surveys',name:'Relevee',rules:helpers.normalizeRules({})};const react={useState:()=>[search,v=>search=v]};const {default:Modal}=load('../components/ViewConfigModal.tsx',{'react':{...react,default:react,__esModule:true},'react/jsx-runtime':jsx,'lucide-react':{},'react-datepicker':{},'react-datepicker/dist/react-datepicker.css':{},'@/lib/viewHelpers':helpers,'@/lib/comercial':comercial,'@/context/LanguageContext':{useLanguage:()=>({t:key=>key})}});
  return {get view(){return view;},render:()=>Modal({editingView:view,setEditingView:next=>view=next,statusesList:[{id:'new',slug:'noua',nume:'Nouă'}],prioritiesList:[],agentiList:[],globalTags:[{id:'cnc',nume:'CNC'},{id:'person',nume:'Denis'}]})};}
test('a saved custom tab can select only surveys without adding a database status',()=>{
  const context=setup(),tree=context.render();const label=nodes(tree,n=>n.type==='label'&&[n.props.children].flat().includes('Relevee'))[0];assert(label);
  nodes(label,n=>n.type==='input')[0].props.onChange({target:{checked:true}});
  const restored=JSON.parse(JSON.stringify(context.view));assert.deepEqual(restored.rules.status_is,['releveu']);
  assert(helpers.applyRules({id:'rv2abcdef123456',status:'releveu'},restored.rules));assert(!helpers.applyRules({id:'regular-order',status:'noua'},restored.rules));
  assert(helpers.applyRules({status:'noua'},helpers.normalizeRules({status_is:['noua']})),'Existing status filters keep their behavior');
});
test('tag search preserves existing selections and logistics/tags share a full-width stack',()=>{
  const context=setup();let tree=context.render();const tag=nodes(tree,n=>n.type==='button'&&n.props.children==='CNC')[0];tag.props.onClick();tree=context.render();
  nodes(tree,n=>n.type==='input'&&n.props['aria-label']==='Caută etichete')[0].props.onChange({target:{value:'Den'}});tree=context.render();
  assert(!nodes(tree,n=>n.type==='button'&&n.props.children==='CNC').length);assert(nodes(tree,n=>n.type==='button'&&n.props.children==='Denis').length);assert.deepEqual(context.view.rules.tags_has,['CNC']);
  const stack=nodes(tree,n=>n.type==='div'&&n.props.className==='space-y-4')[0];assert(stack);assert(nodes(stack,n=>n.type==='input'&&n.props['aria-label']==='Caută etichete').length);assert(nodes(stack,n=>n.type==='button'&&n.props.children==='montaj').length);
});

test('cererile se filtrează după statusul lor',async()=>{
  const {applyRules}=helpers,{orderHistoryFilter}=load('../lib/orderArchive.ts',{'./orderDelivery':load('../lib/orderDelivery.ts')});
  const c=stare=>({status:'cerere',cerere_ref:'x',expand:{cerere_ref:{stare}}});
  assert(applyRules(c('completata'),{status_is:['cerere']}));assert(applyRules(c('completata'),{status_is:['cerere:completata']}));
  assert(!applyRules(c('preluata'),{status_is:['cerere:completata','noua']}));assert(!applyRules(c('preluata'),{status_not:['cerere:preluata']}));
  assert(applyRules({status:'anulata',cerere_ref:'x',expand:{cerere_ref:{stare:'refuzata'}}},{status_is:['cerere:refuzata']}));
  assert(!applyRules({status:'noua',numar:'CMD-1',cerere_ref:'x',expand:{cerere_ref:{stare:'acceptata'}}},{status_is:['cerere:acceptata']}));
  assert.match(orderHistoryFilter({id:'x',rules:{status_is:['livrat','cerere:preluata']}},[]),/status="livrat" \|\| \(numar="" && cerere_ref\.stare="preluata"\)/);
});
