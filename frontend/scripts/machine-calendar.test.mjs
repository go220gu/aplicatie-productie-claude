import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { PDFDocument } from "pdf-lib";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }, reportDiagnostics: true });

function load(file, imports = {}, globals = {}) {
  imports={
    '@/components/CalendarWorkDragHandle':{default:()=>null},
    "@/components/OperationMilestoneSlider":{default:()=>null},
    '@/lib/calendarOrderStatus':{reportCalendarProductionStatus:async()=>{}},
    '@/lib/workflows':{workflowDummyColor:()=> '#64748b',workflowDummyLabel:()=> 'Neinceput'},
    '@/context/QuickProgressProvider':{useQuickProgress:()=>({allowed:false,busy:false,cycle:async()=>{}})},
    '@/lib/productionTaskTargets':{machineProductionTarget:order=>order.id},
    '@/lib/saveFeedback':{allowAppNavigation:()=>true},
    '@/components/WorkflowIssueResolveButton':{default:()=>null},
    '@/components/MachineBarTitle':{default:()=>null},
    '@/components/MachineBarLayout':{useMachineBarRows:()=>({rowFor:()=>1,setRow:()=>{}}),MachineBarSettings:()=>null},
    '@/context/AppFeaturesProvider':{useAppFeature:()=>false,FeatureGate:({children})=>children},
    '@/lib/workflowClient':{workflowRequest:async()=>({handled:false}),signalWorkflow:()=>{}},
    '@/context/WorkflowProvider':{useWorkflowContext:()=>null,useWorkflow:()=>({context:null,view:undefined})},
    '@/components/WorkflowControls':{WorkflowOverview:({fallback})=>fallback||null,WorkflowJobHeading:({title,client,number,standalone})=>React.createElement('div',null,standalone?title:client,number,title),WorkflowButtons:()=>null},
    '@/context/OperationDependenciesProvider':{useOperationDependenciesContext:()=>null},
    '@/context/MaterialAvailabilityProvider':{useMaterialAvailabilityContext:()=>null},
    '@/context/CalendarProductionProvider':{useCalendarProductionContext:()=>null},
    '@/components/OperationDependencies':{DependencyBadge:()=>null,DependencySettingsButton:()=>null},
    '@/components/CalendarProductionIndicator':{default:()=>null},
    ...imports};
  const compiledModule = { exports: {} };
  const result = compile(read(file));
  assert.equal(result.diagnostics.length, 0, `${file}: syntax`);
  vm.runInNewContext(result.outputText, {
    exports: compiledModule.exports, module: compiledModule, Date, setTimeout, clearTimeout, Element:class{}, ...globals,
    require: (name) => { if(name==='@/lib/surveyToolShortcuts')return load('lib/surveyToolShortcuts.ts');assert(name in imports, `Unexpected dependency: ${name}`); return imports[name]; },
  });
  return compiledModule.exports;
}

const refreshWork = load("lib/refreshWork.ts");
const uiCustomization = load("lib/uiCustomization.ts");
const week = load("lib/calendarWeek.ts");
const calendarWindows = load("lib/calendarWindows.ts", { '@/lib/calendarWeek': week });
const helpers = load("lib/machineCalendar.ts", { "@/lib/calendarWeek": week });
test('calendar operation editor includes workflow tasks linked to the order without changing their edit targets', () => {
  const machines = [{ id: 'cnc', nume: 'CNC' }, { id: 'zund', nume: 'Zund' }];
  const command = { id: 'command', planificare_resurse: { CNC: { progress: 25 } } };
  const zund = { id: 'machine-task:zund-job', _workflowOrderId: 'command', planificare_resurse: { Zund: { progress: 50 } } };
  const unrelated = { id: 'machine-task:other', _workflowOrderId: 'other-command', planificare_resurse: { Zund: { progress: 90 } } };
  const rows = helpers.machineOperationsByOrder([command, zund, unrelated], machines, [{ id: 'command' }, { id: 'command' }]).get('command');
  assert.deepEqual(plain(rows.map(task => [task.machine.nume, task.order.id, task.key, task.plan.progress])), [
    ['CNC', 'command', 'CNC', 25], ['Zund', 'machine-task:zund-job', 'Zund', 50],
  ]);
  assert.equal(rows[1].plan, zund.planificare_resurse.Zund, 'Edits address the standalone operation, not a copied command plan');
});
test('calendar operation index includes linked-only jobs, source task targets and expanded legacy plans', () => {
  const machines = [{ id: 'cnc', nume: 'CNC' }];
  const linked = { id: 'job', _workflowOrderId: 'command', planificare_resurse: { CNC: { progress: 10 } } };
  const child = { id: 'child', _linkTargetId: 'machine-task:root', planificare_resurse: { CNC: { progress: 20 } } };
  const expanded = { id: 'legacy', in_productie: true, planificare_resurse: { CNC: { progress: 30 } } };
  const index = helpers.machineOperationsByOrder([linked, child], machines, [{ id: 'command' }, { id: 'machine-task:root' }, { id: 'legacy', expanded }]);
  assert.equal(index.get('command')[0].order.id, 'job');
  assert.equal(index.get('machine-task:root')[0].order.id, 'child');
  assert.equal(index.get('legacy')[0].plan.progress, 30);
  assert.equal(index.has('job'), false, 'Only visible calendar targets are indexed');
});
const standalone = load("lib/machineStandaloneTasks.ts", { "@/lib/machineCalendar": helpers });
const machineClones = load("lib/machineClone.ts", {"@/lib/machineCalendar":helpers});
const folderPaths = load("lib/serverFolderPath.ts");
const serverPaths = load("lib/serverPaths.ts");
const operatorAlertSettings = load("lib/operatorAlertSettings.ts", {"@/lib/serverPaths":serverPaths});
const machines = [
  { id: "cnc", nume: "CNC", expand: { linked_operators: [{ user_associated: "operator" }] } },
  { id: "cnc1", nume: "CNC_1" },
];
const iso = (day) => new Date(`${day}T12:00:00`).toISOString();
const order = (plan = {}) => ({ id: "order", client: "Client", titlu: "Comanda", tags_utilaje: ["CNC_1"], planificare_resurse: plan });

function calendar(records, options = {}) {
  const database = new Map(records.map((record) => [record.id, structuredClone(record)]));
  const standaloneDatabase = new Map((options.standalone || []).map((record) => [record.id, structuredClone(record)]));
  const writes = [], workflowRequests = [];
  const effects = [], subscriptions = [];
  let unsubscribed = 0;
  const states = [machines, options.loaded || records, [], "", false];
  let stateIndex = 0;
  const api = {
    authStore: { record: { id: "operator" } },
    filter: (filter, params) => { assert.equal(typeof params.query, "string"); return filter; },
    collection: (name) => ({
      getList: async (page, perPage, query) => { assert.equal(name, "comenzi"); assert.equal(query.requestKey, null); assert(query.filter.includes("?~")); return { items: structuredClone([...database.values()]) }; },
      getOne: async (id) => { assert(["comenzi", "calendar_entries"].includes(name)); return structuredClone((name === "comenzi" ? database : standaloneDatabase).get(id)); },
      update: async (id, change) => {
        assert(["comenzi", "calendar_entries"].includes(name));
        if (name === 'comenzi' && options.failOrderWrite) throw Error('Order write failed');
        const target = name === "comenzi" ? database : standaloneDatabase;
        writes.push({ collection: name, id, change: structuredClone(change) });
        const updated = { ...target.get(id), ...structuredClone(change) };
        target.set(id, updated); return updated;
      },
      create: async (data) => {
        assert.equal(name, "calendar_entries", "Free tasks must not create fictitious orders");
        const record = { id: `free-${standaloneDatabase.size}`, ...structuredClone(data) };
        standaloneDatabase.set(record.id, record); writes.push({ collection: name, id: record.id, change: record }); return record;
      },
      delete: async (id) => { assert.equal(name, "calendar_entries"); if(options.failDelete)throw Error('Cleanup failed'); standaloneDatabase.delete(id); },
      getFullList: async () => structuredClone(name === "global_tags" ? machines : name === "calendar_entries" ? [...standaloneDatabase.values()] : [...database.values()]),
      subscribe: async (topic, callback) => { subscriptions.push({ name, topic, callback }); return () => { unsubscribed++; }; },
    }),
  };
  const react = {
    useState: (initial) => { const index = stateIndex++; return [states[index] ?? initial, (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }]; },
    useRef: (value) => ({ current: value }), useEffect: (effect) => { effects.push(effect); }, useCallback: (fn) => fn, useMemo: (fn) => fn(),
  };
  const { useMachineCalendar: initializeCalendar } = load("hooks/useMachineCalendar.ts", { "@/lib/refreshWork": refreshWork, react, "@/lib/pocketbase": { default: api }, "@/lib/machineCalendar": helpers, "@/lib/machineStandaloneTasks": standalone, "@/lib/serverPaths": serverPaths, "@/lib/machineClone": machineClones, "@/lib/calendarOperationActions": {}, '@/context/AppFeaturesProvider': { useAppFeature: id => id === 'operationDependencies' && !!options.workflow }, '@/lib/workflowClient': { signalWorkflow: () => {}, workflowRequest: async body => { workflowRequests.push(body); if (body.action === 'read') return [structuredClone(options.workflow)]; if (options.workflowRequest) return options.workflowRequest(body, standaloneDatabase); throw Error('Unexpected workflow action'); } } });
  const hook = initializeCalendar(true, "operator");
  const mountedEffects = effects.map(effect => { let started = false, cleanup; return () => { if (!started) { started = true; cleanup = effect(); } return cleanup; }; });
  mountedEffects.at(-1)(); // Mount the load worker, as React does before user actions.
  return { workflowRequests, hook, database, standaloneDatabase, writes, states, effects: mountedEffects, subscriptions, unsubscribed: () => unsubscribed };
}

test("machine names are exact, with longest match for names containing underscores", () => {
  const plan = { CNC: {}, CNC__operatie: {}, CNC_1: {}, CNC_1__operatie: {}, CNC2: {} };
  assert.deepEqual(plain(helpers.machinePlanKeys(plan, "CNC", ["CNC", "CNC_1"])), ["CNC", "CNC__operatie"]);
});

test("both administrator assignment paths resolve the operator", () => {
  assert.deepEqual(plain(helpers.machinesForOperator(machines, "operator", ["cnc1"])), ["CNC", "CNC_1"]);
  assert.deepEqual(plain(helpers.machinesForOperator(machines, "other", [])), []);
});

test("day drawer and long calendar show the same inclusive multi-day operations", () => {
  const records = [order({ CNC: { start: iso("2026-10-19"), end: iso("2026-10-21"), progress: 25, status: "running" } })];
  for (const day of ["2026-10-19", "2026-10-20", "2026-10-21"]) assert.equal(helpers.machineTasksForDay(records, machines[0], day, ["CNC", "CNC_1"], "2026-10-19").length, 1);
  assert.equal(helpers.machineTasksForDay(records, machines[0], "2026-10-22", ["CNC", "CNC_1"], "2026-10-19").length, 0);
});

test("rescheduling preserves duration across DST and preserves operator state", () => {
  const result = helpers.moveMachinePlan({ start: iso("2026-10-23"), end: iso("2026-10-26"), progress: 60, status: "problem", problem_desc: "Material" }, "2026-10-30", 2);
  assert.equal(helpers.machineDay(result.start), "2026-10-30");
  assert.equal(helpers.machineDay(result.end), "2026-11-02");
  assert.equal(result.progress, 60); assert.equal(result.status, "problem"); assert.equal(result.problem_desc, "Material");
});

test("assigning an order creates the operator plan and production flag without touching its main-calendar card", async () => {
  const { hook, database, writes } = calendar([order()]);
  await hook.schedule("order", "cnc", "2026-10-19");
  const saved = database.get("order");
  assert.equal(saved.in_productie, true); assert.deepEqual(saved.tags_utilaje, ["CNC_1", "CNC"]);
  assert.equal(helpers.machineDay(saved.planificare_resurse.CNC.start), "2026-10-19");
  assert.equal(saved.planificare_resurse.CNC.progress, 0); assert.equal(writes.length, 1);
});

test("replanning reads fresh progress and preserves other machines and legacy metadata", async () => {
  const stale = order({ CNC: { progress: 10, status: "idle" } });
  const fresh = order({ CNC: { start: iso("2026-10-19"), end: iso("2026-10-20"), progress: 75, status: "running", metadata: "keep" }, CNC_1: { progress: 30 } });
  const { hook, database } = calendar([fresh], { loaded: [stale] });
  await hook.schedule("order", "cnc", "2026-10-23", "CNC");
  const saved = database.get("order").planificare_resurse;
  assert.equal(saved.CNC.progress, 75); assert.equal(saved.CNC.status, "running"); assert.equal(saved.CNC.metadata, "keep");
  assert.equal(helpers.machineDay(saved.CNC.end), "2026-10-24"); assert.deepEqual(saved.CNC_1, fresh.planificare_resurse.CNC_1);
});

test("a repeated drop uses the existing operation instead of duplicating it", async () => {
  const { hook, database } = calendar([order({ CNC: { progress: 35, status: "paused" } })]);
  await hook.schedule("order", "cnc", "2026-10-20");
  assert.deepEqual(Object.keys(database.get("order").planificare_resurse), ["CNC"]);
  assert.equal(database.get("order").planificare_resurse.CNC.progress, 35);
});

test("ambiguous operations require choosing an individual task", async () => {
  const { hook, writes } = calendar([order({ CNC: {}, CNC__second: {} })]);
  await assert.rejects(hook.schedule("order", "cnc", "2026-10-20")); assert.equal(writes.length, 0);
  await hook.schedule("order", "cnc", "2026-10-20", "CNC__second"); assert.equal(writes.length, 1);
});

test("delivered orders can be placed while invalid dates and stale operations remain rejected", async () => {
  let fixture = calendar([{ ...order(), status: "livrat" }]);
  await fixture.hook.schedule("order", "cnc", "2026-10-20"); assert.equal(fixture.database.get("order").status,"livrat");
  fixture = calendar([order()]);
  await assert.rejects(fixture.hook.schedule("order", "cnc", "invalid"));
  await assert.rejects(fixture.hook.schedule("order", "cnc", "2026-10-20", "removed")); assert.equal(fixture.writes.length, 0);
});

test("editing the period and removing an operation preserve the other machine", async () => {
  const fixture = calendar([order({ CNC: { progress: 80 }, CNC_1: { progress: 40 } })]);
  await fixture.hook.changeDates("order", "CNC", "2026-10-19", "2026-10-22");
  assert.equal(fixture.database.get("order").planificare_resurse.CNC.progress, 80);
  await assert.rejects(fixture.hook.changeDates("order", "CNC", "2026-10-22", "2026-10-19"));
  await fixture.hook.removeTask("order", "CNC");
  assert.deepEqual(fixture.database.get("order").planificare_resurse, { CNC_1: { progress: 40 } });
});

