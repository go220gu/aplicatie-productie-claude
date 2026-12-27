"use client";
import CalendarWorkDragHandle from '@/components/CalendarWorkDragHandle';
import { WorkflowOverview, WorkflowJobHeading, WorkflowInstructions } from '@/components/WorkflowControls';
import { useWorkflowContext } from '@/context/WorkflowProvider';
import { DependencyBadge, DependencySettingsButton } from '@/components/OperationDependencies';
import { useOperationDependenciesContext } from '@/context/OperationDependenciesProvider';
import { useMaterialAvailabilityContext } from '@/context/MaterialAvailabilityProvider';
import { FeatureGate, useAppFeature } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import WorkflowIssueResolveButton from "@/components/WorkflowIssueResolveButton";
import { machineProductionTarget } from '@/lib/productionTaskTargets';
import CalendarProductionIndicator from '@/components/CalendarProductionIndicator';
import { useCalendarProductionContext } from '@/context/CalendarProductionProvider';

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDndMonitor, useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowUp, ArrowDown, Bell, ChevronLeft, ChevronRight, FolderOpen, Plus, RefreshCw, SlidersHorizontal, Trash2, X } from "lucide-react";
import { addDays, getWeekDays, startOfWeekMonday, toLocalDateStr } from "@/lib/calendarWeek";
import { machineCarryoverInfo, machineHasProblem, machineProgress, machineStatus, machineTaskDates, machineTasksForDay, type MachineCalendarTask, type MachineOrder, type MachinePlan, type MachineTag } from "@/lib/machineCalendar";
import { MACHINE_TASK_PREFIX, type StandaloneTaskInput } from "@/lib/machineStandaloneTasks";
import { useMachineDrawerLayout } from "@/hooks/useMachineDrawerLayout";
import { useCalendarToday } from "@/hooks/useCalendarToday";
import MachineHoverDrawer from "@/components/MachineHoverDrawer";
import MachineBarChip from "@/components/MachineBarChip";
import MachineBarTitle from "@/components/MachineBarTitle";
import { MachineBarSettings, useMachineBarRows, useMachineBarCompact } from "@/components/MachineBarLayout";
import MachineProgressDial from '@/components/MachineProgressDial';
import { useQuickProgress } from '@/context/QuickProgressProvider';
import MachineOrderSearch from "@/components/MachineOrderSearch";
import ServerFolderBrowser from "@/components/ServerFolderBrowser";
import OpenExplorerButton from "@/components/OpenExplorerButton";
import { DEFAULT_PRINT_RECENT_DAYS, serverRootStorageKey, type ServerFilePurpose } from "@/lib/serverPaths";
import type { MachinePdfMode } from "@/lib/machineSchedulePdf";

export type MachineCalendarDrop = { machineCalendarDrop: true; machineId: string; day: string };
export type OrderMachineProgress = { machine: string; key: string; plan: MachinePlan };

export function MachineProgressBars({ items, orderId }: { items: OrderMachineProgress[]; orderId?: string }) {
  const workflow = useWorkflowContext(), quick = useQuickProgress();
  return <div className="mt-1 flex flex-wrap items-center gap-1" data-machine-progress-list>
    {items.map((item) => {
      const appearance = machineStatus(machineHasProblem(item.plan) ? "problem" : item.plan.status);
      const progress = machineProgress(item.plan);
      return <MachineProgressDial key={item.key} milestoneTarget={orderId} milestoneKey={item.key} name={item.machine} busy={quick.busy} onCtrlClick={quick.allowed && orderId ? () => quick.cycle({ target: orderId, key: item.key, expected: { progress, status: item.plan.status || 'idle' } }) : undefined} progress={progress} status={item.plan.status} problem={machineHasProblem(item.plan)} color={item.plan.status === 'running' ? '#16a34a' : item.plan.status === 'paused' ? '#ca8a04' : '#6366f1'} details={item.plan.problem_desc || appearance.label} onOpen={workflow && orderId ? () => workflow.open(orderId) : undefined}/>;
    })}
  </div>;
}

export function MachineTaskContent({ task, day = toLocalDateStr(new Date()), today }: { task: MachineCalendarTask; day?: string; today?: string }) {
  const carryover = machineCarryoverInfo(task, day, today);
  return <>
    {carryover && <p data-machine-carryover title={`Ultima zi planificată: ${carryover.plannedEnd}`} className="mb-1 rounded border border-orange-300 bg-orange-100 px-1.5 py-1 text-[10px] font-bold text-orange-900">{carryover.finished ? "Terminat cu întârziere" : "Reportată automat"} · {carryover.days} {carryover.days === 1 ? "zi" : "zile"} întârziere</p>}
    <WorkflowJobHeading target={task.order.id} title={task.order.titlu} client={task.order.client} number={task.order.ibee_id || task.order.numar} standalone={!!task.order._standaloneTaskId}/>
    {task.plan.source_task && <div data-ui-type="calendarJobDetails" className="mt-1 whitespace-pre-wrap break-words text-[11px]"><b>{task.plan.source_task.title}</b>{task.plan.source_task.details && <p>{task.plan.source_task.details}</p>}</div>}
    {task.order._standaloneTaskId && <>
      {task.order.detalii && <p data-ui-type="calendarJobDetails" className="mt-1 text-[11px] whitespace-pre-wrap break-words">{task.order.detalii}</p>}
      {task.order.manual_path && <p data-ui-type="calendarJobDetails" className="mt-1 text-[10px] font-mono break-all select-text">Producție: {task.order.manual_path} <OpenExplorerButton value={task.order.manual_path} /></p>}
      {task.order.path_nas_print && <p data-ui-type="calendarJobDetails" className="mt-1 text-[10px] font-mono break-all select-text">Print: {task.order.path_nas_print} <OpenExplorerButton value={task.order.path_nas_print} /></p>}
    </>}
    <WorkflowInstructions target={task.order.id} operationKey={task.key} fallback={task.order._standaloneTaskId ? task.order.detalii || '' : task.plan.source_task?.details || ''} compact/>
    <WorkflowOverview target={task.order.id} fallback={<MachineProgressBars items={[{ machine: task.machine.nume, key: task.key, plan: task.plan }]} orderId={task.order.id}/>} />
    <DependencyBadge orderId={task.order.id} operationKey={task.key}/>
    {machineHasProblem(task.plan) && task.plan.problem_desc && <p className="mt-1 text-[10px] break-words">{task.plan.problem_desc}</p>}
  </>;
}

