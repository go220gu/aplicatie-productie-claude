import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PDFDocument } from 'pdf-lib';

function load(file, imports = {}) {
  const compiledModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, { module: compiledModule, exports: compiledModule.exports, require: name => { assert(name in imports, name); return imports[name]; }, console });
  return compiledModule.exports;
}
const model = load('lib/workflowCanvas.ts');
const workflows = load('lib/workflows.ts', { './operationDependencies': load('lib/operationDependencies.ts') });
const { buildWorkflowPdf } = load('lib/workflowPdf.ts', { './workflows': workflows, './limba/jspdf': { __esModule: true, default: jsPDF }, './limba/autotable': { __esModule: true, default: autoTable } });

test('workflow zoom preserves the world point under the cursor, including round trips and limits', () => {
  const next = model.workflowZoomScroll(250, 170, 1, 1.5);
  assert.equal((next + 170) / 1.5, 420);
  assert.equal(model.workflowZoomScroll(next, 170, 1.5, 1), 250);
  assert.equal(model.workflowZoom(0.01), 0.4); assert.equal(model.workflowZoom(10), 2);
});
test('invisible grid is opt-in and remains stable at zoom-independent world coordinates and canvas boundaries', () => {
  assert.equal(model.workflowCoordinate(113.5, false), 113.5);
  assert.equal(model.workflowCoordinate(113.5, true), 120);
  assert.equal(model.workflowCoordinate(-31, true), 0);
  assert.equal(model.workflowCoordinate(5600, true), 5500);
});
test('calendar indicators follow workflow dependencies, including hidden dummy intermediates and parallel stages', () => {
  const make = (id, incoming, x, y, kind) => ({ id, incoming, x, y, kind, machineId:kind==='dummy'?'':'cnc', label:id, instructions:'', status:'idle', progress:0, machineName:id, color:'#ccc', scheduled:false, start:'',end:'',missing:false,problem:false,dependency:{state:'none',waiting:[],missing:[]} });
  const nodes=[make('finish',['dummy','print'],900,40),make('dummy',['cut'],600,40,'dummy'),make('print',[],300,180),make('cut',[],40,40)];
  const before=JSON.stringify(nodes),ordered=workflows.orderedWorkflowNodes(nodes).map(n=>n.id);
  assert.deepEqual([...ordered],['cut','print','dummy','finish']);assert.equal(JSON.stringify(nodes),before);
  assert.equal(workflows.workflowDummyColor(),workflows.workflowDummyColor('grey'));assert.notEqual(workflows.workflowDummyColor('yellow'),workflows.workflowDummyColor('green'));
});
test('workflow PDF preserves branches, complete instructions, draft marking and source data across mixed page sizes', async () => {
  const machines = [{ id: 'cnc', name: 'CNC', color: '#22c55e' }, { id: 'epson', name: 'Epson', color: '#2563eb' }];
  const nodes = [
    { id: 'a', machineId: 'cnc', label: 'Debitare', instructions: 'CARD_NOTE_ABC', x: 40, y: 40, incoming: [] },
    { id: 'b', machineId: 'epson', label: 'Print', instructions: ('Instrucțiuni detaliate și verificări.\n').repeat(35) + 'TAIL_WORKFLOW_NOTE', x: 400, y: 240, incoming: ['a'] },
    { id: 'c', machineId: 'cnc', label: 'Reunire', instructions: 'Control final', x: 50, y: 480, incoming: ['a', 'b'] },
    { id: 'dummy', kind: 'dummy', machineId: '', label: 'Etapa informativa', instructions: 'DUMMY_PDF_NOTE', x: 300, y: 480, incoming: ['a'], showOnCalendar: true },
  ];
  nodes.push(...Array.from({ length: 4 }, (_, index) => ({ ...nodes[1], id: 'extra' + index, instructions: ('Control suplimentar si instructiuni.\n').repeat(20), y: 700 + index * 160 })));
  const input = { title: 'Lucrare de test', orderNumber: '19038', client: 'Client demonstratie', machines, nodes, runtime: [{ ...nodes[0], scheduled: true, status: 'running', progress: 37, start: '2026-11-18', end: '2026-11-19' }], draft: true }, before = JSON.stringify(input);
  const doc = buildWorkflowPdf(input), bytes = doc.output('arraybuffer'), pdf = await PDFDocument.load(bytes);
  assert(pdf.getPageCount() >= 3, 'Long instructions remain readable on additional detail pages');
  assert(pdf.getPages()[0].getWidth() > pdf.getPages()[0].getHeight());
  assert(Math.abs(pdf.getPages()[0].getWidth() - 420 * 72 / 25.4) < 0.1, 'Overview stays on A3 instead of expanding to oversized sheets');
  assert(pdf.getPages()[1].getHeight() > pdf.getPages()[1].getWidth());
  assert(doc.output().includes('TAIL_WORKFLOW_NOTE')); assert(doc.output().includes('DRAFT')); assert(doc.output().includes('37%'));
  const overview = doc.internal.pages[1].join('\n');
  assert(overview.includes('CARD_NOTE_ABC'), 'Instructions are drawn on the overview cards, not only in the appendix');
  assert(overview.includes('DUMMY') && overview.includes('DUMMY_PDF_NOTE') && !overview.includes('Utilaj indisponibil'), 'Dummies export as visual cards with their instructions');
  assert(new Set(overview.match(/[0-9.]+ [0-9.]+ [0-9.]+ RG/g)).size >= 3, 'Different machines use distinct colored outlines');
  const fonts = [...overview.matchAll(/\/F\d+ ([0-9.]+) Tf/g)].map(match => Number(match[1]));
  assert(fonts.includes(13) && fonts.every(font => Number.isFinite(font) && font > 0), 'Compact header and fitted card typography are valid');
  assert(overview.includes('19038') && overview.includes('Client demonstratie') && overview.includes('Lucrare de test'), 'Overview header contains order number, client and title');
  assert.equal(JSON.stringify(input), before, 'Export never changes positions, instructions or production state');
  fs.writeFileSync(new URL('../../Test_Output/workflow-navigation-example.pdf', import.meta.url), Buffer.from(bytes));
  assert.throws(() => buildWorkflowPdf({ ...input, nodes: [] }), /operație/);
});

