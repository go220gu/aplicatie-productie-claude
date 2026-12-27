"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";
import { Gantt, Task, ViewMode } from 'gantt-task-react'; 
import "gantt-task-react/dist/index.css";
import { sendFromRule } from "@/lib/notifications";
import { activateMachineOnOrder } from '@/lib/ganttOrderActions'; 
import OrderContextMenu, { MenuSource } from "@/components/OrderContextMenu";
import { usePermissions } from '@/hooks/usePermissions';
import PageSkeleton from "@/components/ui/PageSkeleton"; 
import { GripVertical, ChevronLeft, ChevronRight, ArrowDown, ArrowUp, Eye, Package, Trash2, TriangleAlert } from 'lucide-react';

// --- DND KIT ---
import type { MachineOrder, MachinePlan } from "@/lib/machineCalendar";
import { type DragEndEvent, DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const BASE_URL_COMANDA = '/comenzi/'; 
const DEFAULT_COLOR = '#94a3b8'; 
const ANTHRACITE_COLOR = '#334155'; 
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ROW_HEIGHT = 50; // Marit pentru 2 randuri text
const HEADER_HEIGHT = 40; 
const BOTTOM_BAR_HEIGHT = 40;

// --- COMPONENTE DND ---
const SortableGanttRow = ({ id, children, className, style, onClick, onContextMenu, onMouseEnter, onMouseLeave, onMouseMove }: React.HTMLAttributes<HTMLDivElement> & { id: string }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const dndStyle = { 
        transform: CSS.Transform.toString(transform), 
        transition, 
        zIndex: isDragging ? 999 : 'auto', 
        position: 'relative' as const,
        opacity: isDragging ? 0.6 : 1,
    };
    return (
        <div 
            ref={setNodeRef} 
            style={{ ...style, ...dndStyle }} 
            className={className} 
            onClick={onClick}
            onContextMenu={onContextMenu}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            onMouseMove={onMouseMove}
            {...attributes}
        >
             <div className="absolute left-0 top-0 bottom-0 w-4 flex items-center justify-center cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 z-20 touch-none" {...listeners}><GripVertical size={10} /></div>
            {children}
        </div>
    );
};

const TagCarousel = ({ tags, machineColors, onActivate, t }: { tags: string[], machineColors: Record<string, string>, onActivate: (t: string) => void, t?: (k: string) => string }) => {
    const [page, setPage] = useState(0);
    const ITEMS_PER_PAGE = 3; 
    const totalPages = Math.ceil(tags.length / ITEMS_PER_PAGE);
    if (tags.length === 0) return null;
    const visibleTags = tags.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
    const hasNext = page < totalPages - 1;
    const hasPrev = page > 0;
    const remaining = tags.length - ((page + 1) * ITEMS_PER_PAGE);
    const activateLabel = t ? t('activate_tag') + ' ' : 'Activate ';
    return (
        <div className="flex items-center gap-1 w-full h-full select-none" onClick={(e) => e.stopPropagation()}>
            {hasPrev && <button onClick={(e) => { e.stopPropagation(); setPage(p => p - 1); }} className="text-[8px] bg-slate-100 hover:bg-slate-200 px-1 rounded h-4 flex items-center justify-center text-slate-600">◀</button>}
            <div className="flex gap-1 flex-1 overflow-hidden items-center h-full">
                {visibleTags.map(tag => ( <button key={tag} onClick={(e) => { e.stopPropagation(); onActivate(tag); }} className="px-1.5 h-5 flex items-center justify-center rounded text-white text-[9px] font-bold hover:opacity-80 shadow-sm whitespace-nowrap active:scale-95" style={{ backgroundColor: machineColors[tag] || '#94a3b8' }} title={activateLabel + tag}>{tag}</button> ))}
            </div>
            {hasNext && <button onClick={(e) => { e.stopPropagation(); setPage(p => p + 1); }} className="text-[8px] bg-slate-100 hover:bg-slate-200 px-1 rounded h-4 flex items-center justify-center text-slate-600 gap-0.5">{remaining > 0 && <span className="text-[6px] text-slate-400">+{remaining}</span>}▶</button>}
        </div>
    );
};

const hexToRgba = (hex: string, alpha: number) => {
    const cleanHex = hex.replace('#', '');
    if (cleanHex.length !== 6) return `rgba(148, 163, 184, ${alpha})`; 
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

type ProductionOrder = MachineOrder & {
    created: string; titlu: string; agent_vanzari_ref?: string; tip_deadline?: string;
    progres_manual?: number; descriere?: string;
    elemente_oferta?: { denumire: string; cantitate: number; um?: string }[];
};
type OverloadStat = { name: string; color: string; days: ReturnType<typeof calculateOverload> };

interface CustomTask extends Task {
    parentId?: string; isCustomParent?: boolean; isCustomChild?: boolean; isClone?: boolean; utilajKey?: string; originalId?: string; displayColor?: string; statusOperator?: string; agentId?: string; isBottleneck?: boolean; isGhost?: boolean; inactiveMachines?: string[]; activeChildrenCount?: number; displayName?: string; ibeeCode?: string; allMachines?: string[];
    fullDetails?: string; fullArticles?: ProductionOrder['elemente_oferta']; clientName?: string; status?: string; realDeadline?: Date;
}

const getVisualStartOfDay = (dateSource: string | Date | undefined): Date => { 
    if (!dateSource) return new Date(new Date().setHours(0,0,0,0)); 
    
    // Pentru deadline-uri din DB (ISO string cu timezone), extragem doar data (YYYY-MM-DD)
    if (typeof dateSource === 'string' && dateSource.includes('T')) {
        const dateOnly = dateSource.split('T')[0]; // "2026-02-25"
        const [year, month, day] = dateOnly.split('-').map(Number);
        return new Date(year, month - 1, day, 0, 0, 0, 0); // Local midnight
    }
    
    let d = new Date(dateSource); 
    if (isNaN(d.getTime())) d = new Date(); 
    d.setHours(0, 0, 0, 0); 
    return d; 
};
const formatForDb = (date: Date): string => { const d = new Date(date); d.setHours(12, 0, 0, 0); return d.toISOString(); };
const snapToFullDay = (date: Date): Date => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; };

const buildConfirmMessage = (deltaStartDays: number, deltaDeadlineDays: number): string | null => {
  const parts: string[] = [];
  if (deltaStartDays !== 0) {
    if (deltaStartDays > 0) parts.push(`data de start se mută cu ${deltaStartDays} zile mai târziu`);
    else parts.push(`data de start se mută cu ${Math.abs(deltaStartDays)} zile mai devreme`);
  }
  if (deltaDeadlineDays !== 0) {
    if (deltaDeadlineDays > 0) parts.push(`prelungirea deadline-ului cu ${deltaDeadlineDays} zile`);
    else parts.push(`scurtarea deadline-ului cu ${Math.abs(deltaDeadlineDays)} zile`);
  }
  if (parts.length === 0) return null;
  return `Această modificare va duce la ${parts.join(' și la ')}. Continuați?`;
};

const getShortDayName = (date: Date): string => { const days = ['D', 'L', 'M', 'M', 'J', 'V', 'S']; return `${days[date.getDay()]} ${date.getDate()}`; };
const DayHeader = ({ date, isMobile }: { date: Date, isMobile: boolean }) => { const days = ['D', 'L', 'M', 'M', 'J', 'V', 'S']; const dName = days[date.getDay()]; const dNum = date.getDate(); if (isMobile) { return ( <div className="flex flex-col items-center justify-center leading-none"> <span className="text-[8px] opacity-70">{dName}</span> <span className="text-[10px]">{dNum}</span> </div> ); } return <span>{dName} {dNum}</span>; };

const calculateOverload = (allTasks: CustomTask[], machineName: string, tolerance: number) => {
    const machineTasks = allTasks.filter(t => t.isCustomChild && !t.isGhost && (t.utilajKey?.startsWith(machineName) || t.displayName === machineName));
    const loadMap: Record<string, Set<string>> = {};
    machineTasks.forEach(t => { const curr = new Date(t.start); curr.setHours(0,0,0,0); const end = new Date(t.end); end.setHours(0,0,0,0); while(curr < end) { const key = curr.toDateString(); if(!loadMap[key]) loadMap[key] = new Set(); if(t.parentId) loadMap[key].add(t.parentId); curr.setDate(curr.getDate() + 1); } });
    const badDays: string[] = []; Object.entries(loadMap).forEach(([day, setIds]) => { if (setIds.size >= tolerance) badDays.push(day); }); return badDays;
};

export default function PlanificareGantt() {
  const router = useRouter(); const { t } = useLanguage(); const { can, loading: permLoading, homePage } = usePermissions(); const ganttPerm = can('gantt'); const isReadOnly = ganttPerm === 'view';
  const [allTasks, setAllTasks] = useState<CustomTask[]>([]); const [loading, setLoading] = useState(true); const [zoomLevel, setZoomLevel] = useState(0); const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.Day);
  const [isMobile, setIsMobile] = useState(false); const [columnWidth, setColumnWidth] = useState(30); const [isCtrlPressed, setIsCtrlPressed] = useState(false); const [isAltPressed, setIsAltPressed] = useState(false);
  const [mobileToast, setMobileToast] = useState<string | null>(null);
  const [manualTooltip, setManualTooltip] = useState<{ visible: boolean, x: number, y: number, task: CustomTask | null }>({ visible: false, x: 0, y: 0, task: null });
  const [sortBy, setSortBy] = useState<string>("custom"); const [customOrder, setCustomOrder] = useState<string[]>([]); const [simpleMachineFilter, setSimpleMachineFilter] = useState<string>(""); const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>(""); const [agentiList, setAgentiList] = useState<{ id: string; nume: string }[]>([]); const [machineColors, setMachineColors] = useState<Record<string, string>>({});
  const [overloadEnabled, setOverloadEnabled] = useState(false); const [overloadTolerance, setOverloadTolerance] = useState(3); const [selectedOverloadMachines, setSelectedOverloadMachines] = useState<Set<string>>(new Set()); const [showMachineSelector, setShowMachineSelector] = useState(false); const [overloadedStats, setOverloadedStats] = useState<OverloadStat[]>([]); const [activeOverloadIndex, setActiveOverloadIndex] = useState(0);
  
  // --- PERSISTENTA ---
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    const saved = localStorage.getItem('gantt_expanded_ids');
    if (saved) { try { setExpandedIds(new Set(JSON.parse(saved))); } catch {} }
  }, []);

  const updateExpanded = (newSet: Set<string>) => {
      setExpandedIds(newSet);
      if(typeof window !== 'undefined') localStorage.setItem('gantt_expanded_ids', JSON.stringify(Array.from(newSet)));
  };

  const [hiddenTaskIds, setHiddenTaskIds] = useState<Set<string>>(new Set()); const [contextMenu, setContextMenu] = useState<{ id: string, x: number, y: number, machineKey?: string, source: MenuSource, inactiveMachines?: string[] } | null>(null); const [isSidebarOpen, setIsSidebarOpen] = useState(true); const [pinnedOrderIds, setPinnedOrderIds] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null); const chartRef = useRef<HTMLDivElement>(null); const topBarRef = useRef<HTMLDivElement>(null); const bottomBarRef = useRef<HTMLDivElement>(null); const isSyncingList = useRef(false); const isSyncingChart = useRef(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const [ganttMinDate] = useState<Date>(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 7); return d; });
  const uniqueMachines = useMemo(() => { const machines = new Set<string>(); allTasks.forEach((t: CustomTask) => { if (t.allMachines) t.allMachines.forEach(m => machines.add(m)); }); return Array.from(machines).sort(); }, [allTasks]);

  useEffect(() => { const checkMobile = () => { const mobile = window.innerWidth < 768; setIsMobile(mobile); setColumnWidth(mobile ? 35 : (zoomLevel === 0 ? 30 : (zoomLevel === 1 ? 45 : 60))); }; checkMobile(); window.addEventListener('resize', checkMobile); return () => window.removeEventListener('resize', checkMobile); }, [zoomLevel]);
  useEffect(() => { try { const user = pb.authStore.model; if(user && user.table_config) { const conf = typeof user.table_config === 'string' ? JSON.parse(user.table_config) : user.table_config; if(conf.ganttCustomOrder) setCustomOrder(conf.ganttCustomOrder); if(conf.overloadSettings) { setOverloadEnabled(conf.overloadSettings.enabled); setOverloadTolerance(conf.overloadSettings.tolerance); setSelectedOverloadMachines(new Set(conf.overloadSettings.machines || [])); } if(conf.pinned_order_ids && Array.isArray(conf.pinned_order_ids)) setPinnedOrderIds(new Set(conf.pinned_order_ids)); } } catch {} }, []);
  const saveGanttPrefs = async (newPrefs: { pinned_order_ids?: string[]; ganttCustomOrder?: string[]; overloadSettings?: { machines?: string[]; enabled?: boolean } }) => { const user = pb.authStore.model; if(!user) return; const current = user.table_config && typeof user.table_config === 'object' ? user.table_config : {}; const updated = { ...current, ...newPrefs }; try { await pb.collection('users').update(user.id, { table_config: updated }); } catch {} };
  const togglePinnedOrder = (orderId: string) => { setPinnedOrderIds(prev => { const next = new Set(prev); if (next.has(orderId)) next.delete(orderId); else next.add(orderId); saveGanttPrefs({ pinned_order_ids: Array.from(next) }); return next; }); };
  useEffect(() => { if (!overloadEnabled || selectedOverloadMachines.size === 0) { setOverloadedStats([]); return; } const stats: OverloadStat[] = []; Array.from(selectedOverloadMachines).forEach(machineName => { const badDays = calculateOverload(allTasks, machineName, overloadTolerance); if (badDays.length > 0) { stats.push({ name: machineName, color: machineColors[machineName] || '#ef4444', days: badDays }); } }); setOverloadedStats(stats); setActiveOverloadIndex(index => index >= stats.length ? 0 : index); }, [allTasks, overloadEnabled, overloadTolerance, selectedOverloadMachines, machineColors]);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return;
      const from = filteredTasks.findIndex(task => task.id === active.id);
      const to = filteredTasks.findIndex(task => task.id === over.id);
      if (from < 0 || to < 0) return;

      const parentIds = arrayMove(filteredTasks, from, to)
          .filter(task => task.isCustomParent)
          .map(task => task.originalId!);
      const visible = new Set(parentIds);
      const finalOrder = [...parentIds, ...customOrder.filter(id => !visible.has(id))];
      setCustomOrder(finalOrder);
      saveGanttPrefs({ ganttCustomOrder: finalOrder });
      if (sortBy !== 'custom') setSortBy('custom');
  };
  
  // --- UI FUNCTIONS ---
  const toggleHideTask = (taskId: string) => { const newSet = new Set(hiddenTaskIds); if (newSet.has(taskId)) newSet.delete(taskId); else newSet.add(taskId); setHiddenTaskIds(newSet); };
  const toggleExpand = (id: string) => { const newSet = new Set(expandedIds); if (newSet.has(id)) newSet.delete(id); else newSet.add(id); updateExpanded(newSet); };
  const handleExpandAll = () => { const visibleParents = filteredTasks.filter((t: CustomTask) => t.isCustomParent).map(t => t.id); updateExpanded(new Set(visibleParents)); };
  const handleCollapseAll = () => { updateExpanded(new Set()); };
  const scrollToToday = () => { if (chartRef.current) chartRef.current.scrollTo({ left: 0, behavior: 'smooth' }); };
  const toggleOverloadMachine = (m: string) => { const newSet = new Set(selectedOverloadMachines); if (newSet.has(m)) newSet.delete(m); else newSet.add(m); setSelectedOverloadMachines(newSet); const user = pb.authStore.model; if (user) { const current = user.table_config && typeof user.table_config === 'object' ? user.table_config : {}; const newSettings = { ...current.overloadSettings, machines: Array.from(newSet) }; saveGanttPrefs({ overloadSettings: newSettings }); } };
  const toggleOverloadEnabled = (e: React.ChangeEvent<HTMLInputElement>) => { const val = e.target.checked; setOverloadEnabled(val); const user = pb.authStore.model; if (user) { const current = user.table_config && typeof user.table_config === 'object' ? user.table_config : {}; const newSettings = { ...current.overloadSettings, enabled: val }; saveGanttPrefs({ overloadSettings: newSettings }); } };

  // --- MANUAL TOOLTIP HANDLING ---
  const handleListMouseEnter = (e: React.MouseEvent, task: CustomTask) => { if(isCtrlPressed || isAltPressed) { setManualTooltip({ visible: true, x: e.clientX, y: e.clientY, task: task }); } };
  const handleListMouseLeave = () => { setManualTooltip({ visible: false, x: 0, y: 0, task: null }); };
  const handleListMouseMove = (e: React.MouseEvent) => { if(manualTooltip.visible) { setManualTooltip(prev => ({ ...prev, x: e.clientX, y: e.clientY })); } };

  // --- FILTERED TASKS LOGIC ---
  const filteredTasks = useMemo(() => {
      const finalTasks: CustomTask[] = [];
      if (ganttMinDate) { finalTasks.push({ id: "GHOST_ANCHOR", name: "", start: ganttMinDate, end: new Date(ganttMinDate.getTime() + 3600000), type: 'task', progress: 0, isDisabled: true, isGhost: true, styles: { backgroundColor: 'transparent', progressColor: 'transparent', backgroundSelectedColor: 'transparent', progressSelectedColor: 'transparent' } }); }
      const futureDate = new Date(ganttMinDate); futureDate.setDate(futureDate.getDate() + 1825);
      finalTasks.push({ id: "GHOST_END", name: "", start: futureDate, end: new Date(futureDate.getTime() + 3600000), type: 'task', progress: 0, isDisabled: true, isGhost: true, styles: { backgroundColor: 'transparent', progressColor: 'transparent', backgroundSelectedColor: 'transparent', progressSelectedColor: 'transparent' } });

      let visibleParents = allTasks.filter(t => t.isCustomParent);
      if (selectedAgentFilter) visibleParents = visibleParents.filter(p => p.agentId === selectedAgentFilter);
      if (simpleMachineFilter) visibleParents = visibleParents.filter(p => p.allMachines && p.allMachines.includes(simpleMachineFilter));
      if (sortBy === 'custom') { const orderMap = new Map(customOrder.map((id, index) => [id, index])); visibleParents.sort((a, b) => { const idxA = orderMap.has(a.originalId!) ? orderMap.get(a.originalId!)! : 999999; const idxB = orderMap.has(b.originalId!) ? orderMap.get(b.originalId!)! : 999999; return idxA - idxB; }); } else { visibleParents.sort((a, b) => { switch(sortBy) { case 'deadline': return (a.end?.getTime() || 0) - (b.end?.getTime() || 0); case 'ibee': return (a.ibeeCode || '').localeCompare(b.ibeeCode || '', undefined, { numeric: true }); case 'agent': const agentA = agentiList.find(x => x.id === a.agentId)?.nume || ''; const agentB = agentiList.find(x => x.id === b.agentId)?.nume || ''; return agentA.localeCompare(agentB); case 'start': return (a.start?.getTime() || 0) - (b.start?.getTime() || 0); default: return 0; } }); }
      const activeOverloadMachine = overloadedStats[activeOverloadIndex]; 
      visibleParents.forEach(p => { finalTasks.push({ ...p, isDisabled: isReadOnly }); if (expandedIds.has(p.id)) { const children = allTasks.filter(c => c.parentId === p.id && !c.isGhost); children.forEach(c => { if (!hiddenTaskIds.has(c.id)) { let styles = c.styles; let isBottleneck = false; if (activeOverloadMachine) { if (c.utilajKey?.startsWith(activeOverloadMachine.name) || c.displayName === activeOverloadMachine.name) { const tStart = new Date(c.start); tStart.setHours(0,0,0,0); const tEnd = new Date(c.end); tEnd.setHours(0,0,0,0); const isCritical = activeOverloadMachine.days.some((dStr: string) => { const d = new Date(dStr); d.setHours(0,0,0,0); return d >= tStart && d < tEnd; }); if (isCritical) { isBottleneck = true; const hlColor = activeOverloadMachine.color; styles = { ...styles, backgroundColor: hexToRgba(hlColor, 0.6), backgroundSelectedColor: hlColor, progressColor: hlColor, progressSelectedColor: hlColor }; } } } finalTasks.push({ ...c, isDisabled: isReadOnly, styles, isBottleneck }); } }); } });
      return finalTasks;
  }, [allTasks, simpleMachineFilter, selectedAgentFilter, sortBy, expandedIds, hiddenTaskIds, ganttMinDate, agentiList, isReadOnly, customOrder, overloadedStats, activeOverloadIndex]);

  // IMPORTANT: Grid start trebuie să fie identic cu cel din gantt-task-react ca banda galbenă "azi" și barile să rămână aliniate.
  // Biblioteca folosește: startOfDay(min task.start) - preStepsCount (default 1 zi). Repetăm același calcul din filteredTasks.
  const ganttGridStart = useMemo(() => {
    let minStart: Date | null = null;
    filteredTasks.forEach((t: CustomTask) => {
      if (!t.start) return;
      if (!minStart || t.start < minStart) minStart = t.start;
    });
    const start = minStart ? new Date(minStart) : new Date(ganttMinDate);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 1);
    return start;
  }, [filteredTasks, ganttMinDate]);

  const daysArray = useMemo(() => { 
      const days: Date[] = []; 
      const current = new Date(ganttGridStart); 
      current.setHours(0, 0, 0, 0);
      for (let i = 0; i < 1825; i++) { 
          days.push(new Date(current)); 
          current.setDate(current.getDate() + 1); 
      } 
      return days; 
  }, [ganttGridStart]);
  const weekendDays = useMemo(() => { return daysArray.filter(d => d.getDay() === 0 || d.getDay() === 6); }, [daysArray]);

  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => { if (isSyncingChart.current) { isSyncingChart.current = false; return; } isSyncingList.current = true; if (chartRef.current) chartRef.current.scrollTop = e.currentTarget.scrollTop; };
  const handleChartScroll = (e: React.UIEvent<HTMLDivElement>) => { if (isSyncingList.current) { isSyncingList.current = false; return; } isSyncingChart.current = true; if (listRef.current) listRef.current.scrollTop = e.currentTarget.scrollTop; if (bottomBarRef.current) bottomBarRef.current.scrollLeft = e.currentTarget.scrollLeft; if (topBarRef.current) topBarRef.current.scrollLeft = e.currentTarget.scrollLeft; };
  useEffect(() => { const container = chartRef.current; if (!container) return; const handleWheel = (e: WheelEvent) => { e.preventDefault(); if (e.shiftKey) container.scrollLeft += e.deltaY; else if (listRef.current) listRef.current.scrollTop += e.deltaY; }; container.addEventListener('wheel', handleWheel, { passive: false }); return () => container.removeEventListener('wheel', handleWheel); }, [loading]);
  useEffect(() => { if (listRef.current && chartRef.current) { listRef.current.scrollTop = 0; chartRef.current.scrollTop = 0; } }, [loading, filteredTasks.length]); 

  const addMachineToTasks = (arr: CustomTask[], parentId: string, uniqueKey: string, displayName: string, plan: Record<string, MachinePlan>, orderStart: Date, isClone: boolean, agentId: string | undefined, colorsMap: Record<string, string>, parentDetails: ProductionOrder) => { const realMachineName = uniqueKey.split('__')[0]; const matchingKey = Object.keys(colorsMap).find(k => k.toLowerCase() === realMachineName.toLowerCase()); const tagColor = matchingKey ? colorsMap[matchingKey] : DEFAULT_COLOR; let s: Date, e: Date; let progress = 0; let statusOp = 'idle'; if (plan[uniqueKey]) { s = getVisualStartOfDay(plan[uniqueKey].start || orderStart); const dbEnd = getVisualStartOfDay(plan[uniqueKey].end || s); e = new Date(dbEnd); e.setDate(dbEnd.getDate() + 1); if(plan[uniqueKey].progress !== undefined) progress = plan[uniqueKey].progress; if(plan[uniqueKey].status) statusOp = plan[uniqueKey].status; } else { s = new Date(orderStart); e = new Date(s); e.setDate(s.getDate() + 1); progress = 0; } const bgColor = hexToRgba(tagColor, 0.3); const barStyle: Task["styles"] = { backgroundColor: bgColor, backgroundSelectedColor: hexToRgba(tagColor, 0.5), progressColor: tagColor, progressSelectedColor: tagColor }; arr.push({ start: s, end: e, name: " ", id: `${parentId}_${uniqueKey}`, type: 'task' as "task", progress: progress, isDisabled: false, styles: barStyle, utilajKey: uniqueKey, parentId: parentId, isClone: isClone, isCustomChild: true, displayColor: tagColor, statusOperator: statusOp, agentId: agentId, displayName: displayName, fullDetails: parentDetails.descriere, fullArticles: parentDetails.elemente_oferta, clientName: parentDetails.client, status: parentDetails.status }); };
  
  const fetchData = async (isBackground = false) => { 
      if (!isBackground) setLoading(true); 
      try { 
          const [tags, agenti, records] = await Promise.all([ 
              pb.collection('global_tags').getFullList<{ nume: string; culoare: string }>({ requestKey: null }),
              pb.collection('agenti_vanzari').getFullList<{ id: string; nume: string }>({ sort: 'nume', requestKey: null }),
              pb.collection('comenzi').getList<ProductionOrder>(1, 300, { filter: 'in_productie = true', sort: 'created', requestKey: null })
          ]); 
          const colorsMap: Record<string, string> = {}; tags.forEach((t) => { colorsMap[t.nume] = t.culoare; }); setMachineColors(colorsMap); if (!isBackground) setAgentiList(agenti);
          const ganttTasks: CustomTask[] = [];
          records.items.forEach((cmd) => {
              // --- AUTO-CURATARE & FILTRARE ---
              const st = (cmd.status || '').toLowerCase().trim();
              if (st === 'livrata' || st === 'livrat' || st === 'livrat_partial' || st === 'livrat partial' || st === 'anulata') {
                  if (cmd.in_productie) {
                      pb.collection('comenzi').update(cmd.id, { in_productie: false }).catch(err => console.warn("Auto-clean", err));
                  }
                  return; // NU RANDEAZA
              }
              if (cmd.tip_deadline === 'tbd' || !cmd.termen_limita) return;
              const startCmd = getVisualStartOfDay(cmd.data_start || cmd.created); 
              // DEBUG: logging pentru a vedea ce date avem
              console.log('[Gantt Load] Comandă:', cmd.titlu);
              console.log('[Gantt Load] termen_limita RAW din DB:', cmd.termen_limita);
              
              const deadlineDate = getVisualStartOfDay(cmd.termen_limita);
              console.log('[Gantt Load] După getVisualStartOfDay:', deadlineDate.toISOString(), '/', deadlineDate.toLocaleDateString('ro-RO'));
              
              const realDeadline = new Date(deadlineDate);  // Pentru tooltip
              const endCmd = new Date(deadlineDate);
              endCmd.setDate(deadlineDate.getDate() + 1);  // +1 pentru end exclusiv
              
              console.log('[Gantt Load] endCmd (pentru Gantt):', endCmd.toISOString(), '/', endCmd.toLocaleDateString('ro-RO'));
              console.log('[Gantt Load] ---');
              const progress = cmd.progres_manual !== undefined ? Number(cmd.progres_manual) : 0;
              const ibeeLabel = cmd.ibee_id ? cmd.ibee_id : "Cotatie";
              const parentName = `[${ibeeLabel}] ${cmd.client} - ${cmd.titlu}`;
              const savedPlan = cmd.planificare_resurse || {};
              const utilajeAsignate = Array.isArray(cmd.tags_utilaje) ? cmd.tags_utilaje : [];
              const inactiveMachines = utilajeAsignate.filter((uName: string) => {
                  const isActive = Object.keys(savedPlan).some(k => k === uName || k.startsWith(`${uName}__`));
                  return !isActive;
              });
              const activeCount = Object.keys(savedPlan).length;
              ganttTasks.push({
                  start: startCmd,
                  end: endCmd,
                  name: " ",
                  id: cmd.id,
                  type: 'task' as "task",
                  progress: progress,
                  isDisabled: false,
                  styles: {
                      progressColor: '#60a5fa',
                      progressSelectedColor: '#3b82f6',
                      backgroundColor: '#475569',
                      backgroundSelectedColor: '#334155'
                  },
                  originalId: cmd.id,
                  isCustomParent: true,
                  agentId: cmd.agent_vanzari_ref,
                  inactiveMachines: inactiveMachines,
                  activeChildrenCount: activeCount,
                  displayName: parentName,
                  ibeeCode: cmd.ibee_id || "",
                  allMachines: utilajeAsignate,
                  fullDetails: cmd.descriere,
                  fullArticles: cmd.elemente_oferta,
                  clientName: cmd.client,
                  status: cmd.status,
                  realDeadline: realDeadline
              });
              Object.keys(savedPlan).forEach(key => {
                  const baseName = key.split('__')[0];
                  const isClone = key.includes('__');
                  addMachineToTasks(ganttTasks, cmd.id, key, baseName, savedPlan, startCmd, isClone, cmd.agent_vanzari_ref, colorsMap, cmd);
              }); 
          }); setAllTasks(ganttTasks); 
      } catch (e) { console.error(e); } finally { if (!isBackground) setLoading(false); } 
  };
  const refreshOrders = React.useEffectEvent((background = false) => fetchData(background));
  useEffect(() => { refreshOrders(); let active = true, unsubscribe: (() => void) | undefined; pb.collection('comenzi').subscribe('*', function (e) { if (active && (e.action === 'update' || e.action === 'create' || e.action === 'delete')) { refreshOrders(true); } }).then(stop => { if (active) unsubscribe = stop; else void Promise.resolve(stop()).catch(() => {}); }).catch(() => {}); return () => { active = false; void Promise.resolve(unsubscribe?.()).catch(() => {}); }; }, []);
  useEffect(() => {
    const onComenziUpdated = () => refreshOrders(true);
    window.addEventListener('comenzi-updated', onComenziUpdated);
    return () => window.removeEventListener('comenzi-updated', onComenziUpdated);
  }, []);

  const processTaskUpdate = async (targetTask: CustomTask, newStart: Date, newEnd: Date, newProgress?: number) => { 
      if (isReadOnly) return;
      newStart = snapToFullDay(newStart); newEnd = snapToFullDay(newEnd); if (newEnd.getTime() <= newStart.getTime()) { newEnd = new Date(newStart); newEnd.setDate(newStart.getDate() + 1); } 
      // newEnd vine din Gantt cu +1 zi (pentru end exclusiv), deci trebuie să scădem 1 zi pentru deadline real
      const dbEndDate = new Date(newEnd);
      dbEndDate.setDate(dbEndDate.getDate() - 1);  // -1 zi pentru conversie din end exclusiv Gantt → deadline real DB
      let updatedTasks = [...allTasks]; const taskIndex = updatedTasks.findIndex(t => t.id === targetTask.id); if (taskIndex === -1) return; const originalTask = updatedTasks[taskIndex]; 
      let cleanStyles = {}; if (originalTask.isCustomChild) { const tagColor = originalTask.displayColor || DEFAULT_COLOR; const bgColor = hexToRgba(tagColor, 0.3); cleanStyles = { backgroundColor: bgColor, backgroundSelectedColor: hexToRgba(tagColor, 0.5), progressColor: tagColor, progressSelectedColor: tagColor }; } else { cleanStyles = { backgroundColor: ANTHRACITE_COLOR, backgroundSelectedColor: '#1e293b', progressColor: '#60a5fa', progressSelectedColor: '#3b82f6' }; }
      if (originalTask.isCustomChild) { const parent = allTasks.find(t => t.id === originalTask.parentId); if (!parent) return; let finalStart = newStart; let finalEnd = newEnd; if (finalStart < parent.start) { finalStart = new Date(parent.start); if (finalEnd.getTime() <= finalStart.getTime()) { finalEnd = new Date(finalStart); finalEnd.setDate(finalStart.getDate() + 1); } } let updateParentNeeded = false; let newParentEnd = parent.end; if (finalEnd > parent.end) { newParentEnd = finalEnd; updateParentNeeded = true; } if (updateParentNeeded) { const deltaDeadlineDays = Math.round((newParentEnd.getTime() - parent.end.getTime()) / ONE_DAY_MS); const msg = buildConfirmMessage(0, deltaDeadlineDays); if (msg && !window.confirm(msg)) { fetchData(true); return; } } updatedTasks[taskIndex] = { ...originalTask, start: finalStart, end: finalEnd, progress: newProgress !== undefined ? newProgress : originalTask.progress, isBottleneck: false, styles: cleanStyles }; if (updateParentNeeded) { const pIndex = updatedTasks.findIndex(t => t.id === parent.id); updatedTasks[pIndex] = { ...parent, end: newParentEnd }; } setAllTasks(updatedTasks); try { const record = await pb.collection('comenzi').getOne(originalTask.parentId!); const currentPlan = record.planificare_resurse || {}; const existingData = currentPlan[originalTask.utilajKey!] || {}; currentPlan[originalTask.utilajKey!] = { ...existingData, start: formatForDb(finalStart), end: formatForDb(dbEndDate), progress: newProgress !== undefined ? newProgress : (existingData.progress || 0) }; const payload: Partial<ProductionOrder> = { planificare_resurse: currentPlan }; if (updateParentNeeded) { const dbParentEnd = new Date(newParentEnd); dbParentEnd.setDate(dbParentEnd.getDate() - 1);  // -1 zi pentru parent când se actualizează din child
                payload.termen_limita = formatForDb(dbParentEnd); } await pb.collection('comenzi').update(originalTask.parentId!, payload); await sendFromRule('gantt_perioada_modificata', { utilaj: originalTask.utilajKey || 'departament' }, { comandaId: originalTask.parentId! }); } catch (e) { console.error(e); fetchData(true); } }
      if (originalTask.isCustomParent) { const pStart = newStart; const pEnd = newEnd; const deltaStartDays = Math.round((pStart.getTime() - originalTask.start.getTime()) / ONE_DAY_MS); const deltaDeadlineDays = Math.round((pEnd.getTime() - originalTask.end.getTime()) / ONE_DAY_MS); if (deltaStartDays !== 0 || deltaDeadlineDays !== 0) { const msg = buildConfirmMessage(deltaStartDays, deltaDeadlineDays); if (msg && !window.confirm(msg)) { fetchData(true); return; } } 
      // pEnd vine din Gantt cu +1 zi (end exclusiv), deci trebuie să scădem 1 zi pentru deadline real
      const dbEnd = new Date(pEnd);
      dbEnd.setDate(pEnd.getDate() - 1);  // -1 zi pentru conversie din end exclusiv Gantt → deadline real DB
      const deltaStart = newStart.getTime() - originalTask.start.getTime(); updatedTasks[taskIndex] = { ...originalTask, start: pStart, end: pEnd, progress: newProgress !== undefined ? newProgress : originalTask.progress }; updatedTasks = updatedTasks.map((t: CustomTask) => { if (t.parentId === originalTask.id && t.isCustomChild) { let idealStart = new Date(t.start.getTime() + deltaStart); let idealEnd = new Date(t.end.getTime() + deltaStart); idealStart = snapToFullDay(idealStart); idealEnd = snapToFullDay(idealEnd); if (idealStart < pStart) idealStart = new Date(pStart); if (idealEnd > pEnd) idealEnd = new Date(pEnd); if (idealEnd.getTime() <= idealStart.getTime()) { idealEnd = new Date(idealStart); idealEnd.setDate(idealStart.getDate() + 1); if (idealEnd > pEnd) { idealEnd = new Date(pEnd); idealStart = new Date(pEnd); idealStart.setDate(idealStart.getDate() - 1); } } return { ...t, start: idealStart, end: idealEnd, isBottleneck: false }; } return t; }); setAllTasks(updatedTasks); try { const record = await pb.collection('comenzi').getOne(originalTask.originalId!); const currentPlan = record.planificare_resurse || {}; updatedTasks.forEach((t: CustomTask) => { if (t.parentId === originalTask.id && t.isCustomChild) { const key = t.utilajKey!; if (currentPlan[key]) { const childDbEnd = new Date(t.end); childDbEnd.setDate(childDbEnd.getDate() - 1);  // -1 zi pentru child tasks
                currentPlan[key].start = formatForDb(t.start); currentPlan[key].end = formatForDb(childDbEnd); } } }); const updateData: Partial<ProductionOrder> = { data_start: formatForDb(pStart), termen_limita: formatForDb(dbEnd), planificare_resurse: currentPlan }; if (newProgress !== undefined) updateData.progres_manual = newProgress; await pb.collection('comenzi').update(originalTask.originalId!, updateData); await sendFromRule('gantt_perioada_modificata', { utilaj: 'comandă' }, { comandaId: originalTask.originalId! }); } catch (e) { console.error(e); fetchData(true); } }
  };

  const handleTaskChange = async (task: Task) => { const ct = task as CustomTask; await processTaskUpdate(ct, task.start, task.end, task.progress); };
  
  const handleContextAction = async (...[type, payload]: Parameters<NonNullable<React.ComponentProps<typeof OrderContextMenu>['onContextAction']>>) => {
      let targetTask: CustomTask | undefined;
      if (payload.machineKey) targetTask = allTasks.find(t => t.isCustomChild && t.parentId === payload.orderId && t.utilajKey === payload.machineKey); else targetTask = allTasks.find(t => t.isCustomParent && t.originalId === payload.orderId);
      if (!targetTask) return;
      if (type === 'date') { const s = new Date(payload.start); const e = new Date(payload.end);e.setDate(e.getDate() + 1); await processTaskUpdate(targetTask, s, e); }
      else if (type === 'progress') { const val = payload.progress; setAllTasks(prev => prev.map(t => t.id === targetTask!.id ? { ...t, progress: val } : t)); try { if (targetTask.isCustomParent) { await pb.collection('comenzi').update(targetTask.originalId!, { progres_manual: val }); } else { await processTaskUpdate(targetTask, targetTask.start, targetTask.end, val); } } catch (e) { console.error(e); fetchData(true); } }
  };
  
  const handleContextMenu = (e: React.MouseEvent, orderId: string, machineKey?: string, source: MenuSource = 'gantt_order') => { e.preventDefault(); e.stopPropagation(); 
      if (can('meniu_contextual') === 'none') return;
      let inactive: string[] = [];
      if(!machineKey) {
          const task = allTasks.find(t => t.originalId === orderId && t.isCustomParent);
          if(task && task.inactiveMachines) inactive = task.inactiveMachines;
      }
      setContextMenu({ id: orderId, machineKey, source, x: e.clientX, y: e.clientY, inactiveMachines: inactive }); 
  };

  const activateMachineTask = async (pid: string, name: string) => {
    await activateMachineOnOrder(pid, name);
    fetchData(true);
    const newSet = new Set(expandedIds);
    newSet.add(pid);
    updateExpanded(newSet);
  };
  const removeFromProduction = async (id: string) => { if(!confirm("Sigur?")) return; await pb.collection('comenzi').update(id, { in_productie: false }); fetchData(true); };
  const deleteMachineTask = async (pid: string, k: string) => { const r = await pb.collection('comenzi').getOne(pid); const p = r.planificare_resurse || {}; delete p[k]; await pb.collection('comenzi').update(pid, {planificare_resurse: p}); fetchData(true); };
  
  // --- FUNCTII NOI ---
  const splitMachineTask = async (pid: string, name: string) => { 
      const k = `${name}__${Date.now().toString().slice(-5)}`; 
      const r = await pb.collection('comenzi').getOne(pid); 
      const p = r.planificare_resurse || {}; 
      const startClone = getVisualStartOfDay(r.data_start); 
      const endClone = new Date(startClone); endClone.setDate(startClone.getDate() + 1); 
      const dbEnd = new Date(endClone); dbEnd.setDate(dbEnd.getDate() - 1); 
      p[k] = { start: formatForDb(startClone), end: formatForDb(dbEnd), progress: 0 }; 
      await pb.collection('comenzi').update(pid, {planificare_resurse: p}); 
      fetchData(true); 
  };

  const addRework = async (pid: string, name: string) => {
      const k = `${name}__REWORK_${Date.now().toString().slice(-5)}`;
      const r = await pb.collection('comenzi').getOne(pid);
      const p = r.planificare_resurse || {};
      const startClone = new Date(); // Azi
      startClone.setHours(0,0,0,0);
      const endClone = new Date(startClone); endClone.setDate(startClone.getDate() + 1);
      const dbEnd = new Date(endClone); dbEnd.setDate(dbEnd.getDate() - 1);
      p[k] = { start: formatForDb(startClone), end: formatForDb(dbEnd), progress: 0, status: 'nepornit' };
      await pb.collection('comenzi').update(pid, {planificare_resurse: p});
      await sendFromRule('gantt_suplimentare', { titlu: name, client: r?.client || '', utilaj: p && Object.keys(p).length ? Object.keys(p)[0]?.split('_')[0] || '' : '' }, { comandaId: pid, link: `/comenzi/${pid}` });
      fetchData(true);
  };

  const handleDblClick = (task: Task) => { const ct = task as CustomTask; if (window.innerWidth < 768) { const tName = ct.displayName || ct.name; const status = ct.statusOperator || 'Normal'; const prog = ct.progress; setMobileToast(`${tName} | ${status} | ${prog}%`); setTimeout(() => setMobileToast(null), 3000); return; } if (ct.isCustomParent || ct.parentId) router.push(`${BASE_URL_COMANDA}${ct.originalId || ct.parentId}`); };
  const handleZoomChange = (e: React.ChangeEvent<HTMLInputElement>) => { setZoomLevel(parseInt(e.target.value)); switch(parseInt(e.target.value)) { case 0: setViewMode(ViewMode.Day); setColumnWidth(isMobile ? 35 : 30); break; case 1: setViewMode(ViewMode.Day); setColumnWidth(isMobile ? 35 : 45); break; case 2: setViewMode(ViewMode.Day); setColumnWidth(isMobile ? 35 : 60); break; default: setViewMode(ViewMode.Day); } };

  // --- KEY LISTENERS ---
  useEffect(() => { const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Control' || e.key === 'Meta') setIsCtrlPressed(true); if (e.key === 'Alt') setIsAltPressed(true); }; const handleKeyUp = (e: KeyboardEvent) => { if (e.key === 'Control' || e.key === 'Meta') setIsCtrlPressed(false); if (e.key === 'Alt') setIsAltPressed(false); }; window.addEventListener('keydown', handleKeyDown); window.addEventListener('keyup', handleKeyUp); return () => { window.removeEventListener('keydown', handleKeyDown); window.removeEventListener('keyup', handleKeyUp); }; }, []);

  // --- COMPONENTA TOOLTIP ---
  const UnifiedTooltip = ({ task, x, y }: { task: CustomTask, x: number, y: number }) => {
      if ((!isCtrlPressed && !isAltPressed) || !task) return null;
      if (task.isGhost) return null;
      // Folosim realDeadline dacă există (pentru parent tasks), altfel calculăm din task.end
      const displayEnd = task.realDeadline ? new Date(task.realDeadline) : (() => { const d = new Date(task.end); d.setDate(d.getDate() - 1); return d; })();
      const isAltMode = isAltPressed;
      return (
          <div className="bg-white p-3 border border-slate-300 shadow-2xl rounded text-xs z-[9999] min-w-[200px] max-w-[300px]" style={{ position: 'fixed', left: Math.min(x + 15, window.innerWidth - 320), top: Math.min(y + 15, window.innerHeight - 200), pointerEvents: 'none' }}><div className="font-bold text-slate-800 mb-2 border-b pb-1 break-words uppercase text-[10px] tracking-wider bg-slate-50 -mx-3 -mt-3 p-2 rounded-t">{isAltMode ? 'Detalii & Articole' : 'ℹ️ Info General'}</div><div className="mb-2 font-bold text-blue-700 text-sm leading-tight">{task.displayName || task.name}</div>{isAltMode ? ( <div className="space-y-2">{task.fullArticles && task.fullArticles.length > 0 ? ( <div><div className="text-[10px] font-bold text-slate-400 uppercase mb-1">Articole:</div><ul className="list-disc list-inside space-y-0.5 max-h-32 overflow-hidden">{task.fullArticles.map((art, i: number) => ( <li key={i} className="text-slate-700 truncate"><span className="font-bold">{art.cantitate} {art.um}</span> - {art.denumire}</li> ))}</ul></div> ) : <div className="text-slate-400 italic">Fără articole.</div>}{task.fullDetails && ( <div className="border-t pt-2 mt-2"><div className="text-[10px] font-bold text-slate-400 uppercase mb-1">Note:</div><div className="bg-yellow-50 p-2 rounded border border-yellow-100 text-slate-600 italic line-clamp-4 whitespace-pre-wrap">{task.fullDetails}</div></div> )}</div> ) : ( <div className="space-y-1"><div className="flex justify-between items-center gap-4"><span className="text-slate-500">Client:</span><span className="font-bold truncate">{task.clientName || '-'}</span></div><div className="flex justify-between items-center gap-4"><span className="text-slate-500">Status:</span><span className="font-bold capitalize">{task.status || "Normal"}</span></div><div className="flex justify-between items-center gap-4"><span className="text-slate-500">Progres:</span><span className={`font-bold ${task.progress === 100 ? 'text-green-600' : 'text-blue-600'}`}>{task.progress}%</span></div><div className="text-[10px] text-slate-400 mt-2 pt-2 border-t">{task.start.toLocaleDateString('ro-RO')} - {displayEnd.toLocaleDateString('ro-RO')}</div>{task.isBottleneck && (<div className="mt-2 text-red-600 font-bold uppercase text-[10px] bg-red-50 p-1 rounded text-center border border-red-100">Supraincărcare</div>)}</div> )}</div>
      );
  };
  const CustomGanttTooltip = ({ task }: { task: CustomTask }) => { const [pos, setPos] = useState({ x: 0, y: 0 }); useEffect(() => { const handleMouseMove = (e: MouseEvent) => { setPos({ x: e.clientX, y: e.clientY }); }; window.addEventListener('mousemove', handleMouseMove); return () => window.removeEventListener('mousemove', handleMouseMove); }, []); return <UnifiedTooltip task={task} x={pos.x} y={pos.y} />; };

  useEffect(() => {
    if (permLoading) return;
    if (ganttPerm === 'none') router.replace(homePage);
  }, [permLoading, homePage, ganttPerm, router]);

  if (permLoading) return <div className="flex items-center justify-center min-h-screen bg-slate-50"><div className="text-slate-500 font-medium">{t('checking')}</div></div>;
  if (ganttPerm === 'none') return null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      <Sidebar onToggle={setIsSidebarOpen} />
      <style dangerouslySetInnerHTML={{__html: ` .gantt-vertical-scroll-container line, .gantt-vertical-scroll-container path { stroke: #f97316 !important; stroke-width: 2px !important; opacity: 1 !important; } rect[fill="rgba(234, 179, 8, 0.1)"] { fill: rgba(250, 204, 21, 0.5) !important; } .gantt-time-header-wrapper-no-scroll { position: sticky !important; top: 0 !important; z-index: 50 !important; background: #1e293b !important; color: white !important; } div[style*="overflow: hidden;"] > svg { position: sticky !important; top: 0 !important; z-index: 50 !important; background: #1e293b !important; } .gantt-time-header-text { fill: white !important; font-weight: 800 !important; font-size: 14px !important; } .gantt-task-content { display: none !important; } .gantt-vertical-scroll-container { display: none !important; } .gantt-time-header-wrapper-no-scroll { display: none !important; } `}} />

      <main className={`flex-1 flex flex-col px-4 md:px-8 pt-16 md:pt-8 pb-4 transition-all duration-300 overflow-hidden ${isSidebarOpen ? 'md:ml-64' : 'ml-0'}`}>
        
        {/* HEADER */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 mb-4 shadow-sm shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <button onClick={scrollToToday} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-xs font-semibold shadow-sm transition">Azi</button>
                    <button onClick={handleExpandAll} className="hidden md:block bg-white border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 transition"><ArrowDown size={16} aria-hidden="true"/></button>
                    <button onClick={handleCollapseAll} className="hidden md:block bg-white border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 transition"><ArrowUp size={16} aria-hidden="true"/></button>
                </div>
                
                <div className="flex items-center gap-2 flex-wrap justify-end">
                    <div className="flex items-center gap-1 bg-slate-50 border rounded px-1 py-0.5">
                        <label className="flex items-center gap-1 cursor-pointer text-xs font-bold px-1 select-none">
                            <input type="checkbox" checked={overloadEnabled} onChange={toggleOverloadEnabled} className="accent-red-600" />
                            <span className={overloadEnabled ? "text-slate-800" : "text-slate-400"}>Monitorizare</span>
                        </label>
                        {overloadEnabled && (
                            <>
                                <div className="h-4 w-[1px] bg-slate-300 mx-1"></div>
                                <input type="number" min="1" max="20" value={overloadTolerance} onChange={(e) => { const val = parseInt(e.target.value) || 3; setOverloadTolerance(val); }} className="w-10 text-center border rounded text-xs p-0.5" title="Toleranță (nr. comenzi simultane)" />
                                <div className="relative">
                                    <button onClick={() => setShowMachineSelector(!showMachineSelector)} className="bg-white border rounded px-2 py-0.5 text-[10px] font-bold hover:bg-slate-100 flex items-center gap-1"> Departamente ({selectedOverloadMachines.size}) </button>
                                    {showMachineSelector && (
                                        <div className="absolute top-full right-0 mt-1 bg-white border shadow-xl rounded p-2 z-50 w-48 max-h-60 overflow-y-auto">
                                            {uniqueMachines.map((m) => ( <label key={m} className="flex items-center gap-2 p-1 hover:bg-slate-50 cursor-pointer text-xs"> <input type="checkbox" checked={selectedOverloadMachines.has(m)} onChange={() => toggleOverloadMachine(m)} className="accent-blue-600" /> {m} </label> ))}
                                            <div className="text-[10px] text-center text-slate-400 mt-2 cursor-pointer hover:text-blue-500" onClick={() => setShowMachineSelector(false)}>Închide</div>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                    <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
                    <select className="border rounded px-1 py-1 text-[10px] font-bold bg-slate-50 w-24" value={sortBy} onChange={(e) => setSortBy(e.target.value)}><option value="custom">Drag & Drop</option><option value="ibee">IBEE</option><option value="deadline">Deadline</option><option value="agent">Agent</option><option value="start">Start</option></select>
                    <select className="border rounded px-1 py-1 text-[10px] bg-slate-50 w-20" value={selectedAgentFilter} onChange={(e) => setSelectedAgentFilter(e.target.value)}><option value="">Agent</option>{agentiList.map(a => <option key={a.id} value={a.id}>{a.nume}</option>)}</select>
                    <select className="border rounded px-1 py-1 text-[10px] bg-blue-50 w-20" value={simpleMachineFilter} onChange={(e) => setSimpleMachineFilter(e.target.value)}><option value="">+Departament</option>{uniqueMachines.map((m) => <option key={m} value={m}>{m}</option>)}</select>
                    <div className="w-16"><input type="range" min="0" max="2" step="1" value={zoomLevel} onChange={handleZoomChange} className="w-full h-1 bg-slate-200 rounded-lg cursor-pointer" /></div>
                </div>
            </div>
        </div>

        {loading ? <PageSkeleton /> : (
            <div className="flex flex-1 flex-col overflow-hidden bg-white rounded-xl shadow-sm border border-slate-200 relative h-full">
                <div className="grid grid-cols-[1fr_50px] md:grid-cols-[350px_1fr] border-b border-slate-700 bg-slate-800 shrink-0" style={{ height: HEADER_HEIGHT }}>
                    <div ref={topBarRef} className="overflow-hidden flex items-center order-1 md:order-2">
                         {daysArray.map((d, i) => { const isWeekend = d.getDay() === 0 || d.getDay() === 6; return <div key={i} style={{ width: columnWidth, minWidth: columnWidth }} className={`text-center text-[10px] font-bold border-r border-slate-700 py-1 h-full flex items-center justify-center ${isWeekend ? 'bg-slate-700 text-slate-400' : 'text-slate-200'}`}><DayHeader date={d} isMobile={isMobile} /></div> })}
                    </div>
                    <div className="border-l md:border-r border-slate-600 bg-slate-800 flex items-center justify-center px-1 font-bold text-xs text-white shrink-0 order-2 md:order-1">
                        <span className="hidden md:inline">Comandă / Resursă</span> <span className="md:hidden text-[10px]">CMD</span>
                    </div>
                </div>

                <div className="flex-1 overflow-hidden grid grid-cols-[1fr_50px] md:grid-cols-[350px_1fr]">
                    <div ref={chartRef} className="overflow-auto relative min-w-0 order-1 md:order-2" onScroll={handleChartScroll}>
                        {viewMode === ViewMode.Day && daysArray[0] && (<div className="absolute top-0 left-0 pointer-events-none z-0" style={{ width: '100%', height: filteredTasks.length * ROW_HEIGHT }}>{weekendDays.map((d, idx) => { const headerStart = daysArray[0].getTime(); const diffTime = d.getTime() - headerStart; const diffDays = Math.floor(diffTime / ONE_DAY_MS); if (diffDays < 0) return null; const leftPos = diffDays * columnWidth; return <div key={`weekend-${idx}`} style={{ position: 'absolute', left: leftPos, width: columnWidth, top: 0, bottom: 0, backgroundColor: 'transparent', borderRight: '1px solid rgba(59, 130, 246, 0.1)' }} /> })}</div>)}
                        <div style={{ minWidth: isMobile ? '1000px' : '100%', width: 'fit-content', height: filteredTasks.length * ROW_HEIGHT, position: 'relative', zIndex: 10 }}>
                            <Gantt tasks={filteredTasks} viewMode={viewMode} locale="ro" listCellWidth="" columnWidth={columnWidth} rowHeight={ROW_HEIGHT} headerHeight={0} barBackgroundColor="#475569" todayColor="rgba(234, 179, 8, 0.1)" TooltipContent={CustomGanttTooltip} onDateChange={handleTaskChange} onDoubleClick={handleDblClick} TaskListHeader={() => <div />} TaskListTable={() => <div />} />
                        </div>
                    </div>

                    <div ref={listRef} className="border-l md:border-r border-slate-200 bg-white overflow-y-auto overflow-x-hidden order-2 md:order-1" onScroll={handleListScroll}>
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={filteredTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                                {filteredTasks.map((task, index) => {
                                    if (task.isGhost) return <div key={task.id} style={{ height: ROW_HEIGHT }}></div>;
                                    const indent = task.isCustomParent ? 5 : (task.isClone ? 20 : 15);
                                    const isEven = index % 2 === 0; const rowBg = task.isBottleneck ? 'bg-red-50' : (isEven ? 'bg-white' : 'bg-slate-50');
                                    const tName = task.displayName || task.name;

                                    return (
                                        <SortableGanttRow 
                                            key={task.id}
                                            id={task.id}
                                            style={{ height: ROW_HEIGHT, paddingLeft: indent }} 
                                            className={`relative border-b border-slate-100 text-xs hover:bg-blue-50 transition-colors py-1 ${rowBg} overflow-hidden flex items-center`}
                                            onClick={(e) => { if(isMobile) { if(task.isCustomParent) handleContextMenu(e, task.originalId!, undefined, 'gantt_order'); else handleContextMenu(e, task.parentId!, task.utilajKey, 'gantt_machine'); } }}
                                            onContextMenu={(e) => { e.preventDefault(); if(task.isCustomParent) handleContextMenu(e, task.originalId!, undefined, 'gantt_order'); else handleContextMenu(e, task.parentId!, task.utilajKey, 'gantt_machine'); }}
                                            // TOOLTIP LISTENERS PENTRU LISTA
                                            onMouseEnter={(e) => handleListMouseEnter(e, task)}
                                            onMouseLeave={handleListMouseLeave}
                                            onMouseMove={handleListMouseMove}
                                        >
                                            {task.isCustomParent && ( <div onClick={(e) => { e.stopPropagation(); toggleExpand(task.id); }} className={`hidden md:block absolute left-4 top-1/2 -translate-y-1/2 cursor-pointer w-4 text-center select-none ${expandedIds.has(task.id) ? 'rotate-0' : '-rotate-90'} transition-transform text-slate-400 z-10`}>▼</div> )}
                                            <div className="h-full flex flex-col justify-center pr-1 md:pr-16 pl-1 md:pl-10 relative w-full ml-4">
                                                {task.isCustomParent ? (
                                                    <>
                                                        <div className="hidden md:flex flex-col justify-center h-full w-full">
                                                            {/* MODIFICAT PENTRU 2 RANDURI */}
                                                            <div className="font-bold text-slate-700 leading-tight text-[10px] whitespace-normal line-clamp-2 mb-0.5" title={tName}>
                                                                {tName}
                                                            </div>
                                                            <div className="flex items-center gap-1 h-4 overflow-hidden">
                                                                {task.inactiveMachines && task.inactiveMachines.length > 0 && !isReadOnly && (<TagCarousel tags={task.inactiveMachines} machineColors={machineColors} onActivate={(m) => activateMachineTask(task.originalId!, m)} t={t} />)}
                                                            </div>
                                                        </div>
                                                        <div className="md:hidden flex items-center justify-center h-full w-full">{task.ibeeCode ? ( <div className="bg-slate-800 text-white text-[8px] font-bold p-0.5 rounded whitespace-nowrap overflow-hidden text-ellipsis max-w-full transform -rotate-90 origin-center">#{task.ibeeCode}</div> ) : ( <div className="text-lg"><Package size={16} aria-hidden="true"/></div> )}</div>
                                                    </>
                                                ) : (
                                                    <div className="flex flex-wrap items-center gap-1 w-full pl-0 md:pl-2 md:border-l-2 border-slate-200">
                                                        <button onClick={() => toggleHideTask(task.id)} className="hidden md:block text-slate-300 hover:text-slate-500 mr-1 shrink-0" title="Ascunde"><Eye size={16} aria-hidden="true"/></button>
                                                        <span className={`hidden md:block px-1 md:px-2 py-0.5 rounded text-white ${task.isBottleneck ? 'animate-pulse' : ''} whitespace-nowrap overflow-hidden text-ellipsis w-full md:w-auto text-[10px]`} style={{ backgroundColor: task.isBottleneck ? (task.styles?.progressColor || '#ef4444') : (task.styles?.progressColor || '#94a3b8') }}>{tName}{task.isClone && ' (c)'}</span>
                                                        <span className="md:hidden w-3 h-3 rounded-full border border-slate-300 shadow-sm" style={{ backgroundColor: task.styles?.progressColor || DEFAULT_COLOR }}></span>
                                                        {!isMobile && !isReadOnly && ( <button onClick={(e) => { e.stopPropagation(); deleteMachineTask(task.parentId!, task.utilajKey!); }} className="hidden md:block text-red-400 hover:text-red-600 ml-auto px-1" title="Scoate din producție"><Trash2 size={16} aria-hidden="true"/></button> )}
                                                    </div>
                                                )}
                                                {!isMobile && task.isCustomParent && task.activeChildrenCount !== undefined && task.activeChildrenCount > 0 && ( <div className="absolute top-1 right-1 bg-slate-100 text-[9px] font-bold px-1 rounded border border-slate-200 text-slate-500"> {task.activeChildrenCount} </div> )}
                                                {!isMobile && task.isCustomParent && !isReadOnly && ( <button onClick={(e) => {e.stopPropagation(); removeFromProduction(task.originalId!)}} className="absolute top-1 right-6 text-red-300 hover:text-red-500 font-bold text-[10px]">✕</button> )}
                                            </div>
                                        </SortableGanttRow>
                                    );
                                })}
                            </SortableContext>
                        </DndContext>
                    </div>
                </div>

                <div className="grid grid-cols-[1fr_50px] md:grid-cols-[350px_1fr] border-t border-slate-600 bg-slate-800 text-white shrink-0" style={{ height: BOTTOM_BAR_HEIGHT }}>
                    <div className="border-l md:border-r border-slate-700 bg-slate-800 shrink-0 order-2 md:order-1"></div>
                    <div ref={bottomBarRef} className="flex-1 overflow-hidden flex items-center order-1 md:order-2">
                        {daysArray.map((d, i) => { const isWeekend = d.getDay() === 0 || d.getDay() === 6; return <div key={i} style={{ width: columnWidth, minWidth: columnWidth }} className={`text-center text-[10px] font-bold border-r border-slate-600 py-1 h-full flex items-center justify-center ${isWeekend ? 'bg-slate-700 text-slate-400' : 'text-slate-200'}`}>{zoomLevel === 0 ? getShortDayName(d) : d.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric' })}</div> })}
                    </div>
                </div>
                
                {mobileToast && <div className="absolute bottom-12 left-1/2 transform -translate-x-1/2 bg-slate-900 text-white px-4 py-2 rounded-full shadow-xl text-xs z-[100] animate-bounce whitespace-nowrap">{mobileToast}</div>}
                
                {/* MANUAL TOOLTIP (FOR LIST) */}
                {manualTooltip.visible && manualTooltip.task && (
                    <UnifiedTooltip task={manualTooltip.task} x={manualTooltip.x} y={manualTooltip.y} />
                )}

                {overloadEnabled && overloadedStats.length > 0 && (
                    <div className="absolute top-12 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-lg shadow-2xl z-50 animate-bounce flex items-center gap-3 border-2 border-white pointer-events-auto transition-colors duration-300" style={{ backgroundColor: overloadedStats[activeOverloadIndex].color }}>
                        <div className="text-2xl text-white"><TriangleAlert size={16} aria-hidden="true"/></div>
                        <div className="text-white">
                            <div className="font-black text-sm uppercase tracking-wide flex items-center gap-2">
                                {overloadedStats.length > 1 && ( <button onClick={() => setActiveOverloadIndex(i => (i - 1 + overloadedStats.length) % overloadedStats.length)} className="hover:bg-white/20 rounded p-1"><ChevronLeft size={14}/></button> )}
                                SUPRASARCINĂ: {overloadedStats[activeOverloadIndex].name}
                                {overloadedStats.length > 1 && ( <button onClick={() => setActiveOverloadIndex(i => (i + 1) % overloadedStats.length)} className="hover:bg-white/20 rounded p-1"><ChevronRight size={14}/></button> )}
                            </div>
                            <div className="text-xs font-medium opacity-90"> Zile critice: {overloadedStats[activeOverloadIndex].days.map((d: string) => new Date(d).toLocaleDateString('ro-RO', {day:'2-digit', month:'2-digit'})).join(", ")} </div>
                        </div>
                    </div>
                )}
            </div>
        )}
        
        {contextMenu && ( 
            <OrderContextMenu 
                orderId={contextMenu.id} 
                machineKey={contextMenu.machineKey} 
                source={contextMenu.source} 
                x={contextMenu.x} 
                y={contextMenu.y} 
                inactiveMachines={contextMenu.inactiveMachines} 
                onClose={() => setContextMenu(null)} 
                onContextAction={handleContextAction}
                onUpdate={() => fetchData(true)}
                onActivateMachine={(m) => { if(contextMenu.id) activateMachineTask(contextMenu.id, m); }} 
                onDeleteMachine={(k) => { if(contextMenu.id) deleteMachineTask(contextMenu.id, k); }} 
                onSplitMachine={(k) => { if(contextMenu.id) splitMachineTask(contextMenu.id, k.split('__')[0]); }}
                onReworkMachine={(k) => { if(contextMenu.id) addRework(contextMenu.id, k.split('__')[0]); }}
                isInSarcinileMele={pinnedOrderIds.has(contextMenu.id)}
                onToggleSarcinileMele={() => { if(contextMenu.id) togglePinnedOrder(contextMenu.id); setContextMenu(null); }}
            /> 
        )}
      </main>
    </div>
  );
}
