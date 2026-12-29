import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { PDFDocument } from 'pdf-lib';
const require = createRequire(import.meta.url), cache = new Map();
function load(relative) {
  const url = new URL(relative, import.meta.url), key = url.href;
  if (cache.has(key)) return cache.get(key);
  const mod = { exports: {} }; cache.set(key, mod.exports);
  const source = ts.transpileModule(fs.readFileSync(url, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  new Function('exports', 'module', 'require', source)(mod.exports, mod, name => name === './limba/jspdf' ? require('jspdf') : name.startsWith('.') ? load('../lib/' + name.replace('./','') + '.ts') : require(name));
  return mod.exports;
}
const { BOX_MODELS, DEFAULT_BOX_DIMENSIONS: defaults, generateBox, boxLayout } = load('../lib/boxDieline.ts');
const { boxExportScene, boxSvg, boxDxf, makeBoxPdf } = load('../lib/boxDielineExport.ts');
test('dialog dismisses only a primary gesture that starts and ends on the backdrop', () => {
  const mod={exports:{}};
  const source=ts.transpileModule(fs.readFileSync(new URL('../components/BoxGeneratorModal.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  new Function('exports','module','require',source)(mod.exports,mod,name=>{
    if(name==='react') return {useState:value=>[value,()=>{}],useMemo:fn=>fn(),useRef:value=>({current:value})};
    if(name==='react/jsx-runtime') return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
    if(name==='@/lib/boxDieline') return load('../lib/boxDieline.ts');
    return {};
  });
  let closed=0;
  const {props}=mod.exports.default({onClose:()=>closed++});
  const backdrop={},input={},event=(target,pointerId=1,button=0)=>({target,currentTarget:backdrop,pointerId,button});
  props.onPointerDownCapture(event(input)); props.onPointerUpCapture(event(backdrop)); assert.equal(closed,0,'Selecting text and dragging outside must keep the dialog open');
  props.onPointerDownCapture(event(backdrop)); props.onPointerUpCapture(event(input)); assert.equal(closed,0);
  props.onPointerDownCapture(event(backdrop)); props.onPointerUpCapture(event(backdrop,2)); assert.equal(closed,0);
  props.onPointerDownCapture(event(backdrop,1,2)); props.onPointerUpCapture(event(backdrop,1,2)); assert.equal(closed,0);
  props.onPointerDownCapture(event(backdrop)); props.onPointerCancel(); props.onPointerUpCapture(event(backdrop)); assert.equal(closed,0);
  props.onPointerDownCapture(event(backdrop)); props.onPointerUpCapture(event(backdrop)); assert.equal(closed,1);
});
test('optional mailer returns: three hinges, exact bevel, complete exports', () => {
  const d = {...defaults,L:800,W:520,H:80,T:1,glue:80};
  const plain = generateBox('mailer_glue',d);
  assert.deepEqual(generateBox('mailer_glue',d,{mailerReinforced:false}),plain);
  for (const depth of [10,25,40]) for (const angle of [0,25,45,60]) {
    const box = generateBox('mailer_glue',d,{mailerReinforced:true,mailerLipDepth:depth,mailerLipAngle:angle});
    verifyGeometry(box);
    near(box.width,plain.width+2*depth); near(box.height,plain.height+depth);
    assert.equal(box.segments.filter(s=>s.kind==='fold').length,plain.segments.filter(s=>s.kind==='fold').length+3);
    const diagonal=box.segments.find(s=>s.kind==='cut' && Math.abs(Math.abs(s.a.x-s.b.x)-depth)<1e-5 && Math.abs(Math.abs(s.a.y-s.b.y)-Math.tan(angle*Math.PI/180)*depth)<1e-5);
    assert(diagonal,'Side return honours the requested cut angle');
    assert.equal((boxDxf(box).match(/\r\nLINE\r\n/g)||[]).length,box.segments.length);
    assert(!boxSvg(box).includes('stroke-dasharray'));
    assert.equal((makeBoxPdf(box).internal.pages[1].join('\n').match(/ l\n/g)||[]).length,box.segments.length);
  }
  for (const change of [{mailerLipDepth:NaN},{mailerLipDepth:0},{mailerLipDepth:500},{mailerLipAngle:90},{mailerLipAngle:80,mailerLipDepth:100}]) assert.throws(()=>generateBox('mailer_glue',d,{mailerReinforced:true,...change}));
  for (const d2 of [{...defaults,L:60,W:40,H:15,T:.5},{...defaults,L:1500,W:800,H:500,T:7}]) verifyGeometry(generateBox('mailer_glue',d2,{mailerReinforced:true,mailerLipDepth:10}));
});
test('lid glue tabs can be removed without altering the reinforced body', () => {
  const original=generateBox('tray_lid',defaults), noTabs=generateBox('tray_lid',defaults,{lidGlueTabs:false});
  verifyGeometry(noTabs);
  assert.deepEqual(noTabs.pieces[0],original.pieces[0]);
  assert.deepEqual(generateBox('tray_lid',defaults,{lidGlueTabs:true}),original);
  assert.equal(noTabs.pieces[1].segments.filter(s=>s.kind==='fold').length,4);
  assert.equal(original.pieces[1].segments.filter(s=>s.kind==='fold').length,8);
});
const near = (a,b) => assert(Math.abs(a-b)<1e-4, `${a} != ${b}`);
const pointKey = p => `${p.x.toFixed(4)},${p.y.toFixed(4)}`;
const segmentKey = (a,b) => [pointKey(a),pointKey(b)].sort().join('|');
function verifyGeometry(box) {
  assert(Number.isFinite(box.width) && box.width > 0 && Number.isFinite(box.height) && box.height > 0);
  const cuts = new Set(), all = new Set();
  for (const s of box.segments) {
    for (const p of [s.a,s.b]) { assert(Number.isFinite(p.x) && Number.isFinite(p.y)); assert(p.x >= -1e-5 && p.x <= box.width+1e-5 && p.y >= -1e-5 && p.y <= box.height+1e-5); }
    assert(Math.hypot(s.a.x-s.b.x,s.a.y-s.b.y)>1e-5);
    const key = segmentKey(s.a,s.b); assert(!all.has(key),'No duplicated cut/crease'); all.add(key); if(s.kind==='cut') cuts.add(key);
  }
  for (const contour of box.contours) {
    assert(contour.length>=3);
    let area=0;
    contour.forEach((p,i)=>{const q=contour[(i+1)%contour.length];const key=segmentKey(p,q);assert(cuts.delete(key),'Every contour edge is an exported cut, exactly once');area+=p.x*q.y-q.x*p.y;});
    assert(Math.abs(area)>1e-4,'Contours enclose a nonzero area');
  }
  assert.equal(cuts.size,0,'No cut is omitted from the closed SVG contours');
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=0;i<box.segments.length;i++)for(let j=i+1;j<box.segments.length;j++){
    const s=box.segments[i],t=box.segments[j];
    assert(!(cross(s.a,s.b,t.a)*cross(s.a,s.b,t.b)<-1e-7 && cross(t.a,t.b,s.a)*cross(t.a,t.b,s.b)<-1e-7),'Cut/fold lines must not cross inside panels');
  }
  for (const piece of box.pieces) assert(piece.segments.some(s=>s.kind==='fold'),'Each piece has fold lines');
}
for (const model of BOX_MODELS) {
  test(`${model.id}: closed geometry, complete PDF/SVG/DXF and exact millimetre scale`, async () => {
    const box=generateBox(model.id,defaults); verifyGeometry(box);
    const svg=boxSvg(box); assert(svg.includes(`width="${box.width+20}mm"`));
    assert(!svg.includes('stroke-dasharray'),'All production SVG lines are solid');
    assert(svg.includes('stroke="#ff0000"') && svg.includes('stroke="#00ff00"'));
    assert.equal((svg.match(/ Z/g)||[]).length,box.contours.length);
    assert.equal((svg.match(/<path /g)||[]).length,box.contours.length+box.segments.filter(s=>s.kind==='fold').length);
    const dxf=boxDxf(box); assert(dxf.includes('$INSUNITS\r\n70\r\n4')); assert(dxf.includes('CREASE'));
    assert.equal((dxf.match(/\r\nLINE\r\n/g)||[]).length,box.segments.length);
    const pdf=makeBoxPdf(box), document=await PDFDocument.load(pdf.output('arraybuffer'));
    assert.equal(document.getPageCount(),1); near(document.getPage(0).getWidth()*25.4/72,box.width+20);near(document.getPage(0).getHeight()*25.4/72,box.height+20);
    const operators=pdf.internal.pages[1].join('\n'); assert.equal((operators.match(/ l\n/g)||[]).length,box.segments.length);
    assert(operators.includes('0. 1. 1. 0. K'),'Cutting is native CMYK 0/100/100/0');
    assert(operators.includes('1. 0. 1. 0. K'),'Creasing is native CMYK 100/0/100/0');
    const dashOperators=operators.split('\n').filter(line=>line.endsWith(' d'));
    assert(dashOperators.length>0 && dashOperators.every(line=>line==='[] 0. d'),'All production PDF lines are solid');
  });
}
test('dimension sweep: all families, small/large boxes, calipers and flap angles',()=>{
  for (const dimensions of [defaults,{...defaults,L:60,W:40,H:15,T:.5,lidDepth:8},{...defaults,L:100,W:350,H:150,T:5,lidDepth:35},{...defaults,L:1500,W:800,H:500,T:7,lidDepth:150},{...defaults,L:90,W:60,H:300,T:1,angle:35,lidDepth:80},{...defaults,L:80,W:90,H:30,T:0,angle:0,lidDepth:15}]) {
    for (const model of BOX_MODELS) verifyGeometry(generateBox(model.id,dimensions));
  }
});
test('unusable dimensions fail before generation or export',()=>{
  for (const changes of [{L:NaN},{H:Infinity},{L:-1},{W:20},{T:15},{H:10,T:4},{angle:40},{clearance:0},{glue:0}]) assert.throws(()=>generateBox('mailer_lock',{...defaults,...changes}));
  assert.throws(()=>generateBox('tray_lid',{...defaults,lidDepth:defaults.H+1}));
  assert.doesNotThrow(()=>generateBox('rsc',{...defaults,H:15}),'Unused lid setting must not block unrelated models');
});
test('rotation, sheet margins, gap and exact-fit use the same placement in every export',()=>{
  const box=generateBox('mailer_lock',defaults);
  const sheet={width:box.height+20,height:box.width+20,margin:10,gap:5};
  const layout=boxLayout(box,sheet); assert.equal(layout.count,1);assert(layout.rotated);
  const scene=boxExportScene(box,sheet);
  for(const s of scene.segments)for(const p of [s.a,s.b])assert(p.x>=10-1e-5&&p.y>=10-1e-5&&p.x<=sheet.width-10+1e-5&&p.y<=sheet.height-10+1e-5);
  const regular=boxLayout({width:100,height:80},{width:225,height:185,margin:10,gap:5});assert.equal(regular.count,4);
  assert.equal(boxLayout({width:100,height:80},{width:220,height:180,margin:10,gap:5}).count,2);
  assert.equal(boxLayout(box,{width:50,height:50,margin:5,gap:5}).count,0);
  assert.throws(()=>boxExportScene(box,{width:50,height:50,margin:5,gap:5}));
  assert.throws(()=>boxLayout(box,{width:50,height:50,margin:30,gap:5}));
  assert.throws(()=>boxLayout(box,{width:NaN,height:50,margin:0,gap:0}));
  assert.throws(()=>boxLayout({width:0,height:5},sheet));
});
test('two-piece sets keep a real separation and lid/sleeve allowance responds to caliper',()=>{
  for(const model of ['tray_lid','drawer']){
    const box=generateBox(model,defaults);assert.equal(box.pieces.length,2);
    near(box.pieces[1].x-box.pieces[0].width,20);
    const scene=boxExportScene(box,{width:2500,height:1600,margin:10,gap:5});verifyGeometry(box);
    assert(scene.segments.length>=box.segments.length);
    assert(generateBox(model,{...defaults,T:5}).width>generateBox(model,{...defaults,T:1}).width);
  }
});
test('large PDF pages are rejected explicitly instead of silently scaling or clipping',()=>{
  const box=generateBox('rsc',{...defaults,L:2000,W:1800,H:1000});
  assert.throws(()=>makeBoxPdf(box),/5000/);assert(boxSvg(box).includes('mm'));assert(boxDxf(box).endsWith('EOF\r\n'));
});
test('flap bevel changes the geometry while retaining the same enclosing dimensions',()=>{
  const a=generateBox('mailer_glue',{...defaults,angle:0}), b=generateBox('mailer_glue',{...defaults,angle:25});
  near(a.width,b.width);near(a.height,b.height);assert.notEqual(boxSvg(a),boxSvg(b));
  verifyGeometry(a);verifyGeometry(b);
});
test('narrow rolled walls keep locking tabs on their hinge and glue tabs fit the closing panel',()=>{
  verifyGeometry(generateBox('tray_lock',{...defaults,L:60,W:30,H:30,T:3,clearance:5,angle:35}));
  const sleeve=generateBox('sleeve',{...defaults,H:15,T:.5,glue:80});
  verifyGeometry(sleeve);
  assert(sleeve.width<2*(defaults.W+.5)+2*(15+.25)+15,'The seam tab is limited by the closing wall, not an oversized requested glue value');
});
test('detached lid: four reinforced body flanges, one crease each and configurable depth',()=>{
  const box=generateBox('tray_lid',defaults), plain=generateBox('tray_glue',defaults);
  const body=box.pieces[0], lid=box.pieces[1];
  verifyGeometry(box);
  assert.equal(body.segments.filter(s=>s.kind==='fold').length-plain.pieces[0].segments.filter(s=>s.kind==='fold').length,4,'Exactly one hinge per flange, for a 90-degree fold');
  assert(body.width>plain.width && body.height>plain.height,'Returns extend the blank on all four sides');
  assert.equal(body.contours.length,1,'Returns remain part of one closed body outline');
  const deeper=generateBox('tray_lid',{...defaults,tuck:35});
  assert(deeper.pieces[0].width>body.width && deeper.pieces[0].height>body.height);
  assert.deepEqual(deeper.pieces[1].segments,lid.segments,'Reinforcing the body does not change the lid geometry');
  const small=generateBox('tray_lid',{...defaults,L:60,W:40,H:15,T:.5,lidDepth:8,tuck:100});
  verifyGeometry(small);
  const scene=boxExportScene(box,{width:2500,height:1600,margin:10,gap:5});
  for(const s of scene.segments)for(const p of [s.a,s.b])assert(p.x>=10-1e-5&&p.y>=10-1e-5&&p.x<=2490+1e-5&&p.y<=1590+1e-5);
});