test('PDF maximizes a compact diagram and removes surplus canvas gaps without modifying the source', () => {
  const machines = [{ id: 'cnc', name: 'CNC', color: '#22c55e' }];
  const first = { id: 'a', machineId: 'cnc', label: 'CNC', instructions: 'Control operator', x: 40, y: 40, incoming: [] };
  const second = { ...first, id: 'b', x: 300, incoming: ['a'] };
  const input = { title: 'Test incadrare', machines, nodes: [first, second], runtime: [] };
  const fonts = doc => [...doc.internal.pages[1].join('\n').matchAll(/\/F\d+ ([0-9.]+) Tf/g)].map(match => Number(match[1]));
  const compactFont = Math.max(...fonts(buildWorkflowPdf(input)));
  const spreadFont = Math.max(...fonts(buildWorkflowPdf({ ...input, nodes: [first, { ...second, x: 5300 }] })));
  assert(compactFont > 20, 'Small workflows enlarge to use the available sheet');
  assert(Math.abs(spreadFont - compactFont) / compactFont < 0.01, 'Empty space between cards no longer reduces their print size');
  assert.equal(second.x, 300, 'PDF layout never rewrites calendar coordinates');
});

const workspace = load('lib/workflowWorkspace.ts', { './workflows': workflows });
const sampleNode = (id, x, y, extra = {}) => ({ id, machineId:'cnc',label:id,instructions:'',incoming:[],x,y,...extra });
const sampleRegion = (extra = {}) => ({ id:'zone',title:'PRODUCT_ZONE',color:'#6366f1',x:20,y:20,width:600,height:300,...extra });
test('marquee expands groups and shared snapped/clamped movement preserves relative arrangement', () => {
  const nodes=[sampleNode('a',40,40,{groupId:'g'}),sampleNode('b',300,80,{groupId:'g'}),sampleNode('c',800,40)],regions=[sampleRegion({groupId:'g'})];
  assert.deepEqual([...workspace.expandWorkspaceSelection(['a'],nodes,regions)].sort(),['a','b','zone']);
  assert(workspace.workspaceIntersects({x:50,y:50,width:10,height:10},workspace.workspaceNodeRect(nodes[0])));
  assert(!workspace.workspaceContains({x:50,y:50,width:10,height:10},regions[0]));
  const rects=[...nodes.slice(0,2).map(workspace.workspaceNodeRect),...regions];
  const delta=workspace.workspaceDelta(rects,31,35,true,nodes[0]);assert.equal(delta.x,40);assert.equal(delta.y,40);
  const clamped=workspace.workspaceDelta(rects,-500,-900,false,nodes[0]);assert.equal(clamped.x,-20);assert.equal(clamped.y,-20);
});
test('partial templates keep internal links and append independent grouped copies in free space', () => {
  const a=sampleNode('a',40,40,{binding:{type:'task',taskId:'task'},groupId:'g',locked:true}),b=sampleNode('b',300,40,{incoming:['a','external'],groupId:'g'}),other=sampleNode('external',40,400),region=sampleRegion({groupId:'g'});
  const part=workspace.selectedWorkspaceTemplate([a,b,other],[region],['a','b','zone']);
  assert.deepEqual([...part.nodes[1].incoming],['a']);assert.equal(part.nodes.length,2);
  let serial=0;const random=()=>String(++serial).padStart(15,'0'),before=JSON.stringify([a,b,other,region]);
  const result=workspace.appendWorkspaceTemplate([a,b,other],[region],part,random),copy=result.nodes.slice(3),copyRegion=result.regions[1];
  assert.equal(result.nodes.length,5);assert.equal(result.regions.length,2);assert(!copy[0].binding);assert.notEqual(copy[0].id,'a');assert.notEqual(copy[0].groupId,'g');assert.equal(copy[0].groupId,copy[1].groupId);assert.equal(copyRegion.groupId,copy[0].groupId);assert.equal(copy[0].locked,true);
  assert.equal(copy[1].incoming[0],copy[0].id);assert.equal(copy[1].x-copy[0].x,b.x-a.x);assert.equal(copyRegion.x-copy[0].x,region.x-a.x);
  const copiedBounds=workspace.workspaceBounds([...copy.map(workspace.workspaceNodeRect),copyRegion]);
  assert(![a,b,other].map(workspace.workspaceNodeRect).concat(region).some(r=>workspace.workspaceIntersects(copiedBounds,r)));
  assert.equal(JSON.stringify([a,b,other,region]),before);assert.equal(result.nodes[0],a);
  assert.throws(()=>workspace.appendWorkspaceTemplate([],[],{nodes:[]},random));
});
test('arrange leaves locked groups fixed and moves unlocked groups as rigid units', () => {
  const nodes=[sampleNode('a',500,500,{locked:true,groupId:'locked'}),sampleNode('b',760,500,{groupId:'locked'}),sampleNode('c',1200,1000,{groupId:'move'}),sampleNode('d',1480,1120,{groupId:'move',incoming:['c']})],regions=[sampleRegion({groupId:'move',x:1180,y:950})];
  const result=workspace.arrangeWorkspace(nodes,regions);
  assert.equal(result.nodes[0].x,500);assert.equal(result.nodes[1].x,760);assert.equal(result.nodes[0].y,500);
  assert.equal(result.nodes[3].x-result.nodes[2].x,280);assert.equal(result.nodes[3].y-result.nodes[2].y,120);assert.equal(result.regions[0].x-result.nodes[2].x,-20);assert.equal(result.regions[0].y-result.nodes[2].y,-50);
});
test('PDF includes titled colored regions, even in a region-only workspace', async () => {
  const region=sampleRegion(),input={title:'Zone test',machines:[],nodes:[],regions:[region],runtime:[]},before=JSON.stringify(input);
  const doc=buildWorkflowPdf(input);assert(doc.internal.pages[1].join('\n').includes('PRODUCT_ZONE'));assert.equal(JSON.stringify(input),before);
  const pdf=await PDFDocument.load(doc.output('arraybuffer'));assert(pdf.getPageCount()>=1);
});