test("operator receives each operation separately and overdue work only on today", () => {
  const records = [order({ CNC: { start: iso("2026-10-18"), end: iso("2026-10-18"), status: "running" }, CNC__later: { start: iso("2026-10-20"), end: iso("2026-10-20"), status: "idle" }, CNC_1: { start: iso("2026-10-19") } })];
  const today = new Date("2026-10-19T12:00:00");
  assert.deepEqual(plain(helpers.tasksForMachineOperator(records, "CNC", today, ["CNC", "CNC_1"], today).map((task) => task._machineKey)), ["CNC"]);
  assert.deepEqual(plain(helpers.tasksForMachineOperator(records, "CNC", new Date("2026-10-20T12:00:00"), ["CNC", "CNC_1"], today).map((task) => task._machineKey)), ["CNC__later"]);
});

test("status appearance and progress agree with operator states", () => {
  for (const status of ["idle", "running", "paused", "problem", "finished"]) assert(helpers.machineStatus(status).card);
  assert.equal(helpers.machineProgress({ status: "finished", progress: 30 }), 100);
  assert.equal(helpers.machineProgress({ progress: 130 }), 100); assert.equal(helpers.machineProgress({ progress: -5 }), 0);
});

test("Gantt ignores cancelled drops and preserves hidden orders after a valid move", () => {
  const saved = [];
  const { handleDragEnd } = extracted("app/productie/page.tsx", ["handleDragEnd"], {
    filteredTasks: ["a", "b"].map(id => ({ id, originalId: id, isCustomParent: true })),
    customOrder: ["a", "b", "hidden"], sortBy: "custom",
    arrayMove: (items, from, to) => {
      const next = [...items];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    },
    setCustomOrder: order => saved.push([...order]),
    saveGanttPrefs: prefs => saved.push([...prefs.ganttCustomOrder]),
  });
  const active = { id: "a" };
  for (const over of [null, active, { id: "missing" }]) handleDragEnd({ active, over });
  assert.deepEqual(saved, []);
  handleDragEnd({ active, over: { id: "b" } });
  assert.deepEqual(saved, [["b", "a", "hidden"], ["b", "a", "hidden"]]);
});

function extracted(file, names, context) {
  context.dependenciesEnabled ??= false;
  const source = read(file);
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const parts = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(ast))) parts.push(`const ${node.getText(ast)};`);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(parts.length, names.length);
  context.reportCalendarProductionStatus ||= async () => {};
  vm.runInNewContext(compile(`${parts.join("\n")}\nglobalThis.handlers = {${names.join(",")}};`).outputText, context);
  return context.handlers;
}

test("actual calendar drop handler schedules a copy and does not move the source card", async () => {
  const calls = [], alerts = [];
  const handlers = extracted("app/calendar/page.tsx", ["handleDragEnd"], {
    machineDragRef: {current:null}, machineTaskFromDragId: helpers.machineTaskFromDragId, setDraggingEntry: () => {}, setDraggingMachineTask: () => {}, setDraggingSearchOrder: () => {}, draggingMachineTask: null, isReadOnly: false, dndBusy: false,
    machineCalendar: { busy: false, schedule: async (...args) => calls.push(args) }, alert: (message) => alerts.push(message),
  });
  const drop = { id: "drop", data: { current: { machineCalendarDrop: true, machineId: "cnc", day: "2026-10-19" } } };
  await handlers.handleDragEnd({ active: { data: { current: { entry: { id: "calendar-card", comanda: "order" } } } }, over: drop });
  assert.deepEqual(calls, [["order", "cnc", "2026-10-19", undefined]]);
  await handlers.handleDragEnd({ active: { data: { current: { entry: { id: "note", text: "Not a real order" } } } }, over: drop });
  assert.equal(calls.length, 1); assert.equal(alerts.length, 1);
  await handlers.handleDragEnd({ active: { data: { current: { machineSearchOrder: { id: "outside-calendar" } } } }, over: { ...drop, data: { current: { machineCalendarDrop: true, machineId: "cnc", day: "2026-10-23" } } } });
  assert.deepEqual(calls[1], ["outside-calendar", "cnc", "2026-10-23", undefined]);
  await handlers.handleDragEnd({ active: { data: { current: { machineSearchOrder: { id: "outside-calendar" } } } }, over: { id: "main-calendar", data: { current: {} } } });
  assert.equal(calls.length, 2, "Search results can only be assigned to machine days");
});

test('machine-name drop exposes the selected date and accepts orders and standalone jobs without reordering the bar', async () => {
  let destination;
  const {default:Chip}=load('components/MachineBarChip.tsx',{
    react:{useEffect:()=>{},useRef:()=>({current:null}),useState:()=>[null,()=>{}],useSyncExternalStore:(_subscribe,_client,server)=>server()},
    'react/jsx-runtime':jsxRuntime,'lucide-react':{},
    '@dnd-kit/core':{useDraggable:()=>({}),useDroppable:options=>{destination=options;return{};}},
  });
  const props={id:'cnc',name:'CNC',disabled:false,onEnter:()=>{},onLeave:()=>{}};
  Chip({...props,dropDay:'2026-10-23'});
  assert.deepEqual(plain(destination.data),{machineBarId:'cnc',machineCalendarDrop:true,machineId:'cnc',day:'2026-10-23'});
  const calls=[],context={machineDragRef:{current:null},machineTaskFromDragId:()=>null,setDraggingEntry:()=>{},setDraggingMachineTask:()=>{},setDraggingSearchOrder:()=>{},isReadOnly:false,dndBusy:false,shiftDownRef:{current:false},
    machineCalendar:{busy:false,orders:[],machines,schedule:async(...args)=>calls.push(args),reorderMachines:()=>assert.fail('A work card must never reorder machines')},alert:message=>assert.fail(message)};
  const {handleDragEnd}=extracted('app/calendar/page.tsx',['handleDragEnd'],context);
  const over={id:destination.id,data:{current:destination.data}};
  await handleDragEnd({active:{id:'entry:card',data:{current:{entry:{comanda:'order'}}}},over});
  const task={order:{id:'machine-task:free'},machine:machines[0],key:'CNC__task_1',plan:{}};
  await handleDragEnd({active:{id:'machine-task:free',data:{current:{machineTask:task}}},over});
  assert.deepEqual(calls,[['order','cnc','2026-10-23',undefined],['machine-task:free','cnc','2026-10-23','CNC__task_1']]);
  context.isReadOnly=true;
  await handleDragEnd({active:{id:'entry:card',data:{current:{entry:{comanda:'order'}}}},over});
  assert.equal(calls.length,2,'Read-only views cannot schedule via a machine name');
  Chip(props);
  assert.deepEqual(plain(destination.data),{machineBarId:'cnc'},'Without an editable date only bar reordering remains available');
});

test('Alt activates window transfer without starting local drag on the same handle', () => {
  const {default:Handle}=load('components/CalendarWorkDragHandle.tsx',{'@dnd-kit/core':{},'react/jsx-runtime':jsxRuntime,'lucide-react':{GripVertical:()=>null}});
  const calls = [];
  const handle = Handle({listeners:{onMouseDown:()=>calls.push('local')},onWindowDrag:()=>calls.push('window')});
  const event = {button:0,altKey:true,currentTarget:{},stopPropagation(){}};
  handle.props.onMouseDown(event);
  assert.equal(event.currentTarget.draggable,true);
  handle.props.onDragStart(event);
  handle.props.onDragEnd(event);
  assert.equal(event.currentTarget.draggable,false);
  handle.props.onMouseDown({...event,altKey:false});
  assert.deepEqual(calls,['window','local']);
});

test('work drag handle forwards mouse, touch and pointer sensors without opening the card editor', () => {
  const {default:Handle}=load('components/CalendarWorkDragHandle.tsx',{'@dnd-kit/core':{},'react/jsx-runtime':jsxRuntime,'lucide-react':{GripVertical:()=>null}});
  const calls=[];
  const listeners=Object.fromEntries(['onMouseDown','onTouchStart','onPointerDown','onKeyDown'].map(name=>[name,()=>calls.push(name)]));
  const handle=Handle({attributes:{role:'button'},listeners,setActivatorNodeRef:()=>{}});
  let stopped=0,prevented=0;
  const event={stopPropagation:()=>stopped++,preventDefault:()=>prevented++};
  for(const name of Object.keys(listeners)) handle.props[name](event);
  handle.props.onClick(event);handle.props.onContextMenu(event);
  assert.deepEqual(calls,Object.keys(listeners));assert.equal(stopped,6);assert.equal(prevented,2);
  assert.equal(handle.props.draggable,undefined,'The local grip must not replace the native cross-window arrow');
});

test('waiting shelf transfers survive losing live drag metadata when the drawer auto-hides', async () => {
  const source = {id:'waiting',day:week.CALENDAR_SHELF_DAY,slot:2,comanda:'order',notes:'Keep notes',color:'montaj'};
  const writes=[], alerts=[]; let reloads=0;
  const context={
    machineDragRef:{current:{id:'entry:waiting',entry:source}},
    machineTaskFromDragId:()=>null,
    setDraggingEntry:()=>{},setDraggingMachineTask:()=>{},setDraggingSearchOrder:()=>{},
    isReadOnly:false,dndBusy:false,machineCalendar:{busy:false,orders:[],machines:[]},
    parseCellDropId:id=>{const [,dayKey,slot]=id.split(':');return {dayKey,slot:Number(slot)};},
    isShelfDay:week.isShelfDay,rangeKeys:['2026-10-19'],firstFreeSlot:week.firstFreeSlot,
    entriesByDay:{'2026-10-19':[{id:'occupied',slot:0}]},setDndBusy:()=>{},
    pb:{collection:name=>{assert.equal(name,'calendar_entries');return {update:async(id,change)=>writes.push({id,...change})};}},
    loadEntries:async()=>{reloads++;},alert:message=>alerts.push(message),
  };
  const {handleDragEnd}=extracted('app/calendar/page.tsx',['handleDragEnd'],context);
  const event={active:{id:'entry:waiting',data:{current:{}}},over:{id:'cell:2026-10-19:4',data:{current:{}}}};
  await handleDragEnd(event);
  assert.deepEqual(plain(writes),[{id:'waiting',day:'2026-10-19',slot:1}]);
  assert.equal(reloads,1);assert.equal(context.machineDragRef.current,null);assert.deepEqual(alerts,[]);
  context.machineDragRef.current={id:'entry:another',entry:source};
  await handleDragEnd(event);assert.equal(writes.length,1,'A stale snapshot must never move another card');
});

function operatorFixture() {
  const db = order({ CNC: { start: iso("2026-10-19"), end: iso("2026-10-23"), status: "running", progress: 40 }, CNC__second: { start: iso("2026-10-19"), end: iso("2026-10-24"), status: "idle", progress: 20 }, CNC_1: { progress: 55 } });
  const task = { ...structuredClone(db), _machineKey: "CNC__second" };
  const completions = [], writes = [];
  const context = {
    postponeLock: { current: false },
    Date, currentDate:new Date("2026-10-20T12:00:00"),today:"2026-10-20",toLocalDateStr:week.toLocalDateStr,machineCarryoverInfo:helpers.machineCarryoverInfo, selectedUtilaj: "CNC", tasksInCurs: [{ ...structuredClone(db), _machineKey: "CNC" }, task], tasksFinalizate: [],
    pb: {
      authStore: { model: { id: "operator" } }, collection: (name) => ({
        getOne: async () => structuredClone(db),
        update: async (id, change) => { assert.equal(id, db.id); Object.assign(db, structuredClone(change)); writes.push(change); },
        create: async () => { assert.equal(name, "comentarii"); },
      }),
    },
    saveCompletionToHistory: async (record, key) => completions.push([record.id, key]),
    sendFromRule: async () => {}, showToast: () => {}, fetchTasks: () => {},
    alert: (message) => { throw Error(message); }, console,
  };
  const handlers = extracted("app/operator/page.tsx", ["operatorTaskId", "updateOrderInDb", "updateTaskStatus", "handleStart", "handlePause", "handleFinish", "handleProgress", "getTaskInfo"], context);
  return { db, task, context, handlers, completions, writes };
}

test("operator Start pauses the other operation and updates exactly the chosen machine key", async () => {
  const fixture = operatorFixture();
  await fixture.handlers.handleStart(fixture.task);
  assert.equal(fixture.db.planificare_resurse.CNC.status, "paused");
  assert.equal(fixture.db.planificare_resurse.CNC__second.status, "running");
  assert.equal(fixture.db.planificare_resurse.CNC_1.progress, 55);
  assert.equal(fixture.handlers.getTaskInfo(fixture.task).activeKey, "CNC__second");
});

test("operator Finish keeps scheduled dates and creates the completion for that operation", async () => {
  const fixture = operatorFixture();
  await fixture.handlers.handleFinish(fixture.task);
  assert.equal(fixture.db.planificare_resurse.CNC__second.progress, 100);
  assert.equal(fixture.db.planificare_resurse.CNC__second.status, "finished");
  assert.equal(fixture.db.planificare_resurse.CNC__second.end, iso("2026-10-24"));
  assert.deepEqual(fixture.completions, [["order", "CNC__second"]]);
});

test("operator progress and problem updates retain other machine states", async () => {
  const fixture = operatorFixture();
  await fixture.handlers.handleProgress(fixture.task, 10);
  assert.equal(fixture.db.planificare_resurse.CNC__second.progress, 30);
  await fixture.handlers.updateTaskStatus(fixture.task, "problem", { problem_desc: "Material lipsa" }, "Problem");
  assert.equal(fixture.db.planificare_resurse.CNC__second.status, "problem");
  assert.equal(fixture.db.planificare_resurse.CNC__second.problem_desc, "Material lipsa");
  assert.equal(fixture.db.planificare_resurse.CNC.progress, 40);
});

test("operator slider percentage persists without changing other machines, status or dates", async () => {
  const fixture = operatorFixture();
  const before = structuredClone(fixture.db.planificare_resurse.CNC__second);
  const chosenPercentage = 37;
  await fixture.handlers.handleProgress(fixture.task, chosenPercentage - before.progress);
  assert.equal(fixture.db.planificare_resurse.CNC__second.progress, chosenPercentage);
  assert.equal(fixture.db.planificare_resurse.CNC__second.status, before.status);
  assert.equal(fixture.db.planificare_resurse.CNC__second.start, before.start);
  assert.equal(fixture.db.planificare_resurse.CNC__second.end, before.end);
  assert.equal(fixture.db.planificare_resurse.CNC_1.progress, 55);
});

test("realtime operator updates refresh the data shared by drawers, dedicated calendar and main cards", async () => {
  const fixture = calendar([order({ CNC: { progress: 10, status: "idle" } })]);
  const cleanup = fixture.effects.map((effect) => effect()).filter((value) => typeof value === "function");
  await new Promise(setImmediate);
  fixture.database.get("order").planificare_resurse.CNC = { progress: 75, status: "problem" };
  fixture.subscriptions.find((subscription) => subscription.name === "comenzi").callback({ action: "update" });
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.equal(fixture.states[1][0].planificare_resurse.CNC.progress, 75);
  assert.equal(fixture.states[1][0].planificare_resurse.CNC.status, "problem");
  cleanup.forEach((dispose) => dispose());
  assert.equal(fixture.unsubscribed(), 3, "Only this hook's own subscriptions are removed");
});