function MachineTaskCard({ task, surface, day, today, readOnly, busy, onEdit, onRemove, position, count, onReorder, onTaskContextMenu, onDetails, onEditOperation }: {
  onEditOperation?: Props['onEditOperation'];
  today: string;
  onDetails: (task: MachineCalendarTask) => void;
  onTaskContextMenu?: (task: MachineCalendarTask, x: number, y: number) => void;
  position: number; count: number; onReorder?: Props["onReorderTask"];
  task: MachineCalendarTask; surface: string; day: string; readOnly: boolean; busy: boolean; onEdit: (task: MachineCalendarTask) => void; onRemove: (task: MachineCalendarTask) => Promise<void>;
}) {
  const operationEditingEnabled=useAppFeature('calendarOperationEditing');
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `machine-task:${task.order.id}:${task.key}:${surface}:${day}`,
    data: { machineTask: task }, disabled: readOnly || busy,
  });
  return <div ref={setNodeRef} onContextMenu={onTaskContextMenu ? (event) => {
    event.preventDefault(); event.stopPropagation();
    onTaskContextMenu(task, event.clientX, event.clientY);
  } : undefined} style={{ opacity: isDragging ? 0.4 : 1, pointerEvents: isDragging ? "none" : undefined }} className={`relative rounded border p-2 shadow-sm ${machineStatus(machineHasProblem(task.plan) ? "problem" : task.plan.status).card}`}>
    {operationEditingEnabled && !readOnly && onEditOperation && <button type="button" aria-label="Editează starea lucrării" title="Progres, Gata / Redeschide, Problemă" disabled={busy} onPointerDown={event=>event.stopPropagation()} onMouseDown={event=>event.stopPropagation()} onContextMenu={event=>{event.preventDefault();event.stopPropagation();}} onClick={event=>{event.stopPropagation();onEditOperation(task,event.currentTarget);}} className="absolute right-1 top-1 z-10 rounded border border-indigo-200 bg-white/95 p-0.5 text-indigo-700 disabled:opacity-40"><SlidersHorizontal size={12}/></button>}
    <div {...attributes} {...listeners} className={readOnly ? "" : "cursor-grab touch-pan-y md:touch-none"}>
      <div className="mb-1 flex items-center gap-1 pr-6 text-[10px] font-bold text-indigo-700">Ordine #{position + 1}<CalendarProductionIndicator orderId={task.order.id}/>{machineProductionTarget(task.order,task.key)!==task.order.id&&<CalendarProductionIndicator orderId={machineProductionTarget(task.order,task.key)} scopeLabel="Task inițial"/>}</div>
      <MachineTaskContent task={task} day={day} today={today} />
    </div>
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px]">
      <button type="button" onClick={() => onDetails(task)} disabled={busy} className={`rounded border px-2 py-1 font-bold ${task.plan.operator_details ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "bg-white/80"}`}>Detalii</button>
      {!readOnly&&<DependencySettingsButton orderId={task.order.id} operationKey={task.key} disabled={busy}/>} 
      {!readOnly && onReorder && task.plan.status !== 'finished' && <span className="inline-flex gap-1">
        <button type="button" aria-label="Prioritate mai mare" title="Execută mai devreme" disabled={busy || position === 0} onClick={() => { void onReorder(task, day, -1); }} className="border bg-white p-2 sm:p-1 disabled:opacity-30"><ArrowUp size={13} /></button>
        <button type="button" aria-label="Prioritate mai mică" title="Execută mai târziu" disabled={busy || position === count - 1} onClick={() => { void onReorder(task, day, 1); }} className="border bg-white p-2 sm:p-1 disabled:opacity-30"><ArrowDown size={13} /></button>
      </span>}

      {!task.order._standaloneTaskId && <a href={`/comenzi/${task.order.id}`} className="underline">Deschide comanda</a>}
      {!readOnly && <button type="button" disabled={busy} onClick={() => onEdit(task)} className="underline disabled:opacity-40">{task.order._standaloneTaskId ? "Editează taskul" : "Perioadă"}</button>}
      {!readOnly && <button type="button" disabled={busy} aria-label={task.order._standaloneTaskId ? "Șterge taskul de pe departament" : "Scoate comanda de pe departament"}
        title={task.order._standaloneTaskId ? "Șterge taskul" : "Scoate de pe acest departament"}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); void onRemove(task); }}
        className="ml-auto shrink-0 rounded border border-red-200 bg-white/80 p-1.5 text-red-600 hover:bg-red-100 disabled:opacity-40"><Trash2 size={14} /></button>}
      {!readOnly && <CalendarWorkDragHandle attributes={attributes} listeners={listeners} setActivatorNodeRef={setActivatorNodeRef} disabled={busy} className="ml-auto" />}
    </div>
  </div>;
}

function MachineDay({ machine, orders, day, today, names, surface, visible = true, readOnly, busy, onEdit, onRemove, onReorder, onTaskContextMenu, onDetails, onEditOperation }: {
  onEditOperation?: Props['onEditOperation'];
  today: string;
  onDetails: (task: MachineCalendarTask) => void;
  onTaskContextMenu?: (task: MachineCalendarTask, x: number, y: number) => void;
  onReorder?: Props["onReorderTask"];
  machine: MachineTag; orders: MachineOrder[]; day: string; names: string[]; surface: string; visible?: boolean; readOnly: boolean; busy: boolean; onEdit: (task: MachineCalendarTask) => void; onRemove: (task: MachineCalendarTask) => Promise<void>;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `machine-day:${machine.id}:${day}:${surface}`,
    data: { machineCalendarDrop: true, machineId: machine.id, day } satisfies MachineCalendarDrop,
    disabled: readOnly || busy || !visible,
  });
  const [completedOpen, setCompletedOpen] = useState(false);
  const tasks = machineTasksForDay(orders, machine, day, names, today);
  const active = tasks.filter(task => task.plan.status !== 'finished'), completed = tasks.filter(task => task.plan.status === 'finished'), activeCount = active.length;
  const renderTask = (task: MachineCalendarTask, position: number) => <MachineTaskCard position={position} count={activeCount} onReorder={onReorder} onTaskContextMenu={onTaskContextMenu} onDetails={onDetails} onEditOperation={onEditOperation} key={`${task.order.id}:${task.key}`} task={task} day={day} today={today} surface={surface} readOnly={readOnly} busy={busy} onEdit={onEdit} onRemove={onRemove} />;
  return <div ref={setNodeRef} data-machine-day={day} className={`min-h-32 p-2 space-y-2 rounded-b border-2 ${isOver ? "border-indigo-500 bg-indigo-50" : "border-transparent bg-white"}`}>
    {surface === 'drawer' ? <>
      {active.map(renderTask)}
      {!!completed.length && <details data-machine-completed onToggle={event => setCompletedOpen(event.currentTarget.open)} className="rounded border border-blue-100 bg-blue-50/50">
        <summary className="cursor-pointer select-none px-2 py-1.5 text-xs font-semibold text-blue-800">Completate <span className="ml-1 rounded-full bg-blue-100 px-1.5 text-[10px]">{completed.length}</span></summary>
        {completedOpen && <div className="space-y-2 px-1.5 pb-1.5">{completed.map((task, index) => renderTask(task, activeCount + index))}</div>}
      </details>}
    </> : tasks.map(renderTask)}
    {!tasks.length && <p className="text-xs text-slate-400 py-5 text-center">{readOnly ? "Nicio comandă planificată" : "Trage o comandă aici"}</p>}
  </div>;
}