test('workflow flags default by kind, survive independent copies and non-required steps remain transparent', () => {
  const real=sampleNode('a',40,40),dummy=sampleNode('d',300,40,{kind:'dummy',machineId:''});
  assert.equal(workflows.workflowShowsOnCalendar(real),true);assert.equal(workflows.workflowRequiresScheduling(real),true);
  assert.equal(workflows.workflowShowsOnCalendar(dummy),false);assert.equal(workflows.workflowRequiresScheduling(dummy),false);
  const optional={...real,showOnCalendar:false,requiresScheduling:false},tracked={...dummy,showOnCalendar:true,requiresScheduling:true};
  let serial=0;const copies=workflows.copyWorkflowTemplate([optional,tracked],()=>String(++serial));assert.equal(copies[0].showOnCalendar,false);assert.equal(copies[0].requiresScheduling,false);assert.equal(copies[1].requiresScheduling,true);
  const runtime=n=>({...n,machineName:n.label,color:'#ccc',scheduled:false,start:'',end:'',status:'idle',progress:0,problem:false,missing:false,dependency:{state:'none',waiting:[],missing:[]}});
  const downstream={...real,id:'b',incoming:['a']};let states=workflows.workflowStatuses([runtime(optional),runtime(downstream)]);assert.equal(states[1].dependency.state,'ready');
  states=workflows.workflowStatuses([runtime(real),runtime(downstream)]);assert.equal(states[1].dependency.state,'waiting');
});

test('clipboard image references survive templates and are embedded in the exported PDF', async () => {
  const imageId='imagefixture001',png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',region=sampleRegion({imageId,title:'CLIPBOARD_CAPTURE'});
  const input={title:'Clipboard test',nodes:[],machines:[],runtime:[],regions:[region],images:{[imageId]:png}};
  const doc=buildWorkflowPdf(input);assert(doc.output().includes('/Subtype /Image'),'PDF contains actual raster image bytes');assert(!doc.internal.pages[1].join('\n').includes('CLIPBOARD_CAPTURE'),'Image metadata is not printed as a title');assert(!doc.internal.pages[1].join('\n').split('\n').some(line=>line.trim()==='B'),'Image-only export adds no filled/stroked region border');await PDFDocument.load(doc.output('arraybuffer'));
  assert.throws(()=>buildWorkflowPdf({...input,images:{}}),/imagin/,'Incomplete image loading cannot silently produce an incomplete PDF');
  let serial=0;const copies=workspace.appendWorkspaceTemplate([],[],{nodes:[],regions:[region]},()=>String(++serial));assert.equal(copies.regions[0].imageId,imageId);assert.notEqual(copies.regions[0].id,region.id);
});