test("simultaneous drops cannot overwrite each other's JSON plan", async () => {
  const fixture = calendar([order()]);
  const results = await Promise.allSettled([
    fixture.hook.schedule("order", "cnc", "2026-10-19"),
    fixture.hook.schedule("order", "cnc1", "2026-10-19"),
  ]);
  assert.equal(results[0].status, "fulfilled"); assert.equal(results[1].status, "rejected");
  assert.equal(fixture.writes.length, 1);
});

test("administrator can activate a defined machine through the shared team editor",async()=>{
 const writes=[];let saved;
 const pb={collection:name=>{assert.equal(name,'global_tags');return{create:async data=>{saved={...data};writes.push(plain(data));return saved},getOne:async()=>saved,update:async(id,data)=>{saved={id,...data};writes.push(plain(saved));return saved}}}};
 const tools=load('lib/teamMachines.ts',{'./warehouseSaving':{createWarehouseRecord:async(client,collection,_kind,payload)=>{await client.collection(collection).create({id:'cnc',...payload});return'cnc'}}});
 const draft=tools.teamTagDraft(null);draft.nume=' CNC ';draft.activ=true;await tools.saveTeamTag(pb,null,draft,{},true);
 assert.equal(writes[0].nume,'CNC');assert.equal(writes[0].activ,true);draft.activ=false;await tools.saveTeamTag(pb,'cnc',draft,{},true);assert.equal(writes[1].activ,false);
 assert(read('app/admin/tags/page.tsx').includes('/admin/team-machines'));
});

const freeInput = { machineId: "cnc", title: "Proba fara comanda", details: "Material: MDF\nVerificare dimensiuni", serverPath: "\\\\server-demo\\productie\\Probe", start: "2026-10-19", end: "2026-10-21" };

test("free tasks persist title, multiline details and UNC path without creating an order", async () => {
  const fixture = calendar([]);
  await fixture.hook.saveStandalone(freeInput);
  assert.equal(fixture.database.size, 0); assert.equal(fixture.standaloneDatabase.size, 1);
  const record = [...fixture.standaloneDatabase.values()][0];
  const metadata = standalone.standaloneMetadata(record);
  assert.equal(record.text, freeInput.title); assert.equal(metadata.details, freeInput.details); assert.equal(metadata.serverPath, freeInput.serverPath);
  const task = standalone.standaloneTasksAsOrders([record], machines)[0];
  assert.equal(task._standaloneTaskId, record.id); assert.equal(task.manual_path, freeInput.serverPath);
  assert.equal(helpers.machineTasksForDay([task], machines[0], "2026-10-20", ["CNC", "CNC_1"]).length, 1);
  assert(fixture.writes.every((write) => write.collection === "calendar_entries"));
});

test("editing and moving a free task retain the latest operator progress, details and server path", async () => {
  const record = { id: "free", ...standalone.standaloneTaskPayload(freeInput) };
  Object.assign(record, standalone.standalonePlanPayload(record, { status: "running", progress: 55 }));
  const fixture = calendar([], { standalone: [record] });
  await fixture.hook.saveStandalone({ ...freeInput, title: "Titlu editat" }, "free");
  await fixture.hook.schedule("machine-task:free", "cnc1", "2026-10-25");
  const saved = fixture.standaloneDatabase.get("free"), data = standalone.standaloneMetadata(saved);
  assert.equal(saved.group_id, "machine-task:cnc1"); assert.equal(saved.text, "Titlu editat");
  assert.equal(data.plan.progress, 55); assert.equal(data.plan.status, "running");
  assert.equal(data.details, freeInput.details); assert.equal(data.serverPath, freeInput.serverPath);
  assert.equal(helpers.machineDay(data.plan.start), "2026-10-25"); assert.equal(helpers.machineDay(data.plan.end), "2026-10-27");
  await fixture.hook.changeDates("machine-task:free", "CNC_1", "2026-11-02", "2026-11-04");
  assert.equal(standalone.standaloneMetadata(fixture.standaloneDatabase.get("free")).plan.progress, 55);
  await fixture.hook.removeTask("machine-task:free", "CNC_1"); assert.equal(fixture.standaloneDatabase.size, 0);
});

test("main-calendar queries and pin operations isolate free machine tasks", () => {
  assert.match(week.calendarEntriesLoadFilter("2026-10-19", "2026-10-25"), /group_id !~ "machine-task:"/);
  const source = read("app/calendar/page.tsx");
  const pin = source.slice(source.indexOf('const togglePin ='), source.indexOf('const handleDragEnd ='));
  assert.match(pin, /filter: calendarEntriesLoadFilter\(/);
  assert.match(pin, /calendarPinMoves\(source, current\)/);
  assert.deepEqual(plain(standalone.standaloneTasksAsOrders([{ id: "regular", group_id: "g_normal", notes: "Not metadata" }], machines)), []);
  assert.throws(() => standalone.standaloneTaskPayload({ ...freeInput, title: " " }));
  assert.throws(() => standalone.standaloneTaskPayload({ ...freeInput, end: "2026-10-18" }));
});

test("main-card background preserves the manually selected color for every operator state", () => {
  const dnd = { useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, isDragging: false, transform: null }), useDroppable: () => ({ setNodeRef: () => {}, isOver: false }) };
  const common = { react: { ...React, default: React }, "react-dom": { createPortal: (children) => children }, "react/jsx-runtime": jsxRuntime, "@dnd-kit/core": dnd, "lucide-react": {}, "@/lib/calendarWeek": week, "@/lib/machineCalendar": helpers, "@/lib/machineStandaloneTasks": standalone, "@/lib/serverPaths": serverPaths, "@/components/OpenExplorerButton": { default: () => null }, "@/components/ServerFolderBrowser": { default: () => null }, "@/components/MachineOrderSearch": { default: () => null }, "@/components/MachineHoverDrawer": { default: () => null }, "@/components/MachineBarChip": { default: () => null }, "@/hooks/useCalendarToday": {}, "@/hooks/useMachineDrawerLayout": {} };
  let editing = false;
  common['@/context/AppFeaturesProvider'] = {useAppFeature:()=>editing};
  common['lucide-react'] = { SlidersHorizontal:()=>null };
  common['@/components/CalendarProgressButton'] = { default: ({target}) => target ? 'quick-editor' : null };
  common['./SurveyJobDeleteButton'] = { default: () => null };
  common['@/lib/surveyJobs'] = load('lib/surveyJobs.ts');
  common['next/link'] = {default:({children,...props})=>React.createElement('a',props,children)};
  common['next/navigation'] = {useRouter:()=>({push:()=>{}})};
  common['@/components/MachineProgressDial'] = load('components/MachineProgressDial.tsx', common);
  const bar = load("components/CalendarMachineBar.tsx", common);
  const { default: Slot } = load("components/CalendarSlotCell.tsx", { ...common, "@/context/MachineAlertsProvider": { useMachineAlerts: () => ({ problemOrderIds: [] }) }, "@/lib/calendarWindows": calendarWindows, "@/components/CalendarMachineBar": bar, "@dnd-kit/utilities": { CSS: { Translate: { toString: () => undefined } } } });
  common['lucide-react'].Check = function Check() { return null; };
  for (const [done, background] of [[true,'bg-emerald-50'],[false,'bg-amber-100']]) {
    const card = renderToStaticMarkup(React.createElement(Slot, {
      dayKey: freeInput.start, dayLabel:'Luni', slot:0, onToggleDone:()=>{},
      entry:{id:'card',comanda:'order',slot:0,day:freeInput.start,done,orderInProduction:!done,color:'blue'},
      onOpen:()=>{}, onMouseMove:()=>{}, onMouseLeave:()=>{},
    }));
    assert.ok(card.split('>')[0].includes(background));
    assert.ok(card.includes('aria-pressed="'+done+'"'));
  }
  for (editing of [true,false]) {
    const card = renderToStaticMarkup(React.createElement(Slot, {
      dayKey: freeInput.start, dayLabel:'Luni', slot:0, entry:{id:'card',comanda:'order',slot:0,day:freeInput.start},
      onEditProduction:()=>{}, onOpen:()=>{}, onMouseMove:()=>{}, onMouseLeave:()=>{},
    }));
    assert.equal(card.includes('quick-editor'), !editing);
    assert.equal(card.includes('Editează starea operațiilor'), editing);
  }
  for (const status of ["idle", "running", "paused", "problem", "finished"]) {
    const html = renderToStaticMarkup(React.createElement(Slot, { dayKey: freeInput.start, dayLabel: "Luni", slot: 0,
      entry: { id: "calendar", day: freeInput.start, slot: 0, color: "amber", text: "Comanda" }, isReadOnly: true,
      production: [{ machine: "CNC", key: "CNC", plan: { status, progress: 40 } }], onOpen: () => {}, onMouseMove: () => {}, onMouseLeave: () => {},
    }));
    const rootClass = html.match(/class="([^"]+)"/)[1];
    assert(rootClass.includes("bg-amber-100"), status); assert(!rootClass.includes("bg-slate-50"), status);
    assert(html.includes('role="progressbar"'), status);
  }
});

test("free-task operator buttons persist status and progress in the task record only", async () => {
  const record = { id: "free", ...standalone.standaloneTaskPayload(freeInput) };
  const task = { ...standalone.standaloneTasksAsOrders([record], machines)[0], _machineKey: "CNC" };
  const writes = [];
  const context = { Date, console, postponeLock: { current: false }, selectedUtilaj: "CNC", tasksInCurs: [task],
    standalonePlanPayload: standalone.standalonePlanPayload,
    pb: { authStore: { model: { id: "operator" } }, collection: (name) => {
      assert.equal(name, "calendar_entries", "No fictitious order, order comments or completion relations");
      return { getOne: async () => structuredClone(record), update: async (id, payload) => { assert.equal(id, "free"); Object.assign(record, plain(payload)); writes.push(payload); } };
    } },
    sendFromRule: async () => { throw Error("An unbound task must not create order notifications"); },
    showToast: () => {}, fetchTasks: () => {}, alert: (message) => { throw Error(message); },
  };
  const handlers = extracted("app/operator/page.tsx", ["updateOrderInDb", "updateTaskStatus", "saveCompletionToHistory", "handleStart", "handleProgress", "handleFinish"], context);
  await handlers.handleStart(task); assert.equal(standalone.standaloneMetadata(record).plan.status, "running");
  const refreshed = { ...standalone.standaloneTasksAsOrders([record], machines)[0], _machineKey: "CNC" };
  await handlers.handleProgress(refreshed, 30); assert.equal(standalone.standaloneMetadata(record).plan.progress, 30);
  await handlers.updateTaskStatus(refreshed, "problem", { problem_desc: "Lipsa material" }, "Problem");
  assert.equal(standalone.standaloneMetadata(record).plan.status, "problem");
  await handlers.handleFinish(refreshed);
  const completed = standalone.standaloneMetadata(record);
  assert.equal(completed.plan.status, "finished"); assert.equal(completed.plan.progress, 100); assert(record.done);
  assert.equal(completed.serverPath, freeInput.serverPath); assert.equal(completed.details, freeInput.details); assert.equal(writes.length, 4);
  const completedTask = standalone.standaloneTasksAsOrders([record], machines)[0];
  assert.equal(helpers.tasksForMachineOperator([completedTask], "CNC", new Date(), ["CNC"]).length, 1, "Completed task remains visible today even outside its scheduled dates");
});

test("folder browsing builds complete UNC, mapped-drive and POSIX paths including empty folders", () => {
  assert.equal(folderPaths.joinServerFolderPath('"\\\\server\\partajare\\Productie\\"', ["Task 25", "Fișiere"]), "\\\\server\\partajare\\Productie\\Task 25\\Fișiere");
  assert.equal(folderPaths.joinServerFolderPath("Z:/Productie", ["Task"]), "Z:\\Productie\\Task");
  assert.equal(folderPaths.joinServerFolderPath("C:\\", []), "C:\\");
  assert.equal(folderPaths.joinServerFolderPath("/mnt/productie/", ["Task"]), "/mnt/productie/Task");
  assert.equal(folderPaths.joinServerFolderPath("/", ["Task"]), "/Task");
  assert.equal(folderPaths.joinServerFolderPath("\\\\server\\partajare", []), "\\\\server\\partajare");
});

test("folder browsing rejects relative paths and traversal and never guesses an unrelated root", () => {
  assert.throws(() => folderPaths.joinServerFolderPath("doar-folderul", ["Task"]));
  for (const segment of ["..", ".", "bad/name", "bad\\name", ""]) assert.throws(() => folderPaths.joinServerFolderPath("Z:\\Productie", [segment]));
  assert.equal(folderPaths.suggestedServerRoot("\\\\server\\partajare\\Productie", "Alt-folder"), "");
  assert.equal(folderPaths.suggestedServerRoot("\\\\server\\partajare\\Productie", "productie"), "\\\\server\\partajare\\Productie");
  assert.equal(folderPaths.suggestedServerRoot("folder-relativ", "folder-relativ"), "");
  assert.equal(folderPaths.suggestedServerRoot("\\\\server\\partajare\\Productie\\Client\\Job 25", "productie"), "\\\\server\\partajare\\Productie");
  assert.equal(folderPaths.suggestedServerRoot("Z:\\Productie\\Client\\Job 25", "Productie"), "Z:\\Productie");
  assert.equal(folderPaths.suggestedServerRoot("/mnt/production/client/job", "production"), "/mnt/production");
});

test("trash actions target one machine operation, support cancellation and enforce read-only mode", async () => {
  const calls = [], errors = [];
  const context = { readOnly: false, busy: false, window: { confirm: () => true },
    setActionError: (message) => errors.push(message), onRemoveTask: async (...args) => calls.push(args) };
  const { removeMachineTask } = extracted("components/CalendarMachineBar.tsx", ["removeMachineTask"], context);
  const task = { order: order(), machine: machines[0], key: "CNC" };
  await removeMachineTask(task); assert.deepEqual(calls, [["order", "CNC"]]);
  context.window.confirm = () => false; await removeMachineTask(task); assert.equal(calls.length, 1);
  context.window.confirm = () => true; context.readOnly = true; await removeMachineTask(task); assert.equal(calls.length, 1);
  context.readOnly = false; context.onRemoveTask = async () => { throw Error("Access denied"); };
  await removeMachineTask(task); assert(errors.some((message) => message));
});

test("toolbar wheel scrolls only the calendar and leaves dialogs and folder drawers independent", () => {
  const calendar = { scrollTop: 0, scrollLeft: 0, clientHeight: 500 };
  const { scrollCalendarFromToolbar } = extracted("app/calendar/page.tsx", ["scrollCalendarFromToolbar"], { calendarScrollRef: { current: calendar } });
  scrollCalendarFromToolbar({ target: { closest: () => null }, deltaY: 50, deltaX: 2, deltaMode: 0 });
  assert.equal(calendar.scrollTop, 50); assert.equal(calendar.scrollLeft, 2);
  scrollCalendarFromToolbar({ target: { closest: () => null }, deltaY: 2, deltaX: 0, deltaMode: 1 }); assert.equal(calendar.scrollTop, 82);
  scrollCalendarFromToolbar({ target: { closest: () => ({}) }, deltaY: 100, deltaX: 0, deltaMode: 0 }); assert.equal(calendar.scrollTop, 82);
});