type Props = {
  onEditOperation?: (task: MachineCalendarTask, anchor: HTMLElement) => void;
  operationEditorOpen?: boolean;
  machines: MachineTag[]; orders: MachineOrder[]; selectedIds: string[]; onSelect: (ids: string[]) => void;
  readOnly: boolean; busy: boolean; error: string; onReload: () => void;
  onChangeDates: (orderId: string, key: string, start: string, end: string) => Promise<void>;
  onSaveTaskDetails?: (task: MachineCalendarTask, details: string, paths?: { serverPath: string; printServerPath: string }) => Promise<void>;
  onLinkStandalone?: (id: string, orderId: string, input: StandaloneTaskInput) => Promise<void>;
  onExportSchedule?: (machine: MachineTag, day: string, mode: MachinePdfMode) => Promise<void>;
  onSearchOrders: (query: string) => Promise<MachineOrder[]>;
  onSchedule: (orderId: string, machineId: string, day: string) => Promise<void>;
  onReorderTask?: (task: MachineCalendarTask, day: string, direction: -1 | 1) => Promise<void>;
  onOrderContextMenu?: (orderId: string, x: number, y: number, context?: { task: MachineCalendarTask; openDetails: () => void }) => void;
  orderContextMenuOpen?: boolean;
  pendingAlerts?: Record<string, number>;
  sendingAlertMachine?: string | null;
  onNotifyOperator?: (machine: MachineTag) => Promise<void>;
  onRemoveTask: (orderId: string, key: string) => Promise<void>;
  onSaveStandalone: (input: StandaloneTaskInput, id?: string) => Promise<void>;
  getServerRoot?: (purpose?: ServerFilePurpose) => Promise<string>;
  folderStorageKey?: string;
  browseRecentDays?: number;
};

