import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
function load(file,overrides={}){const testModule={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(testModule,testModule.exports,name=>{if(name in overrides)return overrides[name];throw Error('Unexpected dependency '+name);});return testModule.exports;}
const comercial=load('../lib/comercial.ts'),helpers=load('../lib/viewHelpers.ts',{'./comercial':comercial});
/** Desface și componentele locale, ca să se vadă exact ce apare în fereastră. */
function nodes(tree,match){if(!tree||typeof tree!=='object')return [];if(typeof tree.type==='function'&&!tree.type.ui)return nodes(tree.type(tree.props),match);return [...(match(tree)?[tree]:[]),...[tree.props?.children,tree.props?.actiuni].flat(Infinity).flatMap(child=>nodes(child,match))];}
const ui=nume=>Object.assign(()=>null,{ui:nume});
function setup(rules={}){let cauta='',ales='tip',view={id:'custom',name:'Relevee',rules};const react={useState:x=>x==='tip'?[ales,v=>ales=v]:[cauta,v=>cauta=v]};const Baza=Object.fromEntries(['Alegere','Buton','Camp','Dialog','Intrare'].map(n=>[n,ui(n)]));
  const {default:Modal}=load('../components/ViewConfigModal.tsx',{'react':{...react,default:react,__esModule:true},'react/jsx-runtime':jsx,'@/components/ui/Baza':Baza,'@/lib/viewHelpers':helpers,'@/lib/comercial':comercial});
  const render=()=>Modal({editingView:view,setEditingView:next=>view=next,statusesList:[{id:'new',slug:'noua',nume:'Nouă'},{id:'r',slug:'releveu',nume:'Releveu'}],prioritiesList:[],agentiList:[],globalTags:Array.from({length:16},(_,i)=>({id:`t${i}`,nume:i?`Etichetă ${i}`:'CNC'}))});
  // Filtrul se alege în stânga, variantele lui apar în dreapta.
  const text=n=>[n].flat(Infinity).map(x=>x&&typeof x==='object'?text(x.props?.children):x??'').join('');
  const grup=titlu=>{const tab=nodes(render(),n=>n.props?.role==='tab').find(n=>text(n).startsWith(titlu));assert(tab,titlu);tab.props.onClick();return nodes(render(),n=>n.props?.role==='group'&&n.props['aria-label']===titlu)[0];};
  return {get view(){return view;},grup,bifa:(g,t)=>nodes(grup(g),n=>n.type==='label').find(l=>nodes(l,n=>n.type==='span'&&n.props.children===t).length)};}
const alege=(c,g,t)=>nodes(c.bifa(g,t),n=>n.type==='input')[0].props.onChange();
test('tipologia are Comenzi, Cereri și Relevee, iar releveul nu mai este status',()=>{
  const c=setup();alege(c,'Tipologie','Relevee');assert.deepEqual(c.view.rules.tipologie_is,['releveu']);assert(c.bifa('Tipologie','Comenzi')&&c.bifa('Tipologie','Cereri'));
  assert(helpers.applyRules({id:'rv2abcdef123456',status:'releveu'},c.view.rules));assert(!helpers.applyRules({id:'regular-order',status:'noua'},c.view.rules));
  assert.equal(setup().bifa('Statusul comenzii','Releveu'),undefined);assert(setup().bifa('Statusul comenzii','Nouă'));
  const s=setup();alege(s,'Statusul comenzii','Nouă');alege(s,'Statusul cererii','Cerere completată');assert.deepEqual(s.view.rules.status_is,['noua','cerere:completata']);
});
test('taburile salvate cu „Releveu” sau „Cerere” la statusuri arată la fel ca înainte',()=>{
  const r=helpers.normalizeRules({status_is:['noua','releveu']});assert.deepEqual([r.tipologie_is,r.status_is],[['releveu','comanda'],['noua']]);
  assert(helpers.applyRules({status:'noua'},r));assert(helpers.applyRules({status:'releveu'},r));assert(!helpers.applyRules({status:'livrat'},r));
  assert(helpers.applyRules({status:'noua'},helpers.normalizeRules({status_is:['noua']})));
});
test('căutarea în etichete păstrează ce era ales',()=>{
  const g='Departamente și oameni',c=setup();alege(c,g,'CNC');nodes(c.grup(g),n=>n.type==='input'&&n.props.type==='search')[0].props.onChange({target:{value:'etichetă 3'}});
  assert.equal(c.bifa(g,'CNC'),undefined);assert(c.bifa(g,'Etichetă 3'));assert.deepEqual(c.view.rules.tags_has,['CNC']);
});

test('cererile se filtrează după statusul lor',async()=>{
  const {applyRules}=helpers,{orderHistoryFilter}=load('../lib/orderArchive.ts',{'./orderDelivery':load('../lib/orderDelivery.ts'),'./comercial':comercial});
  const c=stare=>({status:'cerere',cerere_ref:'x',expand:{cerere_ref:{stare}}});
  assert(applyRules(c('completata'),{status_is:['cerere']}));assert(applyRules(c('completata'),{status_is:['cerere:completata']}));
  assert(!applyRules(c('preluata'),{status_is:['cerere:completata','noua']}));assert(!applyRules(c('preluata'),{status_not:['cerere:preluata']}));
  assert(applyRules({status:'anulata',cerere_ref:'x',expand:{cerere_ref:{stare:'refuzata'}}},{status_is:['cerere:refuzata']}));
  assert(!applyRules({status:'noua',numar:'CMD-1',cerere_ref:'x',expand:{cerere_ref:{stare:'acceptata'}}},{status_is:['cerere:acceptata']}));
  assert.match(orderHistoryFilter({id:'x',rules:{status_is:['livrat','cerere:preluata']}},[]),/status="livrat" \|\| \(numar="" && cerere_ref\.stare="preluata"\)/);
});
