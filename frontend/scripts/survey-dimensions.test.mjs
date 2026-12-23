import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
const root=path.resolve(import.meta.dirname,'..'),cache=new Map();
function load(file){const filename=path.join(root,file);if(cache.has(filename))return cache.get(filename).exports;const testModule={exports:{}};cache.set(filename,testModule);vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module: testModule,exports:testModule.exports,require:name=>load(path.relative(root,path.resolve(path.dirname(filename),name))+'.ts'),console});return testModule.exports;}
const{reconcileSurveyDimensions:solve,setSurveyDimensionValue:enter}=load('lib/surveyDimensions.ts');
const{validateSurveyDrawing:validate,surveyFinalErrors:finalErrors}=load('lib/surveys.ts');
const wall=()=>({title:'Wall and door',view:'Frontal',confirmed:false,warnings:[],points:[{id:'p1',x:100,y:100},{id:'p2',x:100,y:900},{id:'p3',x:400,y:300},{id:'p4',x:400,y:900},{id:'p5',x:800,y:100},{id:'p6',x:800,y:900}],lines:[{id:'l1',a:'p1',b:'p2',kind:'outline'},{id:'l2',a:'p1',b:'p5',kind:'outline'},{id:'l3',a:'p5',b:'p6',kind:'outline'},{id:'l4',a:'p3',b:'p4',kind:'opening'}],dimensions:[{id:'H',label:'Wall height',a:'p1',b:'p2',axis:'vertical',value:null,required:false},{id:'U',label:'Door height',a:'p3',b:'p4',axis:'vertical',value:null,required:false},{id:'G',label:'Above door',a:'p5',b:'p3',axis:'vertical',value:null,required:true}]});
const dim=(drawing,id)=>drawing.dimensions.find(d=>d.id===id);
const filled=()=>enter(enter(wall(),'H',2300),'U',1900);

test('Small switch corners have small visible handles while overlapping touch areas pick the nearest point',()=>{
  const{surveyPointRadius:radius,nearestSurveyPoint:nearest}=load('lib/surveyPointHandles.ts');
  const points=[{id:'a',x:500,y:500},{id:'b',x:510,y:500},{id:'c',x:510,y:510},{id:'d',x:500,y:510},{id:'wall',x:900,y:900}];
  assert(radius(points[0],points,true)<10/2,'Corner markers do not fill the switch');assert(radius(points[4],points,true)>radius(points[0],points,true));
  assert.equal(nearest([...points].reverse(),501,501).id,'a');assert.equal(nearest(points,509,509).id,'c');
  assert(Number.isFinite(radius(points[0],[points[0]],true)));assert(radius(points[0],[points[0],{id:'same',x:500,y:500}],true)>0);
});