function CalendarMachineBarContent({ machines, orders, selectedIds, onSelect, readOnly, busy, error, onReload, onChangeDates, onSaveTaskDetails, onLinkStandalone, onExportSchedule, onSearchOrders, onSchedule, onRemoveTask, onSaveStandalone, onReorderTask, onOrderContextMenu, orderContextMenuOpen = false, operationEditorOpen = false, onEditOperation, pendingAlerts = {}, sendingAlertMachine, onNotifyOperator, getServerRoot, folderStorageKey = "calendar-server-root", browseRecentDays = DEFAULT_PRINT_RECENT_DAYS }: Props) {
  const { compact, toggleCompact } = useMachineBarCompact(`calendar-machine-bar-density:${folderStorageKey}`);
  const productionDialogOpen = !!useCalendarProductionContext()?.activeOrderId;
  const materialDialogOpen = !!useMaterialAvailabilityContext()?.activeOrderId;
  const dependencyDialogOpen = !!useOperationDependenciesContext()?.activeOrderId;
  const visualWorkflowOpen = !!useWorkflowContext()?.activeTarget;
  const [expanded, setExpanded] = useState<string | null>(null);
  const hoverClose = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerPinned = useRef(false);
  const barDragging = useRef(false);
  const workDragging = useRef(false), hoverWithin = useRef(false), touchOpened = useRef(false);
  const { rowFor, setRow } = useMachineBarRows(`calendar-machine-bar-rows:${folderStorageKey}`, selectedIds, onSelect);
  useDndMonitor({
    onDragStart: (event) => { if (event.active.data.current?.machineBarId) { barDragging.current = true; setExpanded(null); } else { workDragging.current = true; keepDrawerOpen(); } },
    onDragOver: event => {
      if (barDragging.current || !workDragging.current) return;
      const id = event.over?.data.current?.machineBarId;
      if (id) { const anchor = document.querySelector<HTMLElement>(`[data-machine-chip="${CSS.escape(String(id))}"]`); if (anchor) showDrawer(String(id), anchor); }
    },
    onDragEnd: (event) => {
      barDragging.current = false;
      workDragging.current = false;
      const source = event.active.data.current?.machineBarId, target = event.over?.data.current?.machineBarId;
      if (source && target && !busy && rowFor(source) !== rowFor(target)) { try { setRow(source, rowFor(target)); } catch { setActionError('Rândul departamentului nu a putut fi memorat în browser.'); } }
    }, onDragCancel: () => { barDragging.current = false; workDragging.current = false; },
  });
  const [drawerPosition, setDrawerPosition] = useState({ top: 0, left: 12 });
  const { dates, setDates, ranges: drawerRanges, setRanges: setDrawerRanges } = useMachineDrawerLayout(`calendar-drawer-layout:${folderStorageKey}`);
  const keepDrawerOpen = () => { if (hoverClose.current) clearTimeout(hoverClose.current); };
  const closeDrawerLater = () => { keepDrawerOpen(); hoverWithin.current = false; if (!drawerPinned.current && !workDragging.current) hoverClose.current = setTimeout(() => { if (!drawerPinned.current && !workDragging.current && !hoverWithin.current) setExpanded(null); }, 300); };
  const showDrawer = (id: string, anchor: HTMLElement) => {
    if (barDragging.current) return;
    keepDrawerOpen();
    hoverWithin.current = true;
    if (expanded === id) return;
    const rect = anchor.getBoundingClientRect();
    setDrawerPosition({ top: rect.bottom, left: Math.max(12, Math.min(rect.left, window.innerWidth - 332)) });
    setExpanded(id);
  };
  useEffect(() => () => { if (hoverClose.current) clearTimeout(hoverClose.current); }, []);
  const [adding, setAdding] = useState<1 | 2 | null>(null);
  const [calendarId, setCalendarId] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [weekCount, setWeekCount] = useState(2);
  const [editing, setEditing] = useState<MachineCalendarTask | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editError, setEditError] = useState("");
  const [detailsTask, setDetailsTask] = useState<MachineCalendarTask | null>(null);
  const [taskDetails, setTaskDetails] = useState("");
  const [taskPaths, setTaskPaths] = useState({ serverPath: "", printServerPath: "" });
  const [detailsError, setDetailsError] = useState("");
  const [pdfRequest, setPdfRequest] = useState<{ machine: MachineTag; day: string; mode: MachinePdfMode } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const [planDay, setPlanDay] = useState(() => toLocalDateStr(new Date()));
  const [standaloneForm, setStandaloneForm] = useState<{ id?: string; input: StandaloneTaskInput } | null>(null);
  const [standaloneError, setStandaloneError] = useState("");
  const [linkMode, setLinkMode] = useState(false);
  const [linkOrder, setLinkOrder] = useState<MachineOrder | null>(null);
  const [actionError, setActionError] = useState("");
  const [taskContextMenu, setTaskContextMenu] = useState<{ task: MachineCalendarTask; x: number; y: number } | null>(null);
  useEffect(() => {
    drawerPinned.current = touchOpened.current || orderContextMenuOpen || !!taskContextMenu || operationEditorOpen || !!detailsTask || productionDialogOpen || materialDialogOpen || dependencyDialogOpen || visualWorkflowOpen;
    if (hoverClose.current) clearTimeout(hoverClose.current);
    if (drawerPinned.current || !expanded) return;
    const timer = setTimeout(() => {
      if (!drawerPinned.current && !workDragging.current && !hoverWithin.current) setExpanded(null);
    }, 250);
    return () => clearTimeout(timer);
  }, [orderContextMenuOpen, taskContextMenu, operationEditorOpen, detailsTask, expanded, productionDialogOpen, materialDialogOpen, dependencyDialogOpen, visualWorkflowOpen]);
  useEffect(() => {
    const outside = (event: PointerEvent) => { const element = event.target as Element; if (!workDragging.current && touchOpened.current && !element.closest('[data-machine-hover-drawer],[data-machine-chip],[data-mobile-tools],[role="dialog"]')) { touchOpened.current = false; drawerPinned.current = false; setExpanded(null); } };
    document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside);
  }, []);
  const [folderBrowserOpen, setFolderBrowserOpen] = useState(false);
  const [folderPurpose, setFolderPurpose] = useState<ServerFilePurpose>("production");
  const today = useCalendarToday();
  const names = machines.map((machine) => machine.nume);
  const selected = selectedIds.flatMap((id) => { const machine = machines.find((item) => item.id === id); return machine ? [machine] : []; });
  const calendarMachine = machines.find((machine) => machine.id === calendarId);
  const dayFor = (id: string) => dates[id] || today;
  const setDate = (id: string, day: string) => { if (day) setDates((current) => ({ ...current, [id]: day })); };
  const openDetails = (task: MachineCalendarTask, keepDrawer = false) => { if (!keepDrawer) setExpanded(null); setDetailsTask(task); setTaskDetails(task.plan.operator_details || ""); setTaskPaths({ serverPath: task.order.manual_path || "", printServerPath: task.order.path_nas_print || "" }); setFolderBrowserOpen(false); setDetailsError(""); };
  const openPdf = (machine: MachineTag, day: string, mode: MachinePdfMode = "day") => { setExpanded(null); setPdfError(""); setPdfRequest({ machine, day, mode }); };
  const openStandalone = (machine: MachineTag, day: string, task?: MachineCalendarTask) => {
    const range = task ? machineTaskDates(task) : { start: day, end: day };
    setExpanded(null); setStandaloneError("");
    setLinkMode(!!task?.order._linkTargetId); setLinkOrder(task?.order._linkTargetId ? { id: task.order._linkTargetId, titlu: "Legare de finalizat" } : null);
    setFolderBrowserOpen(false);
    setStandaloneForm({ id: task?.order._standaloneTaskId, input: {
      machineId: machine.id, title: task?.order.titlu || "", details: task?.order.detalii || "",
      serverPath: task?.order.manual_path || "", printServerPath: task?.order.path_nas_print || "", start: range.start, end: range.end,
    } });
  };
  const changeStandaloneField = (field: keyof StandaloneTaskInput, value: string) => {
    setStandaloneForm((current) => current ? { ...current, input: { ...current.input, [field]: value } } : null);
  };
  const editTask = (task: MachineCalendarTask) => {
    if (task.order._standaloneTaskId) { openStandalone(task.machine, dayFor(task.machine.id), task); return; }
    const range = machineTaskDates(task);
    setEditing(task); setEditStart(range.start); setEditEnd(range.end); setEditError("");
  };
  const openCalendar = (machine: MachineTag) => {
    setExpanded(null); setCalendarId(machine.id); setWeekStart(startOfWeekMonday(new Date(`${dayFor(machine.id)}T12:00:00`)));
    setPlanDay(dayFor(machine.id));
  };
  const removeMachineTask = async (task: MachineCalendarTask) => {
    if (readOnly || busy) return;
    const message = task.order._standaloneTaskId
      ? `Ștergi taskul „${task.order.titlu}” de pe ${task.machine.nume}?`
      : `Scoți comanda „${task.order.titlu}” de pe ${task.machine.nume}? Comanda rămâne în calendarul principal.`;
    if (!window.confirm(message)) return;
    setActionError("");
    try { await onRemoveTask(task.order.id, task.key); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Ștergerea din calendarul departamentului a eșuat."); }
  };

  const reorder = onReorderTask ? async (task: MachineCalendarTask, day: string, direction: -1 | 1) => {
    setActionError("");
    try { await onReorderTask(task, day, direction); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Reordonarea a eșuat."); }
  } : undefined;
  const openTaskContextMenu = onOrderContextMenu ? (task: MachineCalendarTask, x: number, y: number) => {
    keepDrawerOpen();
    drawerPinned.current = true;
    setTaskContextMenu(null);
    if (task.order._standaloneTaskId) {
      setTaskContextMenu({ task, x, y });
    } else {
      onOrderContextMenu(task.order.id, x, y, { task, openDetails: () => openDetails(task, true) });
    }
  } : undefined;
  return <section aria-label="Planificare departamente" className="min-w-0 w-full shrink-0">
    <div className="space-y-1 rounded border border-indigo-100 bg-indigo-50/60 px-1.5 py-1" data-machine-bar-density={compact ? 'compact' : 'standard'}>
      {([1, 2] as const).map(row => <div key={row} data-machine-bar-row={row} className="flex min-w-0 items-start gap-1.5">
      <div className={`${compact ? 'w-20' : 'w-28'} shrink-0 pt-1`}><MachineBarTitle key={`${folderStorageKey}:${row}`} storageKey={`calendar-machine-bar-title:${folderStorageKey}${row === 2 ? ':row2' : ''}`} defaultTitle={row === 1 ? 'Departamente' : 'Procese / Hală'}/></div>
      <div data-machine-bar-items className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-1">
      {selected.filter(machine => rowFor(machine.id) === row).map((machine) => <MachineBarChip compact={compact} key={machine.id} id={machine.id} name={machine.nume} disabled={busy} dropDay={readOnly ? undefined : dayFor(machine.id)} storageKey={`calendar-machine-chip-width:${folderStorageKey}:${machine.id}`} onResizeStart={() => { keepDrawerOpen(); setExpanded(null); }} onResizeError={() => setActionError('Lățimea departamentului nu a putut fi memorată în browser.')} onEnter={(anchor) => showDrawer(machine.id, anchor)} onLeave={closeDrawerLater}>
        <button type="button" title={readOnly ? machine.nume : `${machine.nume} · Lasă lucrarea aici pentru ${dayFor(machine.id)}`} onFocus={(event) => showDrawer(machine.id, event.currentTarget)} onClick={(event) => { if (matchMedia('(hover: none)').matches) { touchOpened.current = true; drawerPinned.current = true; } showDrawer(machine.id, event.currentTarget); }} onKeyDown={(event) => { if (event.key === "Escape") setExpanded(null); }} aria-expanded={expanded === machine.id} className={`inline-flex min-w-0 flex-1 items-center gap-1 rounded border bg-white ${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1.5 text-xs'} font-bold text-slate-800`}>
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: machine.culoare || "#6366f1" }} /><span data-ui-type="calendarMachine" className="truncate">{machine.nume}</span>
        </button>
        {onNotifyOperator && !readOnly && <button type="button" aria-label={`Anunță operatorii: ${machine.nume}`} disabled={busy || !!sendingAlertMachine}
          title={pendingAlerts[machine.id] ? `Așteaptă confirmarea: ${pendingAlerts[machine.id]} operator(i)` : "Anunță operatorii că ai modificat programul"}
          className={`shrink-0 rounded border ${compact ? 'p-1' : 'p-1.5'} ${pendingAlerts[machine.id] ? "border-red-300 bg-red-100 text-red-600" : "border-slate-200 bg-white text-slate-500 hover:text-indigo-700"}`}
          onClick={async (event) => { event.stopPropagation(); setActionError(""); try { await onNotifyOperator(machine); } catch (err) { setActionError(err instanceof Error ? err.message : "Alerta nu a putut fi trimisă."); } }}>
          <Bell size={compact ? 11 : 14} className={sendingAlertMachine === machine.id ? "animate-pulse" : ""} />
        </button>}
        {expanded === machine.id && !calendarId && <MachineHoverDrawer name={machine.nume} day={dayFor(machine.id)} top={drawerPosition.top} left={drawerPosition.left}
          before={drawerRanges[machine.id]?.before || 0} after={drawerRanges[machine.id]?.after || 0} busy={busy}
          onEnter={() => { hoverWithin.current = true; keepDrawerOpen(); }} onLeave={closeDrawerLater} onClose={() => { touchOpened.current = false; drawerPinned.current = false; hoverWithin.current = false; setExpanded(null); }} onDate={(day) => setDate(machine.id, day)}
          onExtend={(side) => setDrawerRanges((current) => ({ ...current, [machine.id]: { before: current[machine.id]?.before || 0, after: current[machine.id]?.after || 0, [side]: (current[machine.id]?.[side] || 0) + 1 } }))}
          onReset={() => {
            setDrawerRanges((current) => { const next = {...current}; delete next[machine.id]; return next; });
            setDates((current) => { const next = {...current}; delete next[machine.id]; return next; });
          }}
          onCalendar={() => openCalendar(machine)} onHide={() => { onSelect(selectedIds.filter((id) => id !== machine.id)); setExpanded(null); }}
          onStandalone={readOnly ? undefined : (day) => openStandalone(machine, day)}
          onExport={onExportSchedule ? (day) => openPdf(machine, day) : undefined}
          renderSearch={(day) => readOnly ? null : <MachineOrderSearch key={machine.id + day} day={day} busy={busy} onSearch={onSearchOrders} onSchedule={(orderId) => onSchedule(orderId, machine.id, day)} />}
          renderDay={(day) => <MachineDay machine={machine} orders={orders} names={names} day={day} today={today} surface="drawer" readOnly={readOnly} busy={busy} onEdit={editTask} onRemove={removeMachineTask} onReorder={reorder} onTaskContextMenu={openTaskContextMenu} onDetails={openDetails} onEditOperation={onEditOperation ? (task, anchor) => { keepDrawerOpen(); drawerPinned.current = true; onEditOperation(task, anchor); } : undefined} />} />}
      </MachineBarChip>)}
      </div>
      <button type="button" disabled={busy} aria-label={`Adaugă sau organizează departamente pe rândul ${row}`} title={`Alege departamentele de pe rândul ${row}`} onClick={() => { setExpanded(null); setAdding(row); }} className="shrink-0 rounded border border-indigo-200 bg-white p-1.5 text-indigo-700"><Plus size={16} /></button>
      {row === 1 && <button type="button" aria-label="Mod compact pentru bara departamentelor" aria-pressed={compact} title="Etichete mai mici, cu numele complet la hover; lățimile standard sunt păstrate separat" onClick={() => { try { toggleCompact(); setExpanded(null); } catch { setActionError('Preferinta nu a putut fi memorata.'); } }} className="shrink-0 rounded border border-indigo-100 px-1.5 py-0.5 text-[10px] text-slate-500">Compact {compact ? 'ON' : 'OFF'}</button>}
      <div className="w-6 shrink-0">{row === 1 ? <button type="button" disabled={busy} onClick={onReload} title="Reîncarcă departamentele" aria-label="Reîncarcă departamentele" className="p-1 text-slate-500"><RefreshCw size={14} /></button> : <button type="button" disabled={busy} onClick={() => { setExpanded(null); setAdding(2); }} title="Configurează rândurile" aria-label="Configurează rândurile de departamente" className="p-1 text-slate-500"><SlidersHorizontal size={14}/></button>}</div>
      </div>)}
    </div>

    {adding && <MachineBarSettings machines={machines} selectedIds={selectedIds} rowFor={rowFor} onChange={setRow} busy={busy} initialRow={adding} onClose={() => setAdding(null)}/>}
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    {actionError && !calendarId && <p role="alert" className="mt-1 text-xs text-red-700">{actionError}</p>}

    {calendarMachine && createPortal(<div className="fixed inset-0 z-[80] bg-black/40 p-3 sm:p-6" onClick={() => { if (!busy) setCalendarId(null); }}>
      <div role="dialog" aria-modal="true" aria-label={`Calendar ${calendarMachine.nume}`} className="mx-auto flex h-full max-w-[1600px] flex-col rounded-xl bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex flex-wrap items-center gap-3 border-b bg-slate-50 p-3 rounded-t-xl">
          <h2 className="font-bold">Calendar · {calendarMachine.nume}</h2>
          {onExportSchedule && <button type="button" onClick={() => openPdf(calendarMachine, toLocalDateStr(weekStart), "week")} className="rounded border bg-white px-2 py-1 text-xs font-bold text-indigo-700">PDF zi / săptămână</button>}
          <button type="button" aria-label="Săptămâna anterioară" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft size={20} /></button>
          <input type="date" aria-label="Săptămâna afișată" value={toLocalDateStr(weekStart)} onChange={(event) => { if (event.target.value) setWeekStart(startOfWeekMonday(new Date(`${event.target.value}T12:00:00`))); }} className="rounded border p-1 text-sm" />
          <button type="button" aria-label="Săptămâna următoare" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight size={20} /></button>
          <button type="button" onClick={() => setWeekStart(startOfWeekMonday(new Date()))} className="text-sm underline">Azi</button>
          <select aria-label="Număr de săptămâni" value={weekCount} onChange={(event) => setWeekCount(Number(event.target.value))} className="rounded border p-1 text-sm"><option value={1}>1 săptămână</option><option value={2}>2 săptămâni</option><option value={4}>4 săptămâni</option></select>
          {!readOnly && <button type="button" disabled={busy} onClick={() => openStandalone(calendarMachine, planDay || dayFor(calendarMachine.id))} className="flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-1 text-xs font-bold text-indigo-700"><Plus size={14} /> Task fără comandă</button>}
          <button type="button" disabled={busy} aria-label="Închide calendarul departamentului" onClick={() => setCalendarId(null)} className="ml-auto"><X size={22} /></button>
        </div>
        <p className="px-3 pt-2 text-xs text-slate-500">Trage cartonașele pe altă zi pentru replanificare. Shift + drag pe alt departament: clonă cu editare înainte de salvare. „Perioadă” stabilește începutul și sfârșitul operației. Progresul și culoarea se actualizează din modul operator.</p>
        {actionError && <p role="alert" className="px-3 pt-1 text-xs text-red-700">{actionError}</p>}
        {!readOnly && <div className="mx-3 mt-2 rounded border bg-slate-50 p-2">
          <label className="mb-2 flex items-center gap-2 text-xs">Planifică pe<input required type="date" value={planDay} onChange={(event) => setPlanDay(event.target.value)} className="rounded border p-1.5" /></label>
          <MachineOrderSearch key={calendarMachine.id} day={planDay} busy={busy} onSearch={onSearchOrders} onSchedule={async (orderId) => {
            await onSchedule(orderId, calendarMachine.id, planDay);
            setWeekStart(startOfWeekMonday(new Date(`${planDay}T12:00:00`)));
          }} />
        </div>}
        <div className="flex-1 overflow-auto p-3 space-y-4">
          {Array.from({ length: weekCount }, (_, index) => <div key={index} className="grid grid-cols-7 gap-2 min-w-[1960px] md:min-w-[980px]">
            {getWeekDays(addDays(weekStart, index * 7)).map((day) => <div key={day.key} className={`rounded border ${day.key === today ? "border-indigo-500" : "border-slate-200"}`}>
              <div className="border-b bg-slate-50 px-2 py-2 text-center text-xs font-bold">{day.label} {day.short}</div>
              <MachineDay machine={calendarMachine} orders={orders} names={names} day={day.key} today={today} surface="calendar" readOnly={readOnly} busy={busy} onEdit={editTask} onRemove={removeMachineTask} onReorder={reorder} onTaskContextMenu={openTaskContextMenu} onDetails={openDetails} onEditOperation={onEditOperation ? (task, anchor) => { keepDrawerOpen(); drawerPinned.current = true; onEditOperation(task, anchor); } : undefined} />
            </div>)}
          </div>)}
        </div>
      </div>
    </div>, document.body)}

    {taskContextMenu && createPortal(<div role="dialog" aria-modal="true" aria-label="Meniu task fără comandă" className="fixed inset-0 bg-black/20 backdrop-blur-[1px]" style={{ zIndex: 99999 }}
      onClick={(event) => { event.stopPropagation(); setTaskContextMenu(null); }} onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); setTaskContextMenu(null); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setTaskContextMenu(null); } }}>
      <div role="menu" aria-label="Acțiuni task" className="fixed w-60 max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto rounded border bg-white p-2 shadow-xl" style={{ left: Math.max(8, Math.min(taskContextMenu.x, window.innerWidth - 248)), top: Math.max(8, Math.min(taskContextMenu.y, window.innerHeight - 240)) }} onClick={(event) => event.stopPropagation()}>
        <p className="truncate border-b px-2 py-2 text-xs font-bold" title={taskContextMenu.task.order.titlu}>{taskContextMenu.task.order.titlu}</p>
        {!readOnly && onEditOperation && <button type="button" role="menuitem" disabled={busy} className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm text-indigo-700 hover:bg-indigo-50 disabled:opacity-40" onClick={event => { onEditOperation(taskContextMenu.task, event.currentTarget); setTaskContextMenu(null); }}><SlidersHorizontal size={14}/> Progres · Gata · Problemă</button>}
        {!readOnly && <WorkflowIssueResolveButton taskId={taskContextMenu.task.order._standaloneTaskId} />}
        <button type="button" role="menuitem" autoFocus disabled={busy} className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-slate-100 disabled:opacity-40" onClick={() => { editTask(taskContextMenu.task); setTaskContextMenu(null); }}>{readOnly ? "Vezi detaliile taskului" : "Editează taskul și fișierele"}</button>
        {!readOnly && <button type="button" role="menuitem" disabled={busy} className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm text-red-700 hover:bg-red-50 disabled:opacity-40" onClick={() => { void removeMachineTask(taskContextMenu.task); setTaskContextMenu(null); }}><Trash2 size={14} /> Șterge taskul de pe departament</button>}
      </div>
    </div>, document.body)}

    {detailsTask && createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-modal="true" aria-label="Detalii lucrare pe departament" className="calendar-task-form max-h-[90vh] overflow-y-auto w-full max-w-lg space-y-3 rounded-xl bg-white p-5 shadow-xl" onSubmit={async (event) => {
        event.preventDefault(); if (readOnly || busy || !onSaveTaskDetails) return;
        setDetailsError("");
        try { await onSaveTaskDetails(detailsTask, taskDetails, detailsTask.order._standaloneTaskId ? undefined : taskPaths); setDetailsTask(null); }
        catch (err) { setDetailsError(err instanceof Error ? err.message : "Detaliile nu au putut fi salvate."); }
      }}>
        <h3 className="font-bold">Detalii · {detailsTask.machine.nume}</h3>
        <p className="text-sm text-slate-600">{detailsTask.order.client} · {detailsTask.order.titlu}</p>
        <textarea aria-label="Detalii pentru operator" autoFocus rows={7} maxLength={10000} readOnly={readOnly} disabled={busy} value={taskDetails} onChange={(event) => setTaskDetails(event.target.value)}
          onKeyDown={(event) => {
            const newline = event.key === "Shift" && event.ctrlKey || event.key === "Control" && event.shiftKey || event.key === "Enter" && event.ctrlKey && event.shiftKey;
            if (!newline || event.repeat || readOnly) return;
            event.preventDefault();
            const input = event.currentTarget, start = input.selectionStart, end = input.selectionEnd;
            if (input.value.length - (end - start) >= 10000) return;
            setTaskDetails(input.value.slice(0, start) + "\n" + input.value.slice(end));
            requestAnimationFrame(() => input.setSelectionRange(start + 1, start + 1));
          }} className="w-full rounded border p-3 text-sm" />
        <p className="text-xs text-slate-500">Ctrl + Shift sau Enter: rând nou. Detaliile apar direct deasupra progresului în modul operator, doar pentru această operație.</p>
        {!detailsTask.order._standaloneTaskId && <>
          {([['production', 'serverPath', 'Adresă fișiere de tăiere și prelucrare'], ['print', 'printServerPath', 'Adresă fișiere de print']] as const).map(([purpose, field, label]) => <div key={purpose}>
            <label htmlFor={`machine-order-${purpose}`} className="block text-sm">{label}</label>
            <div className="mt-1 flex gap-2">
              <input id={`machine-order-${purpose}`} value={taskPaths[field]} readOnly={readOnly} disabled={busy} onChange={(event) => setTaskPaths((current) => ({ ...current, [field]: event.target.value }))} className="min-w-0 flex-1 rounded border p-2 font-mono text-xs" placeholder="Lipește calea din Explorer" />
              <OpenExplorerButton value={taskPaths[field]} />
              {!readOnly && <button type="button" disabled={busy} aria-label={`Browse ${purpose} pentru comandă`} onClick={() => { setFolderPurpose(purpose); setFolderBrowserOpen(true); }} className="flex items-center gap-1 border px-2 text-xs text-indigo-700"><FolderOpen size={15} /> Browse</button>}
            </div>
          </div>)}
          <p className="text-xs text-slate-500">Căile se salvează pe comandă și se folosesc pe toate departamentele acesteia.</p>
        </>}
        {detailsError && <p role="alert" className="text-sm text-red-700">{detailsError}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setDetailsTask(null)}>Închide</button>{!readOnly && onSaveTaskDetails && <button type="submit" disabled={busy} className="rounded bg-indigo-600 px-3 py-2 text-white disabled:opacity-40">{busy ? "Se salvează…" : "Salvează detaliile"}</button>}</div>
      </form>
    </div>, document.body)}

    {pdfRequest && createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-modal="true" aria-label="Export PDF departament" className="calendar-task-form w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl" onSubmit={async (event) => {
        event.preventDefault(); if (pdfBusy || busy || !onExportSchedule) return;
        setPdfBusy(true); setPdfError("");
        try { await onExportSchedule(pdfRequest.machine, pdfRequest.day, pdfRequest.mode); setPdfRequest(null); }
        catch (err) { setPdfError(err instanceof Error ? err.message : "Exportul PDF a eșuat."); }
        finally { setPdfBusy(false); }
      }}>
        <h3 className="font-bold">Export PDF · {pdfRequest.machine.nume}</h3>
        <label className="block text-sm">Data<input type="date" required value={pdfRequest.day} disabled={pdfBusy} onChange={(event) => setPdfRequest({ ...pdfRequest, day: event.target.value })} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Perioada<select value={pdfRequest.mode} disabled={pdfBusy} onChange={(event) => setPdfRequest({ ...pdfRequest, mode: event.target.value as MachinePdfMode })} className="mt-1 w-full rounded border p-2"><option value="day">Ziua aleasă</option><option value="week">Săptămâna datei alese — luni până duminică</option></select></label>
        <p className="text-xs text-slate-500">PDF A4, câte o zi pe pagină, cu pagini suplimentare dacă este nevoie. Include ordinea lucrărilor, detaliile și progresul.</p>
        {pdfError && <p role="alert" className="text-sm text-red-700">{pdfError}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={pdfBusy} onClick={() => setPdfRequest(null)}>Anulează</button><button type="submit" disabled={pdfBusy || busy} className="rounded bg-indigo-600 px-3 py-2 text-white disabled:opacity-40">{pdfBusy ? "Se generează…" : "Descarcă PDF"}</button></div>
      </form>
    </div>, document.body)}

    {standaloneForm && createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-modal="true" aria-label="Task fără comandă" className="calendar-task-form max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onSubmit={async (event) => {
        event.preventDefault(); if (readOnly || busy) return;
        try {
          if (linkMode) {
            if (!standaloneForm.id || !linkOrder || !onLinkStandalone) throw new Error("Selectează comanda de care vrei să legi taskul.");
            await onLinkStandalone(standaloneForm.id, linkOrder.id, standaloneForm.input);
          } else await onSaveStandalone(standaloneForm.input, standaloneForm.id);
          setStandaloneForm(null);
        }
        catch (err) { setStandaloneError(err instanceof Error ? err.message : "Salvarea taskului a eșuat."); }
      }}>
        <h3 className="font-bold">Task fără comandă · {machines.find((machine) => machine.id === standaloneForm.input.machineId)?.nume}</h3>
        <label className="block text-sm">Titlu<input required autoFocus value={standaloneForm.input.title} onChange={(event) => changeStandaloneField("title", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Detalii<textarea rows={4} value={standaloneForm.input.details} onChange={(event) => changeStandaloneField("details", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <div>
          <label htmlFor="standalone-server-path" className="block text-sm">Adresă fișiere de tăiere și prelucrare</label>
          <div className="mt-1 flex gap-2">
            <input id="standalone-server-path" type="text" value={standaloneForm.input.serverPath} onChange={(event) => changeStandaloneField("serverPath", event.target.value)} placeholder="Calea către folderul sau fișierul taskului" className="min-w-0 flex-1 rounded border p-2 font-mono text-xs" />
            <OpenExplorerButton value={standaloneForm.input.serverPath} />
            <button type="button" aria-label="Browse producție pentru task" disabled={busy} onClick={() => { setFolderPurpose("production"); setFolderBrowserOpen(true); }} className="inline-flex shrink-0 items-center gap-1 border px-2 py-2 text-xs text-indigo-700"><FolderOpen size={15} /> Browse</button>
          </div>
        </div>
        <div>
          <label htmlFor="standalone-print-path" className="block text-sm">Adresă fișiere de print</label>
          <div className="mt-1 flex gap-2">
            <input id="standalone-print-path" type="text" value={standaloneForm.input.printServerPath || ""} onChange={(event) => changeStandaloneField("printServerPath", event.target.value)} placeholder="Calea către folderul sau fișierul de print" className="min-w-0 flex-1 rounded border p-2 font-mono text-xs" />
            <OpenExplorerButton value={standaloneForm.input.printServerPath || ''} />
            <button type="button" aria-label="Browse print pentru task" disabled={busy} onClick={() => { setFolderPurpose("print"); setFolderBrowserOpen(true); }} className="inline-flex shrink-0 items-center gap-1 border px-2 py-2 text-xs text-indigo-700"><FolderOpen size={15} /> Browse</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">De la<input required type="date" value={standaloneForm.input.start} onChange={(event) => changeStandaloneField("start", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          <label className="block text-sm">Până la<input required type="date" min={standaloneForm.input.start} value={standaloneForm.input.end} onChange={(event) => changeStandaloneField("end", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        </div>
        {standaloneError && <p role="alert" className="text-sm text-red-700">{standaloneError}</p>}
        {standaloneForm.id && onLinkStandalone && !readOnly && <div className="space-y-2 rounded border border-indigo-200 bg-indigo-50 p-3">
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={linkMode} disabled={busy} onChange={(event) => { setLinkMode(event.target.checked); setStandaloneError(""); }} /> Leagă de o comandă existentă</label>
          {linkMode && <>
            <p className="text-xs">Se păstrează titlul și detaliile inițiale, progresul, starea, perioada și ordinea. Căile completate mai sus înlocuiesc căile comenzii; câmpurile goale păstrează căile existente.</p>
            {linkOrder && <p className="text-sm font-bold">Comandă selectată: #{linkOrder.ibee_id || linkOrder.id} · {linkOrder.client} · {linkOrder.titlu}</p>}
            <MachineOrderSearch day={standaloneForm.input.start} busy={busy} onSearch={onSearchOrders} onSchedule={async () => {}} onChoose={setLinkOrder} />
          </>}
        </div>}
        {standaloneForm.id && !readOnly && <button type="button" disabled={busy} className="text-xs text-red-700 underline" onClick={async () => {
          if (!window.confirm("Ștergi acest task fără comandă?")) return;
          try { await onRemoveTask(`${MACHINE_TASK_PREFIX}${standaloneForm.id}`, ""); setStandaloneForm(null); }
          catch (err) { setStandaloneError(err instanceof Error ? err.message : "Ștergerea taskului a eșuat."); }
        }}>Șterge taskul</button>}
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setStandaloneForm(null)}>Anulează</button><button disabled={busy || readOnly || (linkMode && !linkOrder)} className="rounded bg-indigo-600 px-3 py-2 text-white disabled:opacity-40">{busy ? "Se salvează…" : linkMode ? "Leagă de comandă" : "Salvează taskul"}</button></div>
      </form>
    </div>, document.body)}

    {folderBrowserOpen && (standaloneForm || detailsTask) && <ServerFolderBrowser deferIndexing={folderPurpose === "print"} recentDays={folderPurpose === "print" ? browseRecentDays : 0} storageKey={serverRootStorageKey(folderStorageKey, folderPurpose)} currentPath={(standaloneForm?.input || taskPaths)[folderPurpose === "print" ? "printServerPath" : "serverPath"] || ""} getServerRoot={getServerRoot ? () => getServerRoot(folderPurpose) : undefined}
      onSelect={(path) => { const field = folderPurpose === "print" ? "printServerPath" : "serverPath"; if (standaloneForm) changeStandaloneField(field, path); else setTaskPaths((current) => ({ ...current, [field]: path })); }} onClose={() => setFolderBrowserOpen(false)} />}

    {editing && createPortal(<div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-modal="true" aria-label="Perioadă operație" className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 shadow-xl" onSubmit={async (event) => {
        event.preventDefault();
        if (readOnly || busy) return;
        try { await onChangeDates(editing.order.id, editing.key, editStart, editEnd); setEditing(null); } catch (err) { setEditError(err instanceof Error ? err.message : "Salvarea a eșuat."); }
      }}>
        <h3 className="font-bold">Perioadă · {editing.machine.nume}</h3><p className="text-sm">{editing.order.client} · {editing.order.titlu}</p>
        <label className="block text-sm">De la<input required type="date" value={editStart} onChange={(event) => setEditStart(event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Până la<input required type="date" min={editStart} value={editEnd} onChange={(event) => setEditEnd(event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        {editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}
        {!readOnly && <button type="button" disabled={busy} className="text-xs text-red-700 underline" onClick={async () => {
          if (!window.confirm("Scoți operația de pe departament? Comanda rămâne în calendarul principal.")) return;
          try { await onRemoveTask(editing.order.id, editing.key); setEditing(null); } catch (err) { setEditError(err instanceof Error ? err.message : "Eliminarea a eșuat."); }
        }}>Scoate de pe departament</button>}
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setEditing(null)}>Anulează</button><button disabled={busy || readOnly} className="rounded bg-indigo-600 px-3 py-2 text-white disabled:opacity-40">{busy ? "Se salvează…" : "Salvează"}</button></div>
      </form>
    </div>, document.body)}
  </section>;
}

export default function CalendarMachineBar(props: ComponentProps<typeof CalendarMachineBarContent>) {
  return <FeatureGate id="calendarMachineBar"><CalendarMachineBarContent {...props} /></FeatureGate>;
}
