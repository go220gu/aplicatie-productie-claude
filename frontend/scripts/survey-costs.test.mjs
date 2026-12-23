import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
function load(file,imports){const testModule={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module: testModule,exports:testModule.exports,require:name=>{assert(name in imports,name);return imports[name];},Date,Intl});return testModule.exports;}
const usage=load('lib/quickQuoteUsage.ts',{});
const costs=load('lib/surveyAnalysisCosts.ts',{'./quickQuoteUsage':usage});
const View=load('components/SurveyAnalysisCosts.tsx',{'react/jsx-runtime':jsx,'@/lib/quickQuoteUsage':usage,'@/lib/surveyAnalysisCosts':costs}).default;
const reported=usage.quoteResponseUsage({id:'response_fixture',model:'gpt-6.1-sol',usage:{input_tokens:100,output_tokens:20}});
const attempt=(id,state,usageIndex)=>({id,state,usageIndex,at:'2026-12-10T09:00:00Z'});

test('Old saved analyses retain individual costs without fabricated dates or extra API calls',()=>{
  const data={usage:[reported,{...reported,responseId:'second',estimatedUsd:0.001}]};
  const summary=costs.surveyAnalysisCosts(data);
  assert.equal(summary.rows.length,2);assert.equal(summary.rows[0].at,null);assert.equal(summary.rows[0].state,'recorded');assert.equal(summary.latest.cost,0.001);assert(Math.abs(summary.knownTotal-0.0014)<1e-12);assert.equal(summary.unknownCount,0);
});
test('Failed and pending requests without token usage remain unknown, not zero',()=>{
  const data={usage:[reported],analyses:[attempt('one','completed',0),attempt('two','failed',null),attempt('three','pending',null)]};
  const summary=costs.surveyAnalysisCosts(data);
  assert.equal(summary.knownCount,1);assert.equal(summary.unknownCount,2);assert.equal(summary.latest.cost,null);assert.equal(summary.knownTotal,reported.estimatedUsd);
  const html=renderToStaticMarkup(jsx.jsx(View,{data}));assert(html.includes('Ultima analiză: cost necunoscut'));assert(html.includes('Subtotal estimat cunoscut'));assert(html.includes('2 cereri fără cost complet'));assert(html.includes('Analiza #1'));assert(html.includes('Analiza #3'));
});
test('Each response includes its own estimate, model and token counts',()=>{
  const data={usage:[reported],analyses:[attempt('one','completed',0)]};
  const html=renderToStaticMarkup(jsx.jsx(View,{data}));assert(html.includes('$0.0004'));assert(html.includes('gpt-6.1-sol'));assert(html.includes('Intrare: 100 tokenuri'));assert(html.includes('Ieșire: 20 tokenuri'));assert(html.includes('Total estimat pentru acest element'));
});
test('Unknown prices and partial usage cannot silently appear as a complete total',()=>{
  const unknown=usage.quoteResponseUsage({model:'unpriced-model',usage:{input_tokens:100,output_tokens:20}});
  const summary=costs.surveyAnalysisCosts({usage:[unknown,{...reported,partial:true}],analyses:[attempt('one','completed',0),attempt('two','failed',1)]});
  assert.equal(summary.rows[0].cost,null);assert.equal(summary.unknownCount,2);assert.equal(summary.knownCount,1);
});
test('Empty upload has no made-up charge and summarizing never changes the saved ledger',()=>{
  assert.equal(renderToStaticMarkup(jsx.jsx(View,{data:{}})),'');
  const data={usage:[reported],analyses:[attempt('one','completed',0)]},before=JSON.stringify(data);costs.surveyAnalysisCosts(data);assert.equal(JSON.stringify(data),before);
});