test("machine search queries the database and can schedule an order outside the loaded calendar", async () => {
  const { hook, database, writes } = calendar([order()], { loaded: [] });
  assert.deepEqual(plain(await hook.searchOrders("x")), []);
  const results = await hook.searchOrders('Client "external"');
  assert.equal(results[0].id, "order");
  assert.equal(writes.length, 0);
  await hook.schedule(results[0].id, "cnc", "2026-10-21");
  assert.equal(helpers.machineDay(database.get("order").planificare_resurse.CNC.start), "2026-10-21");
});

const browserEntries = load("lib/serverBrowserEntries.ts");
const browserFile = (name, lastModified) => ({name, kind: "file", getFile: async () => ({lastModified})});
const browserDirectory = (name, children) => ({name, kind: "directory", async *values() { yield* children; }});
test("server browser sorts natural names, file types and dates, keeping folders first and unknown dates last", async () => {
  const root = browserDirectory("Root", [browserFile("Job 10.pdf", 200), browserFile("Job 2.ai", 100), browserDirectory("Old", [browserFile("a", 50)]), browserDirectory("Empty", []), browserDirectory("New", [browserFile("a", 300), browserFile("b", 500)])]);
  const entries = await browserEntries.readBrowserEntries(root, true);
  const names = (sort, desc) => Array.from(browserEntries.sortBrowserEntries(entries, sort, desc), e => e.handle.name);
  assert.deepEqual(names("name", false), ["Empty", "New", "Old", "Job 2.ai", "Job 10.pdf"]);
  assert.deepEqual(names("date", true), ["New", "Old", "Empty", "Job 10.pdf", "Job 2.ai"]);
  assert.deepEqual(names("date", false), ["Old", "New", "Empty", "Job 2.ai", "Job 10.pdf"]);
  assert.deepEqual(names("type", false).slice(-2), ["Job 2.ai", "Job 10.pdf"]);
});

test("server browser reads metadata only on demand and tolerates inaccessible dates", async () => {
  let reads = 0;
  const root = browserDirectory("Root", [{ name: "locked.pdf", kind: "file", getFile: async () => { reads++; throw Error("denied"); } }]);
  assert.equal((await browserEntries.readBrowserEntries(root, false))[0].modified, null);
  assert.equal(reads, 0);
  assert.equal((await browserEntries.readBrowserEntries(root, true))[0].modified, null);
  assert.equal(reads, 1);
});


test("Browse saves the selected production and print paths and synchronizes the parent form", async () => {
  const writes = [], values = {}, changes = {};
  const context = {
    comandaId: "order", disabled: false,
    setManualPath: value => { values.production = value; }, setManualPathPrint: value => { values.print = value; },
    onManualPathChange: value => { changes.production = value; }, onManualPathPrintChange: value => { changes.print = value; },
    cleanExplorerPath: folderPaths.cleanExplorerPath, setSaveError: () => {}, setSaving: () => {},
    pb: { collection: name => ({ update: async (id, data) => writes.push({name, id, data: plain(data)}) }) },
  };
  const handlers = extracted("app/comenzi/[id]/FileManager.tsx", ["changePath", "savePath", "selectPath"], context);
  handlers.selectPath("Z:/Production/Job 2"); handlers.selectPath("Z:/Print/Job 2/artwork.pdf", true);
  await Promise.resolve();
  assert.deepEqual(values, {production: "Z:/Production/Job 2", print: "Z:/Print/Job 2/artwork.pdf"});
  assert.deepEqual(changes, values);
  assert.deepEqual(writes.map(w => w.data), [{manual_path: values.production}, {path_nas_print: values.print}]);
  context.disabled = true;
  await handlers.savePath("forbidden");
  assert.equal(writes.length, 2);
});


test("production retains its existing root and print has an independent default and cache", () => {
  const settings = {nas_path: "Z:/Cutting", comenzi_defaults: {status: "montaj", server_paths: {print: "P:/Print"}}};
  assert.equal(serverPaths.configuredServerRoot(settings, "production"), "Z:/Cutting");
  assert.equal(serverPaths.configuredServerRoot(settings, "print"), "P:/Print");
  assert.equal(serverPaths.configuredServerRoot({nas_path: "Z:/Cutting"}, "print"), "");
  assert.equal(serverPaths.serverRootStorageKey("calendar-server-root-user", "production"), "calendar-server-root-user");
  assert.equal(serverPaths.serverRootStorageKey("calendar-server-root-user", "print"), "calendar-server-root-user:print");
  const merged = serverPaths.withPrintServerRoot({status: "montaj", tags_utilaje: ["CNC"], server_paths: {other: "keep"}}, " P:/NewPrint ");
  assert.deepEqual(plain(merged), {status: "montaj", tags_utilaje: ["CNC"], server_paths: {other: "keep", print: "P:/NewPrint"}});
});

test("free tasks retain both paths through edit, scheduling and operator progress, with legacy compatibility", async () => {
  const input = {...freeInput, printServerPath: "P:/Print/Job 25/artwork.pdf"};
  const fixture = calendar([]);
  await fixture.hook.saveStandalone(input);
  const record = [...fixture.standaloneDatabase.values()][0];
  const task = standalone.standaloneTasksAsOrders([record], machines)[0];
  assert.equal(task.manual_path, input.serverPath);
  assert.equal(task.path_nas_print, input.printServerPath);
  const updated = {...record, ...standalone.standalonePlanPayload(record, {status: "running", progress: 65})};
  assert.equal(standalone.standaloneMetadata(updated).printServerPath, input.printServerPath);
  const edited = standalone.standaloneTaskPayload({...input, title: "Edited"}, updated);
  assert.equal(standalone.standaloneMetadata({...record, ...edited}).plan.progress, 65);
  const preserved = standalone.standaloneTaskPayload(freeInput, {...record, ...edited});
  assert.equal(standalone.standaloneMetadata({...record, ...preserved}).printServerPath, input.printServerPath);
  const cleared = standalone.standaloneTaskPayload({...input, printServerPath: ""}, updated);
  assert.equal(standalone.standaloneMetadata({...record, ...cleared}).printServerPath, "");
  const legacy = {...record, notes: JSON.stringify({version: 1, details: "Old", serverPath: "Z:/Old", plan: {progress: 20}})};
  assert.equal(standalone.standaloneMetadata(legacy).printServerPath, "");
  assert.equal(standalone.standaloneTasksAsOrders([legacy], machines)[0].manual_path, "Z:/Old");
});


test("saving order defaults keeps the freshly configured print root", async () => {
  let written;
  const context = {
    settingsId: "settings", orderDefaults: {status: "montaj", prioritate: "normal", tip_deadline: "fix", tip_livrare: "curier"},
    setSavingOrderDefaults: () => {}, alert: () => {}, t: value => value,
    pb: {collection: () => ({getOne: async () => ({comenzi_defaults: {server_paths: {print: "P:/LatestPrint"}, unknown: "keep"}}),
      update: async (id, data) => {written = plain(data);}})},
  };
  await extracted("app/admin/users/page.tsx", ["saveOrderDefaults"], context).saveOrderDefaults();
  assert.equal(written.comenzi_defaults.server_paths.print, "P:/LatestPrint");
  assert.equal(written.comenzi_defaults.status, "montaj");
  assert.equal(written.comenzi_defaults.unknown, "keep");
});