test('Typing a measurement marks it required, without changing unrelated flags',()=>{
  const result=enter(wall(),'H',2300);assert.equal(dim(result,'H').required,true);assert.equal(dim(result,'H').source,'manual');assert.equal(dim(result,'U').required,false);assert.equal(dim(result,'G').value,null);
});
test('2300 wall minus 1900 door fills 400 only through the shared floor level',()=>{
  const result=filled();assert.equal(dim(result,'G').value,400);assert.equal(dim(result,'G').source,'calculated');assert.deepEqual([...dim(result,'G').calculatedFrom].sort(),['H','U']);assert.equal(solve(result).issues.length,0);assert.equal(result.confirmed,false);
  const unconnected=wall();unconnected.points.find(p=>p.id==='p4').y=850;const noGuess=enter(enter(unconnected,'H',2300),'U',1900);assert.equal(dim(noGuess,'G').value,null,'No inferred shared base from labels or approximate photo proportions');
});
test('Calculated values follow changes and disappear if their measured basis is removed',()=>{
  const result=enter(filled(),'H',2400);assert.equal(dim(result,'G').value,500);
  const cleared=enter(result,'U',null);assert.equal(dim(cleared,'G').value,null);assert.notEqual(dim(cleared,'G').source,'calculated');assert.equal(dim(cleared,'U').required,true);
});
test('Manual overrides are retained and inconsistent sums identify the affected dimensions',()=>{
  const result=enter(filled(),'G',500),analysis=solve(result);assert.equal(dim(result,'G').value,500);assert.equal(dim(result,'G').source,'manual');assert.equal(dim(result,'G').required,true);assert(analysis.issues.length);assert(analysis.issues.some(issue=>issue.ids.includes('G')&&issue.ids.includes('H')&&issue.ids.includes('U')));assert(finalErrors({...result,confirmed:true}).length>0);
});
test('A door higher than the wall is flagged instead of producing a positive false clearance',()=>{
  const result=enter(enter(wall(),'H',1800),'U',1900);assert.equal(dim(result,'G').value,null);assert(solve(result).warnings.length>0);
});
test('Horizontal chains work in both endpoint directions',()=>{
  const drawing=wall();drawing.dimensions=drawing.dimensions.map(d=>({...d,axis:'horizontal'}));drawing.points=drawing.points.map(p=>({id:p.id,x:p.y,y:p.x}));let result=enter(enter(drawing,'H',2300),'U',1900);assert.equal(dim(result,'G').value,400);result.dimensions=result.dimensions.map(d=>d.id==='G'?{...d,a:d.b,b:d.a}:d);assert.equal(dim(solve(result).drawing,'G').value,400);
});
test('A diagonal is calculated only from known horizontal and vertical spans',()=>{
  const drawing=wall();drawing.points=[{id:'p1',x:100,y:100},{id:'p2',x:800,y:100},{id:'p3',x:800,y:800}];drawing.lines=[{id:'l1',a:'p1',b:'p2',kind:'outline'}];drawing.dimensions=[{id:'X',label:'Width',a:'p1',b:'p2',axis:'horizontal',value:300,required:true},{id:'Y',label:'Height',a:'p2',b:'p3',axis:'vertical',value:400,required:true},{id:'D',label:'Diagonal',a:'p1',b:'p3',axis:'distance',value:null,required:true}];const result=solve(drawing).drawing;assert.equal(dim(result,'D').value,500);assert(solve(enter(result,'D',550)).warnings.length>0);
});
test('Server validation preserves provenance, ignores forged calculated values and remains stable',()=>{
  const result=filled();const restored=validate(JSON.parse(JSON.stringify(result)));assert.equal(dim(restored,'G').source,'calculated');assert.equal(dim(restored,'G').value,400);
  dim(restored,'G').value=900;const recomputed=solve(restored).drawing;assert.equal(dim(recomputed,'G').value,400);
  const confirmed={...recomputed,confirmed:true};assert.equal(finalErrors(confirmed).length,0);assert.equal(JSON.stringify(solve(confirmed).drawing),JSON.stringify(confirmed));
  const manual=enter(result,'G',400);assert.equal(dim(manual,'G').source,'manual');assert.equal(dim(manual,'G').calculatedFrom,undefined);
});
test('The manual editor retains derived fields and presents conflicts without any AI controls',()=>{
  const testModule={exports:{}},imports={react:React,'react/jsx-runtime':jsx,'./SurveyCanvas':{default:()=>null},'@/lib/surveys':load('lib/surveys.ts'),'@/lib/surveyViews':load('lib/surveyViews.ts'),'@/lib/surveyManual':load('lib/surveyManual.ts'),'@/lib/operatorReportsClient':{},'@/lib/surveyDimensions':load('lib/surveyDimensions.ts'),'@/lib/surveysClient':{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'components/SurveyEditor.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module: testModule,exports:testModule.exports,require:name=>{assert(name in imports,name);return imports[name];},structuredClone,console});
  const render=drawing=>renderToStaticMarkup(jsx.jsx(testModule.exports.default,{item:{id:'fixture',state:'draft',data:{drawing,prompt:'Wall'}},onSaved:()=>{},onDirty:()=>{},onBusy:()=>{}}));
  const automatic=render(filled());assert(automatic.includes('bg-cyan-50'));assert(automatic.includes('value="400"'));assert(!automatic.includes('Analizează cu AI'));assert(automatic.includes('Proiectare'));assert(automatic.includes('Pe teren'));
  const conflict=render(enter(filled(),'G',500));assert(conflict.includes('value="500"'));assert(conflict.includes('H'));assert(conflict.includes('G'));
});
