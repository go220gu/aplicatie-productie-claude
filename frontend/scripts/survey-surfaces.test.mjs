import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const mod={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(new URL('../lib/surveyPhotoSurfaces.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {validatePhotoSurfaces,validateSurfacePolygon,nextSurfaceLabel}=mod.exports;
const dimensions=[{id:'width',value:3000},{id:'height',value:2000},{id:'window-width',value:1000},{id:'window-height',value:1000}];
const wall={id:'wall',label:'S1',name:'Perete',source:{kind:'dimensions',a:'width',b:'height'},showLegend:false,color:'#f97316',polygon:[],area:999};
const window={...wall,id:'window',label:'S2',name:'Fereastră',source:{kind:'dimensions',a:'window-width',b:'window-height'}};
const net={...wall,id:'net',label:'S3',name:'Perete net',source:{kind:'formula',a:'wall',b:'window',operation:'subtract'},showLegend:true};
test('areas use millimetres → square metres; hidden sources and nested formulas recalculate without mutating input',()=>{
  const rows=validatePhotoSurfaces([net,window,wall],dimensions);assert.deepEqual(rows.map(s=>s.area),[5,1,6]);assert.equal(wall.area,999);assert.equal(rows[2].showLegend,false);assert.equal(rows[2].polygon.length,0);
  assert.equal(validatePhotoSurfaces([wall,window,net],[...dimensions.filter(d=>d.id!=='width'),{id:'width',value:4000}])[2].area,7);
  const sum={...net,id:'sum',label:'S4',source:{kind:'formula',a:'net',b:'window',operation:'add'}};assert.equal(validatePhotoSurfaces([wall,window,net,sum],dimensions)[3].area,6);assert.equal(nextSurfaceLabel(rows),'S4');
});
test('dependencies cannot be silently removed; cycles, invalid references, injected formulas and negative areas fail',()=>{
  assert.throws(()=>validatePhotoSurfaces([wall,net],dimensions),/eliminată/);assert.throws(()=>validatePhotoSurfaces([wall],dimensions.filter(d=>d.id!=='width')),/cotă eliminată/);
  assert.throws(()=>validatePhotoSurfaces([{...wall,source:{kind:'formula',a:'net',b:'window',operation:'add'}},window,net],dimensions),/circulară/);
  assert.throws(()=>validatePhotoSurfaces([wall,window,{...net,source:{...net.source,a:'window',b:'wall'}}],dimensions),/negativă/);
  assert.throws(()=>validatePhotoSurfaces([{...wall,source:{kind:'formula',a:'wall',b:'window',operation:'eval'}}],dimensions));
  assert.throws(()=>validatePhotoSurfaces([wall,{...window,label:'S1'}],dimensions));assert.throws(()=>validatePhotoSurfaces([{...wall,color:'url(javascript:foo)'}],dimensions));
  assert.throws(()=>validatePhotoSurfaces([{...wall,id:'width'}],dimensions),'Surface IDs cannot collide with dimension highlights');
  assert.deepEqual(validatePhotoSurfaces(undefined,dimensions),[]);
});
test('closed contours accept concave polygons but reject intersections, repeated points and invalid coordinates',()=>{
  const polygon=[{x:.1,y:.1},{x:.9,y:.1},{x:.5,y:.5},{x:.9,y:.9},{x:.1,y:.9}];assert.deepEqual(validateSurfacePolygon(polygon),polygon);
  for(const invalid of [[{x:0,y:0},{x:1,y:1},{x:1,y:0},{x:0,y:1}],[{x:0,y:0},{x:0,y:0},{x:1,y:1}],[{x:0,y:0},{x:1,y:0}],polygon.map((p,i)=>i===0?{x:Infinity,y:0}:p)])assert.throws(()=>validateSurfacePolygon(invalid));
  assert.equal(validatePhotoSurfaces([{...wall,polygon}],dimensions)[0].area,6,'Polygon pixels never replace real measured area');
});