const drawerLayouts = load("hooks/useMachineDrawerLayout.ts", {react: {},"./useCalendarToday":{useCalendarToday:()=>"2026-12-02"}});
const navigation = load("lib/appNavigation.ts");
const browserIndex = load("lib/serverBrowserIndex.ts", {"@/lib/serverBrowserEntries": browserEntries});
test("drawer layout restores ranges and dates safely and isolates corrupt storage", () => {
  assert.deepEqual(plain(drawerLayouts.readDrawerLayout(JSON.stringify({dates:{cnc:"2026-10-19"},ranges:{cnc:{before:2,after:3}}}))), {dates:{cnc:"2026-10-19"},ranges:{cnc:{before:2,after:3}}});
  assert.deepEqual(plain(drawerLayouts.readDrawerLayout("broken")), {dates:{},ranges:{}});
  assert.deepEqual(plain(drawerLayouts.readDrawerLayout('{"ranges":{"cnc":{"before":-1,"after":999999}}}')).ranges, {});
});
test("Gantt is hidden by default and navigation uses a validated home route", () => {
  assert.deepEqual(plain(navigation.ganttUserIds({})), []);
  assert.deepEqual(plain(navigation.ganttUserIds({ui_preferences:{gantt_user_ids:["operator",null,12]}})), ["operator"]);
  assert.equal(navigation.userHomePage("/hala"), "/hala");
  assert.equal(navigation.userHomePage("https://external.invalid"), "/comenzi");
});
test("double Escape uses the user's home page from text fields and never also goes back", () => {
  let handler, capture;
  const routes=[];
  const {default: Shortcuts} = load("components/GlobalShortcuts.tsx", {
    react:{useEffect: effect=>effect()},
    'next/navigation':{useRouter:()=>({push:path=>routes.push(path),back:()=>routes.push('back')}),usePathname:()=>'/calendar'},
    '@/context/AuthProvider':{useAuth:()=>({user:{id:'operator'}})},
    '@/hooks/usePermissions':{usePermissions:()=>({homePage:'/hala',can:()=> 'edit',loading:false})},
    '@/context/UiCustomizationProvider':{useUiCustomization:()=>({preferences:uiCustomization.normalizeCustomization(),ganttAllowed:true})},
    '@/lib/uiCustomization':uiCustomization,
  }, {document:{querySelector:()=>null,activeElement:{closest:()=>true}},window:{addEventListener:(type, callback, flag)=>{if(type==='keydown'){handler=callback;capture=flag;}},removeEventListener:()=>{}}});
  Shortcuts();
  let prevented=false, stopped=false;
  const event={key:'Escape',target:{tagName:'TEXTAREA'},preventDefault:()=>{prevented=true;},stopImmediatePropagation:()=>{stopped=true;}};
  handler(event); assert.equal(routes.length,0); handler(event);
  assert.deepEqual(routes,['/hala']);assert(prevented&&stopped&&capture);
});
test("execution order is saved per day, shared with operator mode, and preserves fresh progress", async () => {
  const records=[{...order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-20'),calendar_slot:0,status:'running',progress:75}}),id:'a'},
    {...order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-20'),calendar_slot:1,status:'idle',progress:10}}),id:'b'}];
  const fixture=calendar(records);
  const task=helpers.machineTasksForDay(records,machines[0],'2026-10-19',['CNC','CNC_1'])[0];
  await fixture.hook.reorderTask(task,'2026-10-19',1);
  const saved=[...fixture.database.values()];
  assert.equal(fixture.database.get('a').planificare_resurse.CNC.progress,75);
  assert.deepEqual(Array.from(helpers.machineTasksForDay(saved,machines[0],'2026-10-19',['CNC','CNC_1']),t=>t.order.id),['b','a']);
  assert.deepEqual(Array.from(helpers.tasksForMachineOperator(saved,'CNC',new Date('2026-10-19T12:00:00'),['CNC','CNC_1']),t=>t.id),['b','a']);
  assert.deepEqual(Array.from(helpers.machineTasksForDay(saved,machines[0],'2026-10-20',['CNC','CNC_1']),t=>t.order.id),['a','b']);
});
test("print recency settings preserve defaults and exclude old or undated entries unless requested", () => {
  assert.equal(serverPaths.printBrowseRecentDays({}),3);
  assert.equal(serverPaths.printBrowseRecentDays({comenzi_defaults:{server_paths:{print_recent_days:0}}}),3);
  const settings=serverPaths.withPrintServerRoot({status:'montaj'},'P:/Print',21);
  assert.equal(settings.status,'montaj'); assert.equal(settings.server_paths.print_recent_days,21);
  const now=Date.now(), entries=[{handle:browserDirectory('new',[]),modified:now-86400000},{handle:browserDirectory('old',[]),modified:now-30*86400000},{handle:browserDirectory('empty',[]),modified:null}];
  assert.deepEqual(Array.from(browserIndex.recentBrowserEntries(entries,14,false,now),e=>e.handle.name),['new']);
  assert.equal(browserIndex.recentBrowserEntries(entries,0,false,now).length,3);
  assert.equal(browserIndex.recentBrowserEntries(entries,14,true,now).length,2);
});
test("directory indexing streams a first page and cancels the remaining network listing", async () => {
  let enumerated=0,canceled=false,first=[];
  const directory={name:'Root',kind:'directory',async *values(){for(let index=0;index<2000;index++){enumerated++;yield browserFile('file'+index+'.pdf',Date.now());}}};
  const result=await browserIndex.scanBrowserIndex(directory,false,()=>canceled,entries=>{first=entries;canceled=true;});
  assert.equal(first.length,20);assert.equal(result.length,20);assert(enumerated<2000);
});


test("per-user Gantt visibility can be enabled without changing roles, print settings or other users", async () => {
  const writes=[];
  const context={...load('lib/loginIdentity.ts'),mode:'mixed',savingUser:false,setSavingUser:()=>{},passwordMin:8,
    original:{email:'operator@example.invalid',login_name:'operator1'},
    formData:{name:'Operator',email:'operator@example.invalid',login_name:'operator1',roluri:['operator'],assigned_machines:['cnc'],home_page:'/hala',password:''},editMode:true,currentId:'operator',settingsId:'settings',showGantt:true,ganttUsers:[],
    settingsObject:serverPaths.settingsObject,ganttUserIds:navigation.ganttUserIds,setShowForm:()=>{},fetchData:()=>{},alert:()=>{},t:key=>key,
    pb:{collection:name=>({listAuthMethods:async()=>({password:{identityFields:['email','login_name']}}),getOne:async()=>({comenzi_defaults:{server_paths:{print:'P:/Print'},ui_preferences:{gantt_user_ids:['other']}}}),update:async(id,data)=>writes.push({name,id,data:plain(data)})})}};
  await extracted('app/admin/users/page.tsx',['handleSaveUser'],context).handleSaveUser({preventDefault(){}});
  assert.deepEqual(writes[0].data.roluri,['operator']);
  assert.equal('email' in writes[0].data,false);
  assert.equal('login_name' in writes[0].data,false);
  assert.deepEqual(writes[1].data.comenzi_defaults.ui_preferences.gantt_user_ids,['other','operator']);
  assert.equal(writes[1].data.comenzi_defaults.server_paths.print,'P:/Print');
});
test("a free task participates in the daily execution queue and retains operator metadata", async () => {
  const normal={...order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-21'),calendar_slot:0}}),id:'a'};
  const record={id:'free-order',...standalone.standaloneTaskPayload({...freeInput,printServerPath:'P:/Print'})};
  const free=standalone.standaloneTasksAsOrders([record],machines)[0];
  const fixture=calendar([normal],{standalone:[record],loaded:[normal,free]});
  const task=helpers.machineTasksForDay([normal,free],machines[0],'2026-10-19',['CNC','CNC_1']).find(t=>t.order._standaloneTaskId);
  await fixture.hook.reorderTask(task,'2026-10-19',-1);
  const data=standalone.standaloneMetadata(fixture.standaloneDatabase.get('free-order'));
  assert.equal(data.plan.day_order['2026-10-19'],0);
  assert.equal(data.printServerPath,'P:/Print');
  assert.equal(fixture.database.get('a').planificare_resurse.CNC.day_order['2026-10-19'],1);
});


test("the smaller print window migrates old defaults and permits an explicit administrator override", () => {
  assert.equal(serverPaths.printBrowseRecentDays({comenzi_defaults:{server_paths:{print_recent_days:14}}}),3);
  assert.equal(serverPaths.printBrowseRecentDays({comenzi_defaults:serverPaths.withPrintServerRoot({},'P:/Print',7)}),7);
  assert.equal(serverPaths.printBrowseRecentDays({comenzi_defaults:serverPaths.withPrintServerRoot({},'P:/Print',0)}),0);
  assert.equal(folderPaths.cleanExplorerPath('  "P:/Print/Job 25/artwork.pdf"  '),'P:/Print/Job 25/artwork.pdf');
});


test("one Escape still goes Back and a double Escape cancels the pending Back", async () => {
  let handler, cleanup;
  const routes=[];
  const {default: Shortcuts}=load('components/GlobalShortcuts.tsx',{
    react:{useEffect:effect=>{cleanup=effect();}},
    'next/navigation':{useRouter:()=>({push:route=>routes.push(route),back:()=>routes.push('back')}),usePathname:()=>'/calendar'},
    '@/context/AuthProvider':{useAuth:()=>({user:{id:'operator'}})},
    '@/hooks/usePermissions':{usePermissions:()=>({homePage:'/hala',can:()=> 'edit',loading:false})},
    '@/context/UiCustomizationProvider':{useUiCustomization:()=>({preferences:uiCustomization.normalizeCustomization(),ganttAllowed:true})},
    '@/lib/uiCustomization':uiCustomization,
  },{document:{querySelector:()=>null,activeElement:{closest:()=>false}},window:{addEventListener:(type,callback)=>{if(type==='keydown')handler=callback;},removeEventListener:()=>{}}});
  Shortcuts();
  const event={key:'Escape',target:{tagName:'DIV'},preventDefault(){},stopImmediatePropagation(){}};
  handler(event);assert.equal(routes.length,0);await new Promise(resolve=>setTimeout(resolve,400));
  assert.deepEqual(routes,['back']);
  handler(event);handler(event);await new Promise(resolve=>setTimeout(resolve,400));
  assert.deepEqual(routes,['back','/hala']);
  cleanup();
});


function machineAlertFixture() {
  const notifications = [], writes = [], records = new Map(), freeRecords = new Map();
  const state = { failRecipient: null, failPlan: false, recipients: ['admin-a', 'admin-b'], afterNotification: null };
  const api = {
    filter: (expression, params) => ({ expression, params }),
    collection: (name) => ({
      getOne: async (id) => {
        if (name === 'global_tags') return {id,expand:{linked_operators:{user_associated:'operator-linked'}}};
        return structuredClone((name === 'calendar_entries' ? freeRecords : records).get(id));
      },
      getFullList: async (options) => {
        if (name === 'users') return ['operator-assigned','operator-linked'].map(id=>({id}));
        assert.equal(name,'notificari');return structuredClone(notifications.filter(n=>n.link===options.filter.params.link));
      },
      getList: async () => {assert.equal(name,'app_settings');return {items:[{id:'settings',comenzi_defaults:{operator_alerts:{recipient_user_ids:state.recipients}}}]};},
      create: async (data) => {
        assert.equal(name,'notificari');
        if(data.user_id===state.failRecipient) throw Error('offline recipient');
        const record={id:'notification-'+notifications.length,...structuredClone(data)};
        notifications.push(record);state.afterNotification?.();return structuredClone(record);
      },
      update: async (id,data) => {
        assert(['comenzi','calendar_entries'].includes(name));if(state.failPlan)throw Error('plan write failed');
        const db=name==='comenzi'?records:freeRecords;
        Object.assign(db.get(id),structuredClone(data));writes.push({name,id,data:structuredClone(data)});
        return structuredClone(db.get(id));
      },
    }),
  };
  const alerts = load('lib/machineAlerts.ts', {'@/lib/pocketbase':{default:api},'@/lib/operatorAlertSettings':operatorAlertSettings}, {URLSearchParams});
  const actions = load('lib/machineOperatorActions.ts', {
    '@/lib/pocketbase':{default:api},'@/lib/calendarWeek':week,'@/lib/machineCalendar':helpers,
    '@/lib/machineStandaloneTasks':standalone,'@/lib/machineAlerts':alerts,
  },{crypto:{randomUUID:()=> 'test-event'}});
  return {alerts,actions,notifications,writes,records,freeRecords,state};
}

test('machine alerts find operators through both assignment paths without duplicates', async () => {
  const f=machineAlertFixture();
  assert.deepEqual(plain(await f.alerts.machineOperatorIds(machines[0])),['operator-assigned','operator-linked']);
});

test('alert envelopes round-trip machine and sender IDs with names containing punctuation', () => {
  const f=machineAlertFixture();
  const envelope={kind:'schedule',group:'event',machineId:'cnc',machineName:'CNC & Print / 1',senderId:'planner',text:'Program changed',recipients:['operator']};
  const info=f.alerts.machineAlertInfo(f.alerts.machineAlertLink(envelope));
  assert.deepEqual(plain(info),{kind:'schedule',group:'event',machineId:'cnc',senderId:'planner'});
  assert.equal(f.alerts.machineAlertInfo('/comenzi/test'),null);
  assert.equal(f.alerts.machineAlertInfo('/operator?machine_alert=schedule'),null);
});

test('partially delivered alerts retry only missing users and retain existing confirmations', async () => {
  const f=machineAlertFixture(),envelope={kind:'schedule',group:'event',machineId:'cnc',machineName:'CNC',senderId:'planner',text:'Changed',recipients:['a','b','a']};
  f.state.failRecipient='b';await assert.rejects(f.alerts.deliverMachineAlert(envelope));
  assert.equal(f.notifications.length,1);f.notifications[0].citit=true;f.state.failRecipient=null;
  await f.alerts.deliverMachineAlert(envelope);await f.alerts.deliverMachineAlert(envelope);
  assert.equal(f.notifications.length,2);assert.equal(f.notifications[0].citit,true);
});

test('problem remains red after Start until explicitly resolved and preserves progress', () => {
  const f=machineAlertFixture(),before={status:'running',progress:45};
  const reported={...before,...f.actions.reportedProblemChange(before,'  No material  ')};
  assert(helpers.machineHasProblem(reported));assert.equal(reported.problem_desc,'No material');
  const restarted={...reported,status:'running'};assert(helpers.machineHasProblem(restarted));
  const resolved={...restarted,...f.actions.resolvedProblemChange(restarted)};
  assert(!helpers.machineHasProblem(resolved));assert.equal(resolved.status,'running');assert.equal(resolved.progress,45);
  assert.equal(f.actions.resolvedProblemChange({status:'problem'}).status,'paused');
  assert(helpers.machineHasProblem({status:'problem'}),'Legacy problems retain their appearance');
});

test('postponing across DST preserves duration, progress, problem and shifts daily ordering', () => {
  const f=machineAlertFixture(),plan={start:iso('2026-10-24'),end:iso('2026-10-26'),status:'running',progress:70,problem_active:true,problem_desc:'Files',day_order:{'2026-10-24':2,'2026-10-25':3}};
  const next=f.actions.postponedPlan(plan,order(),machines[0],'2026-10-24',new Date(iso('2026-10-24')));
  assert.equal(helpers.machineDay(next.start),'2026-10-25');assert.equal(helpers.machineDay(next.end),'2026-10-27');
  assert.equal(next.status,'paused');assert.equal(next.progress,70);assert(helpers.machineHasProblem(next));
  assert.deepEqual(plain(next.day_order),{'2026-10-25':2,'2026-10-26':3});
  const overdue=f.actions.postponedPlan(plan,order(),machines[0],'2026-10-24',new Date(iso('2026-10-30')));
  assert.equal(helpers.machineDay(overdue.start),'2026-10-31','Overdue jobs leave today and appear tomorrow');
});

test('postpone updates only the chosen operation and sends a separate acknowledgement to each admin', async () => {
  const f=machineAlertFixture(),record=order({CNC:{start:iso('2099-10-19'),end:iso('2099-10-20'),progress:60,status:'running'},CNC_1:{progress:20}});
  f.records.set(record.id,record);
  await f.actions.postponeOperatorTask(record,'CNC',machines[0],{id:'operator',name:'Operator X'},'2099-10-19');
  assert.equal(helpers.machineDay(record.planificare_resurse.CNC.start),'2099-10-20');
  assert.equal(record.planificare_resurse.CNC_1.progress,20);assert.equal(record.planificare_resurse.CNC.progress,60);
  assert.equal(f.notifications.length,2);assert(f.notifications.every(n=>!n.citit&&n.text.includes('Operator X')));
  assert.equal(record.planificare_resurse.CNC.pending_postpone_alert,null);
  assert(f.writes.every(w=>w.name==='comenzi'&&!('termen_limita' in w.data)),'Main calendar deadlines remain intact');
});

test('failed plan writes never send a false postponement alert', async () => {
  const f=machineAlertFixture(),record=order({CNC:{start:iso('2099-10-19'),end:iso('2099-10-19')}});
  f.records.set(record.id,record);f.state.failPlan=true;
  await assert.rejects(f.actions.postponeOperatorTask(record,'CNC',machines[0],{id:'operator'},'2099-10-19'));
  assert.equal(f.notifications.length,0);assert.equal(f.writes.length,0);
});

test('retry after reload finishes notification delivery without moving the order twice', async () => {
  const f=machineAlertFixture(),record=order({CNC:{start:iso('2099-10-19'),end:iso('2099-10-19')}});
  f.records.set(record.id,record);f.state.failRecipient='admin-b';
  await assert.rejects(f.actions.postponeOperatorTask(record,'CNC',machines[0],{id:'operator'},'2099-10-19'));
  const movedStart=record.planificare_resurse.CNC.start;
  assert(record.planificare_resurse.CNC.pending_postpone_alert);
  f.notifications[0].citit=true;f.state.failRecipient=null;
  f.state.afterNotification=()=>{record.planificare_resurse.CNC.progress=90;};
  await f.actions.postponeOperatorTask(structuredClone(record),'CNC',machines[0],{id:'operator'},'2099-10-19');
  assert.equal(record.planificare_resurse.CNC.start,movedStart);assert.equal(record.planificare_resurse.CNC.progress,90);
  assert.equal(f.notifications.length,2);assert(f.notifications[0].citit);
  assert.equal(record.planificare_resurse.CNC.pending_postpone_alert,null);
});

test('free task postponement preserves both paths and never writes a fictitious order', async () => {
  const f=machineAlertFixture(),record={id:'free',...standalone.standaloneTaskPayload({...freeInput,start:'2099-10-19',end:'2099-10-19',printServerPath:'P:/Print/Free'})};
  f.freeRecords.set(record.id,record);
  const task=standalone.standaloneTasksAsOrders([record],machines)[0];
  await f.actions.postponeOperatorTask(task,'CNC',machines[0],{id:'operator'},'2099-10-19');
  assert.equal(record.day,'2099-10-20');assert.equal(standalone.standaloneMetadata(record).printServerPath,'P:/Print/Free');
  assert(f.writes.every(w=>w.name==='calendar_entries'));assert.equal(f.notifications.length,2);
});


test('sidebar mark-all and clear-history never acknowledge or delete machine alerts', async () => {
  const f=machineAlertFixture(),normal={id:'normal',link:'/comenzi/order'},required={id:'required',link:f.alerts.machineAlertLink({kind:'schedule',group:'event',machineId:'cnc',machineName:'CNC',senderId:'planner'})};
  const writes=[],deletes=[];
  const actions=extracted('components/Sidebar.tsx',['markAllRead','deleteAllHistory'],{
    notificari:[normal],userModel:{id:'operator'},confirm:()=>true,t:x=>x,alert:()=>{},setNotificari:()=>{},fetchNotificari:()=>{},console,
    machineAlertInfo:f.alerts.machineAlertInfo,
    pb:{collection:()=>({getFullList:async()=>[normal,required],update:async(id)=>writes.push(id),delete:async(id)=>deletes.push(id)})},
  });
  await actions.markAllRead();await actions.deleteAllHistory();
  assert.deepEqual(writes,['normal']);assert.deepEqual(deletes,['normal']);
});

test('missing selected recipients reject postponement before modifying a schedule', async () => {
  const f=machineAlertFixture(),record=order({CNC:{start:iso('2099-10-19')}});
  f.records.set(record.id,record);f.state.recipients=[];
  await assert.rejects(f.actions.postponeOperatorTask(record,'CNC',machines[0],{id:'operator'},'2099-10-19'));
  assert.equal(f.writes.length,0);assert.equal(f.notifications.length,0);
});


test('explicit recipients are read from settings without querying roles', async () => {
  const f=machineAlertFixture();f.state.recipients=['sales-user','operator-user'];
  assert.deepEqual(plain(await f.alerts.configuredOperatorAlertRecipients()),['sales-user','operator-user']);
});

test('recipient settings deduplicate selections and preserve server roots, Gantt and order defaults', () => {
  const old={server_paths:{print:'P:/Print'},ui_preferences:{gantt_user_ids:['a']},prioritate:'high',operator_alerts:{future:true}};
  const next=operatorAlertSettings.withOperatorAlertRecipients(old,['sales','operator','sales']);
  assert.deepEqual(plain(operatorAlertSettings.operatorAlertRecipientIds(next)),['sales','operator']);
  assert.equal(next.operator_alerts.future,true);assert.deepEqual(plain(next.server_paths),old.server_paths);
  assert.deepEqual(plain(next.ui_preferences),old.ui_preferences);assert.equal(next.prioritate,'high');
  assert.deepEqual(plain(operatorAlertSettings.operatorAlertRecipientIds({})),[]);
});

test('problems alert only explicitly selected users and preserve other machine plans', async () => {
  const f=machineAlertFixture(),record=order({CNC:{start:iso('2099-10-19'),progress:43,status:'running'},CNC_1:{progress:77}});
  f.records.set(record.id,record);f.state.recipients=['sales-user','another-user'];
  await f.actions.reportOperatorProblem(record,'CNC',machines[0],{id:'operator',name:'Operator X'},'Missing print files');
  assert(helpers.machineHasProblem(record.planificare_resurse.CNC));assert.equal(record.planificare_resurse.CNC.progress,43);
  assert.equal(record.planificare_resurse.CNC_1.progress,77);
  assert.deepEqual(f.notifications.map(n=>n.user_id),['sales-user','another-user']);
  assert(f.notifications.every(n=>f.alerts.machineAlertInfo(n.link).kind==='problem'&&!n.citit));
  assert.equal(record.planificare_resurse.CNC.pending_problem_alert,null);
});

test('a problem persists without configured recipients and retries after recipients are selected', async () => {
  const f=machineAlertFixture(),record=order({CNC:{progress:31,status:'idle'}});
  f.records.set(record.id,record);f.state.recipients=[];
  await assert.rejects(f.actions.reportOperatorProblem(record,'CNC',machines[0],{id:'operator'},'No material'));
  assert(helpers.machineHasProblem(record.planificare_resurse.CNC));assert(record.planificare_resurse.CNC.pending_problem_alert);
  f.state.recipients=['chosen-user'];
  await f.actions.reportOperatorProblem(record,'CNC',machines[0],{id:'operator'},'No material');
  assert.equal(f.notifications.length,1);assert.equal(f.notifications[0].user_id,'chosen-user');
  assert.equal(record.planificare_resurse.CNC.progress,31);assert.equal(record.planificare_resurse.CNC.pending_problem_alert,null);
});

test('partial problem delivery can retry without duplicate overlays', async () => {
  const f=machineAlertFixture(),record=order({CNC:{progress:25,status:'paused'}});
  f.records.set(record.id,record);f.state.failRecipient='admin-b';
  await assert.rejects(f.actions.reportOperatorProblem(record,'CNC',machines[0],{id:'operator'},'No files'));
  f.notifications[0].citit=true;f.state.failRecipient=null;
  await f.actions.reportOperatorProblem(record,'CNC',machines[0],{id:'operator'},'No files');
  assert.equal(f.notifications.length,2);assert(f.notifications[0].citit);assert.equal(record.planificare_resurse.CNC.progress,25);
});

test('free task problems send overlays without creating a fictitious order', async () => {
  const f=machineAlertFixture(),record={id:'free',...standalone.standaloneTaskPayload(freeInput)};
  f.freeRecords.set(record.id,record);const task=standalone.standaloneTasksAsOrders([record],machines)[0];
  await f.actions.reportOperatorProblem(task,'CNC',machines[0],{id:'operator'},'Missing material');
  assert(helpers.machineHasProblem(standalone.standaloneMetadata(record).plan));
  assert(f.writes.every(w=>w.name==='calendar_entries'));assert.equal(f.notifications.length,2);
});


test('machine details update only one fresh operation and survive progress and date changes', async () => {
  const record=order({CNC:{start:iso('2026-10-19'),progress:83,status:'problem',problem_active:true,problem_desc:'Material'},CNC_1:{operator_details:'Other instructions',progress:20}});
  const f=calendar([record]);
  const stale={order:{...record,planificare_resurse:{CNC:{progress:0}}},machine:machines[0],key:'CNC',plan:{progress:0}};
  await f.hook.saveTaskDetails(stale,'  Material MDF\nSecond line  ');
  const plan=f.database.get('order').planificare_resurse;
  assert.equal(plan.CNC.operator_details,'Material MDF\nSecond line');assert.equal(plan.CNC.progress,83);assert(plan.CNC.problem_active);
  assert.equal(plan.CNC_1.operator_details,'Other instructions');
  await f.hook.changeDates('order','CNC','2026-10-20','2026-10-21');
  assert.equal(f.database.get('order').planificare_resurse.CNC.operator_details,'Material MDF\nSecond line');
  await f.hook.saveTaskDetails(stale,'');assert.equal(f.database.get('order').planificare_resurse.CNC.operator_details,'');
});

test('free task details retain both file paths and general task description', async () => {
  const row={id:'free',...standalone.standaloneTaskPayload({...freeInput,printServerPath:'P:/Print'})};
  const task={order:standalone.standaloneTasksAsOrders([row],machines)[0],machine:machines[0],key:'CNC',plan:{}};
  const f=calendar([],{standalone:[row]});
  await f.hook.saveTaskDetails(task,'Specific CNC instructions');
  const metadata=standalone.standaloneMetadata(f.standaloneDatabase.get('free'));
  assert.equal(metadata.plan.operator_details,'Specific CNC instructions');assert.equal(metadata.details,freeInput.details);
  assert.equal(metadata.serverPath,freeInput.serverPath);assert.equal(metadata.printServerPath,'P:/Print');assert.equal(f.database.size,0);
});

test('machine bar reordering is isolated from production scheduling', async () => {
  assert.deepEqual(plain(helpers.reorderMachineBar(['cnc','laser','plotter'],'plotter','cnc')),['plotter','cnc','laser']);
  assert.deepEqual(plain(helpers.reorderMachineBar(['cnc','laser'],'unknown','cnc')),['cnc','laser']);
  const moves=[];
  const {handleDragEnd}=extracted('app/calendar/page.tsx',['handleDragEnd'],{
    machineDragRef:{current:null},machineTaskFromDragId:helpers.machineTaskFromDragId,setDraggingEntry:()=>{},setDraggingMachineTask:()=>{},setDraggingSearchOrder:()=>{},isReadOnly:true,dndBusy:false,
    machineCalendar:{busy:false,reorderMachines:(...ids)=>moves.push(ids),schedule:()=>{throw Error('Never schedule a machine chip');}},
  });
  await handleDragEnd({active:{data:{current:{machineBarId:'cnc'}}},over:{data:{current:{machineBarId:'laser'}}}});
  assert.deepEqual(moves,[['cnc','laser']]);
  await handleDragEnd({active:{data:{current:{machineBarId:'cnc'}}},over:{data:{current:{machineCalendarDrop:true}}}});
  assert.equal(moves.length,1);
});

function schedulePdfModule() {
  const files=[];
  function Pdf(options){const doc=new jsPDF(options);doc.save=name=>{files.push(name);return doc;};return doc;}
  const pdf=load('lib/machineSchedulePdf.ts',{'jspdf':{default:Pdf},'jspdf-autotable':{default:autoTable},'@/lib/calendarWeek':week,'@/lib/machineCalendar':helpers});
  return {...pdf,files};
}

test('machine PDF exports one day or Monday to Sunday, including only that machine in execution order', async () => {
  const pdf=schedulePdfModule();
  assert.deepEqual(plain(pdf.machineScheduleDays('2026-10-25','week')),['2026-10-19','2026-10-20','2026-10-21','2026-10-22','2026-10-23','2026-10-24','2026-10-25']);
  assert.throws(()=>pdf.machineScheduleDays('2026-02-30','day'));
  const orders=[{...order({CNC:{start:iso('2026-10-20'),end:iso('2026-10-20'),operator_details:'MDF specific instructions',progress:43,status:'running',day_order:{'2026-10-20':1}}}),titlu:'Second job'},
    {...order({CNC_1:{start:iso('2026-10-20'),end:iso('2026-10-20')}}),id:'excluded',titlu:'UNRELATED_MACHINE_JOB'},
    {...order({CNC:{start:iso('2026-10-20'),end:iso('2026-10-20'),day_order:{'2026-10-20':0}}}),id:'first',titlu:'First job'}];
  const doc=pdf.exportMachineSchedulePdf({machine:machines[0],orders,names:['CNC','CNC_1'],day:'2026-10-20',mode:'day'});
  const data=doc.output('arraybuffer');const parsed=await PDFDocument.load(data);
  assert.equal(parsed.getPageCount(),1);
  const text=doc.output();assert(text.includes('MDF specific instructions'));assert(!text.includes('UNRELATED_MACHINE_JOB'));
  assert(text.indexOf('First job')<text.indexOf('Second job'));assert(text.includes('43%'));
  const weekly=pdf.exportMachineSchedulePdf({machine:machines[0],orders:[],names:['CNC'],day:'2026-10-22',mode:'week'});
  assert.equal((await PDFDocument.load(weekly.output('arraybuffer'))).getPageCount(),7);
  assert(pdf.files[1].includes('2026-10-19_saptamana.pdf'));
});

test('machine PDF paginates long instructions and dense schedules without losing the last job', async () => {
  const pdf=schedulePdfModule();
  const orders=Array.from({length:30},(_,i)=>({...order({CNC:{start:iso('2026-10-20'),end:iso('2026-10-20'),operator_details:'Important instruction\n'.repeat(8),calendar_slot:i}}),id:'job-'+i,titlu:i===29?'LAST_JOB_PRINTED':'Job '+i}));
  const doc=pdf.exportMachineSchedulePdf({machine:machines[0],orders,names:['CNC'],day:'2026-10-20',mode:'day'});
  assert((await PDFDocument.load(doc.output('arraybuffer'))).getPageCount()>1);
  assert(doc.output().includes('LAST_JOB_PRINTED'));
});


test('unfinished machine jobs carry over daily without changing their original dates or metadata', () => {
  for (const status of ['idle','running','paused','problem']) {
    const record=order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-19'),status,progress:100,operator_details:'Keep instructions',problem_desc:'Keep problem'}});
    const before=structuredClone(record);
    for(const today of ['2026-10-20','2026-10-21','2026-10-25']) {
      const tasks=helpers.machineTasksForDay([record],machines[0],today,['CNC'],today);
      assert.equal(tasks.length,1);assert.equal(tasks[0].order.id,'order');
      const late=helpers.machineCarryoverInfo(tasks[0],today,today);
      assert.equal(late.days,week.dayKeyDiff('2026-10-19',today));assert.equal(late.plannedEnd,'2026-10-19');
      const operator=helpers.tasksForMachineOperator([record],'CNC',new Date(iso(today)),['CNC'],new Date(iso(today)));
      assert.equal(operator.length,1,'Calendar and operator share the same carryover');
    }
    assert.deepEqual(record,before,'Carryover never overwrites the schedule, progress or instructions');
    assert.equal(helpers.machineTasksForDay([record],machines[0],'2026-10-21',['CNC'],'2026-10-20').length,0,'Do not predict unconfirmed delays in future days');
  }
});

test('multi-day work becomes late only after its last planned day', () => {
  const record=order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-23'),status:'running'}});
  const task=helpers.machineTasksForDay([record],machines[0],'2026-10-20',['CNC'],'2026-10-20')[0];
  assert.equal(helpers.machineCarryoverInfo(task,'2026-10-20','2026-10-20'),null);
  assert.equal(helpers.machineCarryoverInfo(task,'2026-10-23','2026-10-23'),null);
  assert.equal(helpers.machineCarryoverInfo(task,'2026-10-24','2026-10-24').days,1);
  const f=operatorFixture();
  assert.equal(f.handlers.getTaskInfo(f.task).isRestanta,false,'Operator does not flag an active multi-day interval as late');
});

test('carryover catches up after weekends and counts calendar days across DST', () => {
  const record=order({CNC:{start:iso('2026-10-23'),end:iso('2026-10-23'),status:'problem',progress:66}});
  const monday='2026-10-26';
  const task=helpers.machineTasksForDay([record],machines[0],monday,['CNC'],monday)[0];
  assert.equal(helpers.machineCarryoverInfo(task,monday,monday).days,3);
  assert.equal(task.plan.progress,66);assert.equal(task.plan.status,'problem');
  assert.equal(helpers.machineTasksForDay([record],machines[0],'2026-10-24',['CNC'],monday).length,1);
  assert.equal(helpers.machineTasksForDay([record],machines[0],'2026-10-25',['CNC'],monday).length,1);
});

test('completion stops automatic carryover and retains the days actually spent overdue', async () => {
  const record=order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-19'),status:'finished',completed_at:iso('2026-10-21')}});
  const completed=helpers.machineTasksForDay([record],machines[0],'2026-10-21',['CNC'],'2026-10-23');
  assert.equal(completed.length,1);assert.equal(helpers.machineCarryoverInfo(completed[0],'2026-10-21','2026-10-23').days,2);
  assert.equal(helpers.machineTasksForDay([record],machines[0],'2026-10-22',['CNC'],'2026-10-23').length,0);
  const f=operatorFixture();await f.handlers.handleFinish(f.task);
  assert(f.db.planificare_resurse.CNC__second.completed_at,'Real-order Finish persists the actual completion time');
  assert.equal(f.db.planificare_resurse.CNC__second.end,iso('2026-10-24'));
});

test('legacy completed, cancelled and delivered jobs never continue into today', () => {
  for(const variant of [{status:'finished'}, {status:'running',orderStatus:'livrat'}, {status:'idle',orderStatus:'anulata'}]) {
    const record={...order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-19'),status:variant.status}}),status:variant.orderStatus};
    assert.equal(helpers.machineTasksForDay([record],machines[0],'2026-10-20',['CNC'],'2026-10-20').length,0);
  }
});

test('standalone jobs use the same automatic carryover and stop on completion', () => {
  let row={id:'free',...standalone.standaloneTaskPayload({...freeInput,start:'2026-10-19',end:'2026-10-19'})};
  const current=()=>standalone.standaloneTasksAsOrders([row],machines);
  assert.equal(helpers.machineTasksForDay(current(),machines[0],'2026-10-20',['CNC'],'2026-10-20').length,1);
  row={...row,...standalone.standalonePlanPayload(row,{status:'finished'} )};
  const metadata=standalone.standaloneMetadata(row);metadata.plan.completed_at=iso('2026-10-20');row.notes=JSON.stringify(metadata);
  assert.equal(helpers.machineTasksForDay(current(),machines[0],'2026-10-20',['CNC'],'2026-10-21').length,1);
  assert.equal(helpers.machineTasksForDay(current(),machines[0],'2026-10-21',['CNC'],'2026-10-21').length,0);
});

test('calendar day refreshes at midnight, on focus and after tab visibility changes', () => {
  let now='2026-10-19',state,interval,cleanup;const events={},removed=[];
  class CalendarDate extends Date {constructor(...args){super(...(args.length?args:[now+'T12:00:00']));}}
  const hook=load('hooks/useCalendarToday.ts',{
    react:{useState:initial=>{state=initial();return[state,value=>{state=value;}];},useEffect:effect=>{cleanup=effect();}},
    '@/lib/calendarWeek':week,
  },{Date:CalendarDate,setInterval:(callback,ms)=>{assert.equal(ms,30000);interval=callback;return 1;},clearInterval:id=>removed.push(id),window:{addEventListener:(name,callback)=>events[name]=callback,removeEventListener:name=>removed.push(name)},document:{addEventListener:(name,callback)=>events[name]=callback,removeEventListener:name=>removed.push(name)}});
  assert.equal(hook.useCalendarToday(),'2026-10-19');now='2026-10-20';interval();assert.equal(state,'2026-10-20');
  now='2026-10-21';events.focus();assert.equal(state,'2026-10-21');
  now='2026-10-24';events.visibilitychange();assert.equal(state,'2026-10-24');cleanup();assert.equal(removed.length,3);
});


test('machine PDF includes carried-over work and the original planned deadline', () => {
  const pdf=schedulePdfModule(),now=new Date(),today=week.toLocalDateStr(now),previous=week.toLocalDateStr(week.addDays(now,-1));
  const records=[order({CNC:{start:iso(previous),end:iso(previous),status:'paused',progress:60,operator_details:'Retained instructions'}})];
  const doc=pdf.exportMachineSchedulePdf({machine:machines[0],orders:records,names:['CNC'],day:today,mode:'day'});
  assert(doc.output().includes('Reportata automat'));assert(doc.output().includes(previous));assert(doc.output().includes('60%'));
});


test('stable machine drag IDs recover jobs and standalone tasks after their source unmounts', () => {
  for (const id of ['order', 'machine-task:standalone']) {
    const record={...order({CNC:{status:'idle'},CNC_1__clone_2:{status:'problem'}}),id};
    for (const surface of ['drawer','calendar']) {
      const task=helpers.machineTaskFromDragId(`machine-task:${id}:CNC_1__clone_2:${surface}:2026-10-23`,[record],machines);
      assert.equal(task.order,record);assert.equal(task.key,'CNC_1__clone_2');assert.equal(task.machine.id,'cnc1');
    }
    for (const drag of [`machine-task:${id}:missing:drawer:2026-10-23`,`machine-task:deleted:CNC:calendar:2026-10-23`,'source','machine-bar:cnc']) {
      assert.equal(helpers.machineTaskFromDragId(drag,[record],machines),undefined);
    }
  }
});

test('Shift machine drop opens an editable draft and never saves before confirmation', async () => {
  const sourceOrder=order({CNC:{start:iso('2026-10-23'),end:iso('2026-10-26'),status:'problem',progress:63,operator_details:'Keep me'}});
  const task={order:sourceOrder,machine:machines[0],key:'CNC',plan:sourceOrder.planificare_resurse.CNC};
  const opened=[],scheduled=[];
  const context={machineDragRef:{current:null},machineTaskFromDragId:helpers.machineTaskFromDragId,setDraggingEntry:()=>{},setDraggingMachineTask:()=>{},setDraggingSearchOrder:()=>{},draggingMachineTask:task,
    isReadOnly:false,dndBusy:false,shiftDownRef:{current:true},machineCloneDraft:machineClones.machineCloneDraft,setMachineClone:draft=>opened.push(draft),
    machineCalendar:{busy:false,machines,orders:[sourceOrder],schedule:async(...args)=>scheduled.push(args)},alert:message=>{throw Error(message);}};
  const {handleDragEnd}=extracted('app/calendar/page.tsx',['handleDragEnd'],context);
  const drop={data:{current:{machineCalendarDrop:true,machineId:'cnc1',day:'2026-10-30'}}};
  await handleDragEnd({active:{data:{current:{machineTask:task}}},over:drop});
  assert.equal(opened.length,1);assert.equal(scheduled.length,0);assert.equal(opened[0].start,'2026-10-30');assert.equal(opened[0].end,'2026-11-02');
  assert.equal(opened[0].operatorDetails,'Keep me');assert.equal(sourceOrder.planificare_resurse.CNC.progress,63);
  // Lose both live metadata and visual state when the drawer switches.
  context.draggingMachineTask=null;
  const id='machine-task:order:CNC:drawer:2026-10-23';
  context.machineDragRef.current={id,task,clone:true};
  await handleDragEnd({active:{id,data:{current:{}}},over:drop});assert.equal(opened.length,2);
  assert.equal(context.machineDragRef.current,null,'End always clears the captured drag');
  context.machineDragRef.current={id:'unrelated-drag',task:{...task,key:'wrong'},clone:true};
  await handleDragEnd({active:{id,data:{current:{}}},over:drop});assert.equal(opened.length,3);
  assert.equal(opened[2].source.key,'CNC','Stable ID recovery ignores a stale snapshot');
  context.shiftDownRef.current=false;
  await handleDragEnd({active:{data:{current:{machineTask:task}}},activatorEvent:{shiftKey:true},over:drop});assert.equal(opened.length,4);
  await handleDragEnd({active:{data:{current:{machineTask:task}}},activatorEvent:{shiftKey:false},over:drop});
  assert.equal(scheduled.length,1,'Ordinary drag retains its existing scheduling behavior');
});

test('cloning an order preserves its source and existing target operations while resetting execution state', async () => {
  const record=order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-21'),status:'finished',progress:100,completed_at:iso('2026-10-21'),problem_active:true,problem_desc:'Old problem',operator_details:'Instructions',pending_problem_alert:{group:'old'},pending_postpone_alert:{group:'old'},day_order:{'2026-10-19':8}},CNC_1:{start:iso('2026-10-20'),end:iso('2026-10-20'),status:'running',progress:55}});
  const original=structuredClone(record.planificare_resurse);
  const f=calendar([record]);const task={order:record,machine:machines[0],key:'CNC',plan:record.planificare_resurse.CNC};
  const draft=machineClones.machineCloneDraft(task,machines[1],'2026-10-24');draft.operatorDetails='Edited copy instructions';
  await f.hook.saveClone(draft);
  const updated=f.database.get('order');
  assert.deepEqual(updated.planificare_resurse.CNC,original.CNC);assert.deepEqual(updated.planificare_resurse.CNC_1,original.CNC_1);
  const copy=updated.planificare_resurse.CNC_1__clone_1;
  assert.equal(copy.status,'idle');assert.equal(copy.progress,0);assert.equal(copy.operator_details,'Edited copy instructions');
  for(const field of ['completed_at','problem_active','problem_desc','pending_problem_alert','pending_postpone_alert'])assert.equal(copy[field],undefined);
  assert.equal(helpers.machineDay(copy.start),'2026-10-24');assert.equal(helpers.machineDay(copy.end),'2026-10-26');
  assert.equal(f.database.size,1,'Cloning a machine operation never duplicates the order itself');
  await f.hook.saveClone(draft);assert(f.database.get('order').planificare_resurse.CNC_1__clone_2,'Existing copies are not overwritten');
});

test('standalone Shift cloning creates an independent task with edited text and both paths', async () => {
  const original={id:'original',...standalone.standaloneTaskPayload({...freeInput,printServerPath:'P:/Original'})};
  const metadata=standalone.standaloneMetadata(original);metadata.plan.status='running';metadata.plan.progress=72;metadata.plan.operator_details='Specific notes';original.notes=JSON.stringify(metadata);
  const sourceBefore=structuredClone(original),taskOrder=standalone.standaloneTasksAsOrders([original],machines)[0];
  const task={order:taskOrder,machine:machines[0],key:'CNC',plan:taskOrder.planificare_resurse.CNC};
  const draft=machineClones.machineCloneDraft(task,machines[1],'2026-10-24');draft.title='Edited clone';draft.details='Edited details';draft.serverPath='Z:/Copy';draft.printServerPath='P:/Copy';draft.operatorDetails='Copy notes';
  const f=calendar([],{standalone:[original]});await f.hook.saveClone(draft);
  assert.deepEqual(f.standaloneDatabase.get('original'),sourceBefore);assert.equal(f.standaloneDatabase.size,2);assert.equal(f.database.size,0);
  const copy=[...f.standaloneDatabase.values()].find(row=>row.id!=='original');const cloned=standalone.standaloneMetadata(copy);
  assert.equal(copy.group_id,'machine-task:cnc1');assert.equal(copy.text,'Edited clone');assert.equal(cloned.details,'Edited details');
  assert.equal(cloned.serverPath,'Z:/Copy');assert.equal(cloned.printServerPath,'P:/Copy');assert.equal(cloned.plan.operator_details,'Copy notes');
  assert.equal(cloned.plan.progress,0);assert.equal(cloned.plan.status,'idle');
});

test('clone validation and deleted sources produce no partial writes', async () => {
  const record=order({CNC:{start:iso('2026-10-19'),end:iso('2026-10-19')}}),task={order:record,machine:machines[0],key:'CNC',plan:record.planificare_resurse.CNC};
  const f=calendar([record]),draft=machineClones.machineCloneDraft(task,machines[1],'2026-10-20');
  await assert.rejects(f.hook.saveClone({...draft,end:'2026-10-19'}));assert.equal(f.writes.length,0);
  f.database.get(record.id).planificare_resurse={};await assert.rejects(f.hook.saveClone(draft));assert.equal(f.writes.length,0);
});


test('machine order details save both paths without resetting progress or other operations', async () => {
  const record={...order({CNC:{status:'running',progress:76,operator_details:'Old'},CNC_1:{progress:28}}),manual_path:'old',path_nas_print:'old-print'};
  const f=calendar([record]);const task={order:record,machine:machines[0],key:'CNC',plan:record.planificare_resurse.CNC};
  await f.hook.saveTaskDetails(task,'New notes',{serverPath:' Z:/Production ',printServerPath:' P:/Print '});
  const saved=f.database.get('order');assert.equal(saved.manual_path,'Z:/Production');assert.equal(saved.path_nas_print,'P:/Print');
  assert.equal(saved.planificare_resurse.CNC.progress,76);assert.equal(saved.planificare_resurse.CNC.status,'running');
  assert.deepEqual(saved.planificare_resurse.CNC_1,record.planificare_resurse.CNC_1);
  await f.hook.saveTaskDetails(task,'Only notes');assert.equal(f.database.get('order').manual_path,'Z:/Production');
  await f.hook.saveTaskDetails(task,'Notes',{serverPath:'',printServerPath:''});assert.equal(f.database.get('order').path_nas_print,'');
});

const linkInput={machineId:'cnc',title:'Original task',details:'Original material notes',serverPath:'Z:/Cut',printServerPath:'P:/Print',start:'2026-10-21',end:'2026-10-23'};
function linkSource(){const source={id:'to-link',...standalone.standaloneTaskPayload(linkInput)};const data=JSON.parse(source.notes);data.plan={...data.plan,status:'problem',progress:63,problem_active:true,problem_desc:'Material',operator_details:'Operator instructions',day_order:{'2026-10-21':4},calendar_slot:4};source.notes=JSON.stringify(data);return source;}

test('linking preserves the complete task and creates a separate operation on the existing order', async () => {
  const source=linkSource(),record={...order({CNC:{progress:20},CNC_1:{progress:30}}),manual_path:'Existing',path_nas_print:'Existing print'};
  const f=calendar([record],{standalone:[source]});
  await f.hook.linkStandalone(source.id,'order',linkInput);
  const saved=f.database.get('order'),plan=saved.planificare_resurse['CNC__task_to-link'];
  assert.deepEqual(saved.planificare_resurse.CNC,record.planificare_resurse.CNC);assert.deepEqual(saved.planificare_resurse.CNC_1,record.planificare_resurse.CNC_1);
  assert.equal(plan.progress,63);assert.equal(plan.status,'problem');assert.equal(plan.problem_desc,'Material');assert.equal(plan.operator_details,'Operator instructions');
  assert.equal(plan.source_task.title,linkInput.title);assert.equal(plan.source_task.details,linkInput.details);assert.equal(plan.source_task.serverPath,linkInput.serverPath);
  assert.equal(plan.day_order['2026-10-21'],4);assert.equal(helpers.machineDay(plan.end),linkInput.end);
  assert.equal(saved.manual_path,linkInput.serverPath);assert.equal(saved.path_nas_print,linkInput.printServerPath);assert.equal(saved.in_productie,true);
  assert.equal(f.standaloneDatabase.size,0);assert.equal(f.database.size,1);
});

test('empty task paths preserve existing order paths when linking', async () => {
  const source=linkSource(),f=calendar([{...order(),manual_path:'Keep cutting',path_nas_print:'Keep print'}],{standalone:[source]});
  await f.hook.linkStandalone(source.id,'order',{...linkInput,serverPath:'',printServerPath:''});
  assert.equal(f.database.get('order').manual_path,'Keep cutting');assert.equal(f.database.get('order').path_nas_print,'Keep print');
});

test('failed target write keeps the source, pins the destination and can safely retry', async () => {
  const source=linkSource(),options={standalone:[source],failOrderWrite:true};
  const f=calendar([order(),{...order(),id:'other'}],options);
  await assert.rejects(f.hook.linkStandalone(source.id,'order',linkInput));assert(f.standaloneDatabase.has(source.id));
  assert.equal(standalone.standaloneMetadata(f.standaloneDatabase.get(source.id)).linkTargetId,'order');
  options.failOrderWrite=false;
  await assert.rejects(f.hook.linkStandalone(source.id,'other',linkInput));assert.deepEqual(f.database.get('other').planificare_resurse,{});
  await assert.rejects(f.hook.saveStandalone(linkInput,source.id));
  await f.hook.linkStandalone(source.id,'order',linkInput);assert.equal(f.standaloneDatabase.size,0);
});

test('failed source cleanup retries without duplicating operations or overwriting new operator progress', async () => {
  const source=linkSource(),options={standalone:[source],failDelete:true};const f=calendar([order()],options);
  await assert.rejects(f.hook.linkStandalone(source.id,'order',linkInput));assert(f.standaloneDatabase.has(source.id));
  const plan=f.database.get('order').planificare_resurse['CNC__task_to-link'];plan.progress=90;plan.operator_details='Changed after linking';
  options.failDelete=false;await f.hook.linkStandalone(source.id,'order',linkInput);
  assert.equal(Object.keys(f.database.get('order').planificare_resurse).length,1);assert.equal(plan.progress,90);assert.equal(plan.operator_details,'Changed after linking');assert.equal(f.standaloneDatabase.size,0);
});

test('link validation refuses delivered orders, invalid periods and moved source tasks before writes', async () => {
  for(const status of ['livrat','anulata']){const source=linkSource(),f=calendar([{...order(),status}],{standalone:[source]});await assert.rejects(f.hook.linkStandalone(source.id,'order',linkInput));assert.equal(f.writes.length,0);assert(f.standaloneDatabase.has(source.id));}
  const source=linkSource(),f=calendar([order()],{standalone:[source]});
  await assert.rejects(f.hook.linkStandalone(source.id,'order',{...linkInput,end:'2026-10-01'}));assert.equal(f.writes.length,0);
  await assert.rejects(f.hook.linkStandalone(source.id,'order',{...linkInput,machineId:'cnc1'}));assert.equal(f.writes.length,0);
});


test('customization merges only the selected user and preserves print, Gantt, recipients and future settings',()=>{
  const original={server_paths:{print:'P:/Print'},operator_alerts:{recipient_user_ids:['recipient']},ui_preferences:{gantt_user_ids:['gantt'],customization_users:{other:{hidden:['calendar']}}}};
  const mine=uiCustomization.normalizeCustomization();mine.hidden=['warehouse'];mine.order.reverse();mine.shortcuts.home='Ctrl+H';
  const updated=uiCustomization.withUserCustomization(original,'me',mine);
  assert.deepEqual(plain(updated.server_paths),original.server_paths);assert.deepEqual(plain(updated.operator_alerts),original.operator_alerts);
  assert.deepEqual(plain(updated.ui_preferences.customization_users.other),original.ui_preferences.customization_users.other);
  assert.deepEqual(plain(uiCustomization.userCustomization(updated,'me')),plain(mine));
  assert.equal(original.ui_preferences.customization_users.me,undefined);
  assert.equal(uiCustomization.userCustomization(updated,'other').hidden[0],'calendar');
});

test('customization normalizes unknown menu IDs and duplicate ordering without restoring disabled shortcuts',()=>{
  const result=uiCustomization.normalizeCustomization({order:['calendar','calendar','bad'],hidden:['bad','calendar'],shortcuts:{home:'',search:'Ctrl+K'}});
  assert.equal(result.order[0],'calendar');assert.equal(new Set(result.order).size,uiCustomization.NAV_ITEMS.length);
  assert.deepEqual(plain(result.hidden),['calendar']);assert.equal(result.shortcuts.home,'');assert.equal(result.shortcuts.search,'Ctrl+K');assert.equal(result.shortcuts.back,'Escape');
});

test('shortcut validation identifies duplicates, malformed modifiers and overly long sequences',()=>{
  const value=uiCustomization.normalizeCustomization();assert.equal(uiCustomization.customizationErrors(value).length,0);
  value.shortcuts.search='ctrl+k';value.shortcuts.newTask='Ctrl+K';assert(uiCustomization.customizationErrors(value).some(message=>message.includes('aceea')));
  value.shortcuts.newTask='Ctrl+Ctrl+Q';assert(uiCustomization.customizationErrors(value).length);
  value.shortcuts.newTask='A B C';assert(uiCustomization.customizationErrors(value).length);
  value.shortcuts.newTask='Ctrl+Shift+Q';assert.equal(uiCustomization.customizationErrors(value).length,0);
});

test('physical Backquote, shifted keys and keyboard aliases normalize consistently',()=>{
  const chord=options=>uiCustomization.keyboardChord({key:'~',code:'Backquote',ctrlKey:false,altKey:false,shiftKey:true,metaKey:false,...options});
  assert.equal(chord({}),'Shift+Backquote');assert.equal(chord({key:'q',code:'KeyQ',ctrlKey:true,shiftKey:false}),'Ctrl+Q');
  assert.equal(chord({key:'Control',code:'ControlLeft',ctrlKey:true,shiftKey:false}),'');
  assert.equal(uiCustomization.normalizeChord('shift+ctrl+k'),'Ctrl+Shift+K');
  assert.equal(uiCustomization.normalizeChord('esc'),'Escape');
});

test('shortcut prefixes delay the single action and execute only the matching sequence',async()=>{
  const actions=[],engine=uiCustomization.createShortcutDispatcher({search:'Backquote',newTask:'Backquote Q',home:'Escape Escape',back:'Escape'},action=>actions.push(action),5);
  engine.feed('Backquote');assert.deepEqual(actions,[]);engine.feed('Q');await new Promise(resolve=>setTimeout(resolve,15));assert.deepEqual(actions,['newTask']);
  engine.feed('Backquote');await new Promise(resolve=>setTimeout(resolve,15));assert.deepEqual(actions,['newTask','search']);
  engine.feed('Escape');engine.feed('Escape');await new Promise(resolve=>setTimeout(resolve,15));assert.deepEqual(actions,['newTask','search','home']);
  engine.feed('Escape');engine.reset();await new Promise(resolve=>setTimeout(resolve,15));assert.equal(actions.length,3);
});

function shortcutHarness(preferences, options={}){
  let handler,cleanup;const routes=[],events=[];
  const document={querySelector:selector=>selector.includes('data-machine-alert-overlay')?(options.alert||options.capture):options.dialog,activeElement:{closest:()=>options.editable}};
  const {default: Shortcuts}=load('components/GlobalShortcuts.tsx',{
    react:{useEffect:effect=>{cleanup=effect();}},
    'next/navigation':{useRouter:()=>({push:route=>routes.push(route),back:()=>routes.push('back')}),usePathname:()=>'/calendar'},
    '@/context/AuthProvider':{useAuth:()=>({user:{id:'me'}})},
    '@/hooks/usePermissions':{usePermissions:()=>({homePage:'/hala',can:zone=>options.denied===zone?'none':'edit',loading:false})},
    '@/context/UiCustomizationProvider':{useUiCustomization:()=>({preferences,ganttAllowed:!!options.gantt})},
    '@/lib/uiCustomization':uiCustomization,
  },{document,CustomEvent:class{constructor(type){this.type=type;}},window:{dispatchEvent:event=>events.push(event.type),addEventListener:(type,fn)=>{if(type==='keydown')handler=fn;},removeEventListener(){}}});
  Shortcuts();
  return {routes,events,cleanup,press:(key,extra={})=>{let prevented=false;handler({key,code:key==='`'?'Backquote':key,ctrlKey:false,shiftKey:false,altKey:false,metaKey:false,preventDefault(){prevented=true;},stopImmediatePropagation(){},...extra});return prevented;}};
}

test('global actions use saved chords immediately and no longer respond to replaced defaults',()=>{
  const settings=uiCustomization.normalizeCustomization();Object.assign(settings.shortcuts,{search:'Ctrl+K',newTask:'Ctrl+Q',sidebar:'Alt+B',home:'Ctrl+H','nav:calendar':'Alt+C'});
  const f=shortcutHarness(settings);f.press('k',{ctrlKey:true});f.press('q',{ctrlKey:true});f.press('b',{altKey:true});f.press('h',{ctrlKey:true});f.press('c',{altKey:true});
  assert.deepEqual(f.events,['app-command-palette-toggle','personal-task-quick-create','app-sidebar-toggle']);assert.deepEqual(f.routes,['/hala','/calendar']);
  assert.equal(f.press('`'),true,'Prefix remains available for the unchanged Quick Tasks action');f.cleanup();
});

test('customization navigation respects permissions and separate Gantt activation, while hiding is only visual',()=>{
  const settings=uiCustomization.normalizeCustomization();settings.hidden=['orders'];
  const f=shortcutHarness(settings,{denied:'calendar'});settings.shortcuts['nav:calendar']='Alt+C';
  f.press('4');assert.deepEqual(f.routes,[]);f.press('3');assert.deepEqual(f.routes,['/comenzi']);f.cleanup();
  const allowed=shortcutHarness(settings,{gantt:true});allowed.press('4');assert.deepEqual(allowed.routes,['/productie']);allowed.cleanup();
});

test('shortcuts do not interfere with typing, dialogs, recording, repeated events or operator alerts',()=>{
  const settings=uiCustomization.normalizeCustomization();settings.shortcuts.search='Ctrl+K';
  for(const options of [{editable:true},{dialog:true},{capture:true},{alert:true}]){
    const f=shortcutHarness(settings,options);f.press('k',{ctrlKey:true});f.press('3');assert.deepEqual(f.events,[]);assert.deepEqual(f.routes,[]);f.cleanup();
  }
  const f=shortcutHarness(settings);f.press('3',{repeat:true});f.press('3',{isComposing:true});assert.deepEqual(f.routes,[]);f.cleanup();
});

test('tutorial shortcut capture never queues Back or Home after Escape closes the guide',async()=>{
  const options={capture:true},f=shortcutHarness(uiCustomization.normalizeCustomization(),options);
  f.press('Escape');f.press('Escape');f.press('3');options.capture=false;
  await new Promise(resolve=>setTimeout(resolve,550));
  assert.deepEqual(f.routes,[]);assert.deepEqual(f.events,[]);f.cleanup();
});


test('finished jobs and standalone tasks move after active work, with the latest completion last',()=>{
  const day='2026-10-23',plan=(status,rank,time)=>({start:iso(day),end:iso(day),status,calendar_slot:rank,...(time?{completed_at:time}:{})});
  const records=[{...order({CNC:plan('finished',0,iso(day))}),id:'just-finished'},
    {...order({CNC:plan('running',3)}),id:'active-later'},
    {...order({CNC:plan('idle',1)}),id:'active-first'},
    {...order({CNC:plan('finished',4,'2026-10-23T08:00:00Z')}),id:'machine-task:free',_standaloneTaskId:'free'}];
  const ids=()=>Array.from(helpers.machineTasksForDay(records,machines[0],day,['CNC'],day),task=>task.order.id);
  assert.deepEqual(ids(),['active-first','active-later','machine-task:free','just-finished']);
  assert.deepEqual(Array.from(helpers.tasksForMachineOperator(records,'CNC',new Date(iso(day)),['CNC'],new Date(iso(day))),task=>task.id),ids());
  records[0].planificare_resurse.CNC={...records[0].planificare_resurse.CNC,status:'idle',completed_at:undefined};
  assert.deepEqual(ids(),['just-finished','active-first','active-later','machine-task:free'],'Reopening restores the saved execution priority');
});

test('legacy finished plans without timestamps remain at the bottom in stable saved order',()=>{
  const day='2026-10-23',plan=(status,rank)=>({start:iso(day),end:iso(day),status,day_order:{[day]:rank}});
  const records=[{...order({CNC:plan('finished',1)}),id:'done1'},{...order({CNC:plan('finished',0)}),id:'done0'},{...order({CNC:plan('paused',50)}),id:'pending'}];
  assert.deepEqual(Array.from(helpers.machineTasksForDay(records,machines[0],day,['CNC'],day),task=>task.order.id),['pending','done0','done1']);
});

test('manual ordering cannot move finished work above active jobs',async()=>{
  const day='2026-10-23',records=[{...order({CNC:{start:iso(day),end:iso(day),status:'idle',calendar_slot:0}}),id:'active'},
    {...order({CNC:{start:iso(day),end:iso(day),status:'finished',calendar_slot:1}}),id:'done'}];
  const f=calendar(records),tasks=helpers.machineTasksForDay(records,machines[0],day,['CNC'],day);
  await f.hook.reorderTask(tasks[0],day,1);await f.hook.reorderTask(tasks[1],day,-1);assert.equal(f.writes.length,0);
});

test('main-calendar drop schedules the existing unbound workflow node without adding a legacy plan', async () => {
  const workflow={saved:true,root:'workflow-root',revision:7,nodes:[{id:'existing-cnc',machineId:'cnc',instructions:'Keep instructions',incoming:['wood'],requiresScheduling:true}]};
  const fixture=calendar([order()],{workflow,workflowRequest:async(body,store)=>{assert.equal(body.action,'plan');assert.equal(body.nodeId,'existing-cnc');assert.equal(body.slot,4);workflow.nodes[0].binding={type:'task',taskId:'linked-task'};store.set('linked-task',{id:'linked-task',group_id:'machine-task:cnc',text:'Comanda',day:body.start,slot:4,done:false,notes:JSON.stringify({version:1,details:'Keep details',plan:{start:body.start,end:body.end,progress:37,status:'paused',calendar_slot:4}})});}});
  await fixture.hook.schedule('order','cnc','2026-10-20',undefined,4);
  assert.deepEqual(Object.keys(fixture.database.get('order').planificare_resurse),[]);assert.equal(fixture.workflowRequests.filter(r=>r.action==='plan').length,1);
  await fixture.hook.schedule('order','cnc','2026-10-23');assert.equal(fixture.workflowRequests.filter(r=>r.action==='plan').length,1,'A repeat drop reschedules instead of creating another operation');assert.equal(fixture.standaloneDatabase.size,1);assert.equal(standalone.standaloneMetadata(fixture.standaloneDatabase.get('linked-task')).plan.progress,37);
});
test('workflow drop rejects ambiguous repeated machine stages without creating an extra operation', async () => {
  const fixture=calendar([order()],{workflow:{saved:true,root:'workflow-root',revision:1,nodes:[{id:'stage1',machineId:'cnc'},{id:'stage2',machineId:'cnc'}]}});
  await assert.rejects(fixture.hook.schedule('order','cnc','2026-10-20'),/mai multe etape/);assert.equal(fixture.writes.length,0);assert.equal(fixture.workflowRequests.length,1);
});
test('a machine absent from the workflow still uses the existing calendar assignment', async () => {
  const fixture=calendar([order()],{workflow:{saved:true,root:'workflow-root',revision:1,nodes:[{id:'other',machineId:'cnc1'}]}});
  await fixture.hook.schedule('order','cnc','2026-10-20');assert.equal(fixture.database.get('order').planificare_resurse.CNC.progress,0);
});


test('a previous day drawer date never schedules a new job in the past while its window arrangement persists',()=>{
 const raw=JSON.stringify({dateStamp:'2026-11-16',dates:{cnc:'2026-11-16'},ranges:{cnc:{before:2,after:3}}});
 const fresh=drawerLayouts.readDrawerLayout(raw,'2026-12-02');assert.deepEqual(plain(fresh.dates),{});assert.deepEqual(plain(fresh.ranges),{cnc:{before:2,after:3}});
 const sameDay=drawerLayouts.readDrawerLayout(JSON.stringify({dateStamp:'2026-12-02',dates:{cnc:'2026-12-03'},ranges:{cnc:{before:1,after:2}}}),'2026-12-02');assert.equal(sameDay.dates.cnc,'2026-12-03','An intentional date choice remains while navigating within the same day');
 assert.deepEqual(plain(drawerLayouts.readDrawerLayout(JSON.stringify({dates:{cnc:'2026-11-16'},ranges:{cnc:{before:0,after:2}}}),'2026-12-02')),{dates:{},ranges:{cnc:{before:0,after:2}}},'Legacy saved dates are reset without losing the layout');
 const machine={id:'cnc',nume:'CNC'},task={machine,key:'CNC',order:{id:'new',termen_limita:'2026-12-03'},plan:helpers.moveMachinePlan({progress:0,status:'idle'},'2026-12-02',0)};assert.equal(helpers.machineCarryoverInfo(task,'2026-12-02','2026-12-02'),null,'Freshly scheduled work is not overdue');
 task.plan={start:'2026-11-25T12:00:00',end:'2026-11-25T12:00:00'};assert.equal(helpers.machineCarryoverInfo(task,'2026-12-02','2026-12-02').days,7,'An older job uses its own scheduled deadline');
});


test('drawer dates reset immediately at midnight or after a sleeping tab wakes, retaining the chosen number of days',()=>{
 let today='2026-12-02',stored=JSON.stringify({dateStamp:'2026-11-16',dates:{cnc:'2026-11-16'},ranges:{cnc:{before:1,after:2}}}),index=0;
 const states=[],effects=[];const react={useState:initial=>{const current=index++;if(!(current in states))states[current]=typeof initial==='function'?initial():initial;return[states[current],change=>{states[current]=typeof change==='function'?change(states[current]):change;}];},useEffect:effect=>effects.push(effect)};
 const hook=load('hooks/useMachineDrawerLayout.ts',{react,'./useCalendarToday':{useCalendarToday:()=>today}},{queueMicrotask:callback=>callback(),localStorage:{getItem:()=>stored,setItem:(key,value)=>{stored=value;}}});
 const render=()=>{index=0;return hook.useMachineDrawerLayout('drawers');},flush=()=>{for(const effect of effects.splice(0))effect();};
 render();flush();let current=render();assert.deepEqual(plain(current.dates),{});assert.deepEqual(plain(current.ranges),{cnc:{before:1,after:2}});
 current.setDates(previous=>({...previous,cnc:'2026-12-04'}));current=render();assert.equal(current.dates.cnc,'2026-12-04');assert.equal(JSON.parse(stored).dateStamp,'2026-12-02');
 today='2026-12-03';current=render();assert.deepEqual(plain(current.dates),{},'Stale date is hidden before effects run');flush();current=render();assert.deepEqual(plain(current.dates),{});assert.deepEqual(plain(current.ranges),{cnc:{before:1,after:2}});
});
