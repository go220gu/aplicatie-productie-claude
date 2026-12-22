"use client";
import CalendarDesktopHeader from "@/components/CalendarDesktopHeader";
import dynamic from "next/dynamic";
import CalendarOrdersSplit from "@/components/CalendarOrdersSplit";
import { placeCalendarOrder } from "@/lib/calendarOrderPlacement";
import { escapePbFilter } from '@/lib/calendarWeek';
import { reportCalendarProductionStatus } from '@/lib/calendarOrderStatus';
import { useAppFeature } from '@/context/AppFeaturesProvider';

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Columns2,
  Wand2,
  Plus,
  Minus,
  Inbox,
  Lock,
  LockOpen,
  ExternalLink,
} from "lucide-react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCenter,
  pointerWithin,
  MeasuringStrategy,
} from "@dnd-kit/core";
import Sidebar from "@/components/Sidebar";
const OrderContextMenu = dynamic(() => import("@/components/OrderContextMenu"));
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import { useLanguage } from "@/context/LanguageContext";
import pb from "@/lib/pocketbase";
import { calendarWindowUrl, calendarWindowView, type CalendarWindowDrag } from '@/lib/calendarWindows';
import { transferCalendarEntry } from '@/lib/calendarWindowTransfer';
import { useCalendarWindowSync } from '@/hooks/useCalendarWindowSync';
import CalendarOperationEditor, { type OperationAnchor } from '@/components/CalendarOperationEditor';
import CalendarCellEditor from "@/components/CalendarCellEditor";
import CalendarCreateActions from "@/components/CalendarCreateActions";
import CalendarSlotCell, { parseCellDropId } from "@/components/CalendarSlotCell";
import CalendarDayHeader from '@/components/CalendarDayHeader';
import CalendarMachineBar, { MachineTaskContent, type MachineCalendarDrop, type OrderMachineProgress } from "@/components/CalendarMachineBar";
import CalendarToolbar from "@/components/CalendarToolbar";
import CalendarTutorial, {CalendarTutorialAnchor} from "@/components/CalendarTutorial";
import OperatorReportsButton from '@/components/OperatorReportsButton';
import CalendarZoomControl from "@/components/CalendarZoomControl";
import { useCalendarZoom } from "@/hooks/useCalendarZoom";
import WorkspaceUtilities from '@/components/WorkspaceUtilities';
import CalendarPdfExportButton, { restoreCalendarPdfChoice, type CalendarPdfChoice } from '@/components/CalendarPdfExportButton';
import { useMachineCalendar } from "@/hooks/useMachineCalendar";
import MachineCloneEditor from "@/components/MachineCloneEditor";
import { machineCloneDraft, type MachineCloneDraft } from "@/lib/machineClone";
import { useMachineAlerts } from "@/context/MachineAlertsProvider";
import { machineOperationsByOrder, machinePlanKeys, machineStatus, machineTaskFromDragId, type MachineCalendarTask, type MachineOrder } from "@/lib/machineCalendar";
import type { CalendarPdfWeekendMode } from "@/lib/calendarPdf";
import {
  autoPopulateCalendarWeek,
  autoPopulateWeekLabel,
} from "@/lib/calendarAutoPopulate";
import { markOrderAsLivrata, syncOrderDeliveryToCalendarDay } from "@/lib/ibeeIdRules";
import {
  addDays,
  CALENDAR_MIN_SLOTS,
  CALENDAR_MIN_SLOTS_MULTI,
  dayKeyDiff,
  formatWeekRange,
  getCalendarColor,
  getWeekDays,
  getWeekdaysOnly,
  getWeekendDays,
  newCalendarGroupId,
  slotsForDay,
  slotRowHasNotes,
  startOfWeekMonday,
  toLocalDateStr,
  CALENDAR_COLOR_LEGEND,
  normalizeColorId,
  CALENDAR_SHELF_DAY,
  CALENDAR_SHELF_LABEL,
  calendarEntriesLoadFilter,
  calendarSlotUpdatesAfterRemoval,
  firstFreeSlot,
  isShelfDay,
  type CalendarEntry,
} from "@/lib/calendarWeek";

const OrdersWorkspace = dynamic(() => import("@/components/OrdersWorkspace"), { loading: () => <p className="p-3 text-xs text-slate-500">Se încarcă lista de comenzi…</p> });

type TooltipState = {
  visible: boolean;
  x: number;
  y: number;
  ibee?: string;
  client?: string;
  titlu?: string;
  colorLabel?: string;
  articole: string[];
  observatii: string;
};

const emptyTip: TooltipState = {
  visible: false,
  x: 0,
  y: 0,
  articole: [],
  observatii: "",
  colorLabel: "",
};

function entryPayload(
  entry: CalendarEntry,
  day: string,
  slot: number,
  userId?: string,
  extras?: { group_id?: string; pinned?: boolean; done?: boolean }
) {
  return {
    day,
    slot,
    text: entry.text || "",
    notes: entry.notes || "",
    color: entry.color || "",
    comanda: entry.comanda || entry.expand?.comanda?.id || null,
    pinned: extras?.pinned ?? !!entry.pinned,
    done: extras?.done ?? !!entry.done,
    group_id: extras?.group_id ?? entry.group_id ?? "",
    created_by: userId || undefined,
  };
}

export default function CalendarPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { can, loading: permLoading, homePage } = usePermissions();
  const calendarPerm = can("calendar");
  const isReadOnly = calendarPerm === "view";
  const ordersSplitEnabled = useAppFeature("calendarOrdersSplit");
  const zoomEnabled = useAppFeature("calendarZoom");
  const [calendarZoom, setCalendarZoom] = useCalendarZoom(user?.id);
  const machineCalendar = useMachineCalendar(!permLoading && calendarPerm !== "none", user?.id, !permLoading && calendarPerm === 'edit');
  const machineAlerts = useMachineAlerts();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const calendarScrollRef = React.useRef<HTMLDivElement>(null);
  const scrollCalendarFromToolbar = (event: React.WheelEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-calendar-scrollable], [role="dialog"], input, textarea, select')) return;
    const calendar = calendarScrollRef.current;
    if (!calendar) return;
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? calendar.clientHeight : 1;
    calendar.scrollTop += event.deltaY * factor;
    calendar.scrollLeft += event.deltaX * factor;
  };
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [detached, setDetached] = useState(false);
  const [windowMessage, setWindowMessage] = useState('');
  const [operationEditing, setOperationEditing] = useState<{ tasks: MachineCalendarTask[]; anchor: OperationAnchor; target?: string } | null>(null);
  const openOperationEditor = (tasks: MachineCalendarTask[], anchor: HTMLElement, target?: string) => {
    if (calendarPerm !== 'edit' || (!tasks.length && !target) || machineCalendar.busy) return;
    const rect = anchor.getBoundingClientRect();
    setOperationEditing({ tasks, anchor: { left: rect.left, bottom: rect.bottom }, target });
  };
  const editingOperations = operationEditing?.tasks.flatMap(source => {
    const order = machineCalendar.orders.find(item => item.id === source.order.id);
    const machine = machineCalendar.machines.find(item => item.id === source.machine.id);
    const plan = order?.planificare_resurse?.[source.key];
    return order && machine && plan ? [{ order, machine, key: source.key, plan }] : [];
  }) || [];
  const nativeTransferBusy = React.useRef(false);
  const loadVersion = React.useRef(0);
  const invalidateEntryLoads = useCallback(() => { loadVersion.current++; }, []);
  const notifyCalendarRef = React.useRef<() => void>(() => {});
  const latestCalendarReload = React.useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    const view = calendarWindowView(window.location.search);
    let canceled = false;
    queueMicrotask(() => {
      if (canceled) return;
      setDetached(view.detached);
      if (view.detached) setSidebarOpen(false);
      if (view.week) setWeekStart(view.week);
    });
    return () => { canceled = true; };
  }, []);
  useEffect(() => {
    if (!detached) return;
    const url = new URL(window.location.href);
    url.searchParams.set('week', toLocalDateStr(weekStart));
    url.searchParams.set('detached', '1');
    window.history.replaceState(window.history.state, '', url);
    const title = document.title;
    document.title = `Calendar · ${formatWeekRange(weekStart)}`;
    return () => { document.title = title; };
  }, [detached, weekStart]);
  const openDetachedWeek = (week: Date) => {
    if (!detachEnabled) return;
    const popup = window.open(calendarWindowUrl(week), '_blank', 'popup,width=1440,height=900,resizable=yes,scrollbars=yes');
    if (popup) { popup.opener = null; setWindowMessage('Fereastra a fost deschisă. O poți muta pe celălalt monitor.'); }
    else setWindowMessage('Browserul a blocat fereastra. Permite ferestrele pop-up pentru această aplicație și încearcă din nou.');
  };
  /** off = 1 săptămână; past = anterioară+curentă; future = curentă+următoare */
  const [multiMode, setMultiMode] = useState<"off" | "past" | "future">("off");
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<{
    dayKey: string;
    dayLabel: string;
    slot: number;
    entry: CalendarEntry | null;
  } | null>(null);
  const [ctrlDown, setCtrlDown] = useState(false);
  const articlePreviewEnabled=useAppFeature('orderArticlePreview');
  const detachEnabled=useAppFeature('calendarDetach');
  const operationEditingEnabled=useAppFeature('calendarOperationEditing');
  const [shiftDown, setShiftDown] = useState(false);
  const [machineClone, setMachineClone] = useState<MachineCloneDraft | null>(null);
  const [draggingEntry, setDraggingEntry] = useState<CalendarEntry | null>(null);
  const [draggingMachineTask, setDraggingMachineTask] = useState<MachineCalendarTask | null>(null);
  const [draggingSearchOrder, setDraggingSearchOrder] = useState<MachineOrder | null>(null);
  const [dndBusy, setDndBusy] = useState(false);
  const [tip, setTip] = useState<TooltipState>(emptyTip);
  const [hoverGroupId, setHoverGroupId] = useState<string | null>(null);
  const [forceRefreshingId, setForceRefreshingId] = useState<string | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoMsg, setAutoMsg] = useState("");
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number; task?: MachineCalendarTask; openDetails?: () => void } | null>(null);
  /** per week Monday key: true/false = forțat; lipsă = auto (deschis dacă există entry pe weekend) */
  const [weekendOpenByWeek, setWeekendOpenByWeek] = useState<Record<string, boolean>>({});
  /** Coloana „În așteptare” — expandată la hover sau blocată manual. */
  const [shelfHover, setShelfHover] = useState(false);
  const [shelfLocked, setShelfLocked] = useState(false);
  const [shelfWidth, setShelfWidth] = useState(208);
  const [pdfRangeOpen, setPdfRangeOpen] = useState(false);
  const [pdfFrom, setPdfFrom] = useState("");
  const [pdfTo, setPdfTo] = useState("");
  const [pdfFormat, setPdfFormat] = useState<"a4" | "a3">("a4");
  const [pdfWeekendMode, setPdfWeekendMode] = useState<CalendarPdfWeekendMode>("always");
  const [pdfShelf, setPdfShelf] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfChoice, setPdfChoice] = useState<CalendarPdfChoice>({ kind: 'week', format: 'a4' });
  useEffect(() => {
    let choice: CalendarPdfChoice = { kind: 'week', format: 'a4' };
    try { if (user?.id) choice = restoreCalendarPdfChoice(JSON.parse(localStorage.getItem(`calendar-pdf-choice-v1-${user.id}`) || 'null')); } catch { /* Keep A4 if the saved preference is invalid. */ }
    setPdfChoice(choice);
  }, [user?.id]);
  const rememberPdfChoice = (choice: CalendarPdfChoice) => {
    setPdfChoice(choice);
    try { if (user?.id) localStorage.setItem(`calendar-pdf-choice-v1-${user.id}`, JSON.stringify(choice)); } catch { /* The download remains available without browser storage. */ }
  };
  const shelfResizeRef = React.useRef<{ startX: number; startW: number } | null>(null);
  const tipCacheRef = React.useRef<
    Record<string, { articole: string[]; observatii: string; ibee?: string; client?: string; titlu?: string }>
  >({});
  const shiftDownRef = React.useRef(false);
  const machineDragRef = React.useRef<{
    id: string;
    task?: MachineCalendarTask;
    searchOrder?: MachineOrder;
    entry?: CalendarEntry;
    clone: boolean;
  } | null>(null);

  const [mobileViewport, setMobileViewport] = useState({ narrow: false, portrait: false });
  const [mobileMode, setMobileMode] = useState<"day" | "week">("day");
  const [mobileDayIndex, setMobileDayIndex] = useState(() => (new Date().getDay() + 6) % 7);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const update = () => setMobileViewport({narrow: query.matches, portrait: window.innerHeight >= window.innerWidth});
    update(); window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const mobileDayView = mobileViewport.narrow && mobileViewport.portrait && mobileMode === "day";
  const sensors = useSensors(
    useSensor(MouseSensor, {activationConstraint: {distance: 8}}),
    useSensor(TouchSensor, {activationConstraint: {delay: 250, tolerance: 8}})
  );

  const visibleWeekStarts = useMemo(() => {
    if (multiMode === "past") return [addDays(weekStart, -7), weekStart];
    if (multiMode === "future") return [weekStart, addDays(weekStart, 7)];
    return [weekStart];
  }, [weekStart, multiMode]);

  const isMulti = multiMode !== "off";

  const visibleWeeks = useMemo(
    () =>
      visibleWeekStarts.map((ws) => ({
        start: ws,
        days: getWeekDays(ws),
        label: formatWeekRange(ws),
      })),
    [visibleWeekStarts]
  );

  const rangeKeys = useMemo(() => {
    const keys: string[] = [];
    for (const w of visibleWeeks) {
      for (const d of w.days) keys.push(d.key);
    }
    return keys;
  }, [visibleWeeks]);

  const rangeLabel = useMemo(() => {
    if (!isMulti) return formatWeekRange(weekStart);
    const first = visibleWeeks[0]?.days[0];
    const last = visibleWeeks[visibleWeeks.length - 1]?.days[6];
    if (!first || !last) return formatWeekRange(weekStart);
    const a = first.date.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
    const b = last.date.toLocaleDateString("ro-RO", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return `${a} – ${b} (2 săpt.)`;
  }, [isMulti, weekStart, visibleWeeks]);

  useEffect(() => {
    if (permLoading) return;
    if (calendarPerm === "none") router.replace(homePage || "/comenzi");
  }, [permLoading, calendarPerm, homePage, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") setCtrlDown(true);
      if (e.key === "Shift") {
        setShiftDown(true);
        shiftDownRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") {
        setCtrlDown(false);
        setTip(emptyTip);
      }
      if (e.key === "Shift") {
        setShiftDown(false);
        shiftDownRef.current = false;
      }
    };
    const onBlur = () => {
      setCtrlDown(false);
      setShiftDown(false);
      shiftDownRef.current = false;
      setTip(emptyTip);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const loadEntries = useCallback(async () => {
    if (!user?.id || calendarPerm === "none") return;
    if (!rangeKeys.length) return;
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError("");
    try {
      const from = rangeKeys[0];
      const to = rangeKeys[rangeKeys.length - 1];
      const list = await pb.collection("calendar_entries").getFullList({
        filter: calendarEntriesLoadFilter(from, to),
        sort: "day,slot",
        expand: "comanda",
        requestKey: null,
      });
      if (version !== loadVersion.current) return;
      setEntries(
        (list as any[]).map((r) => ({
          id: r.id,
          day: r.day,
          slot: Number(r.slot) || 0,
          comanda: typeof r.comanda === "string" ? r.comanda : r.comanda || undefined,
          text: r.text || "",
          notes: r.notes || "",
          color: r.color || "",
          pinned: !!r.pinned,
          done: !!r.done,
          group_id: r.group_id || "",
          expand: r.expand,
        }))
      );
      notifyCalendarRef.current();
    } catch (e: any) {
      if (version !== loadVersion.current) return;
      setEntries([]);
      const msg = String(e?.message || e || "");
      if (msg.toLowerCase().includes("missing collection") || e?.status === 404) {
        setLoadError(
          'Colecția PocketBase "calendar_entries" lipsește. Adaugă migrarea / creează colecția pe server, apoi reîncarcă.'
        );
      } else {
        setLoadError(msg || "Eroare la încărcarea calendarului");
      }
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [rangeKeys, calendarPerm, user?.id]);

  /** Refresh fără spinner; păstrează datele afișate dacă rețeaua e indisponibilă. */
  const reloadEntriesSilent = useCallback(async () => {
    if (!user?.id || calendarPerm === "none") return;
    if (!rangeKeys.length) return;
    const version = ++loadVersion.current;
    try {
      const from = rangeKeys[0];
      const to = rangeKeys[rangeKeys.length - 1];
      const list = await pb.collection("calendar_entries").getFullList({
        filter: calendarEntriesLoadFilter(from, to),
        sort: "day,slot",
        expand: "comanda",
        requestKey: null,
      });
      if (version !== loadVersion.current) return;
      setEntries(
        (list as any[]).map((r) => ({
          id: r.id,
          day: r.day,
          slot: Number(r.slot) || 0,
          comanda: typeof r.comanda === "string" ? r.comanda : r.comanda || undefined,
          text: r.text || "",
          notes: r.notes || "",
          color: r.color || "",
          pinned: !!r.pinned,
          done: !!r.done,
          group_id: r.group_id || "",
          expand: r.expand,
        }))
      );
      setLoadError('');
    } catch (e: any) {
      console.error("[calendar] reloadEntriesSilent failed:", e);
      if (version === loadVersion.current) setLoadError(`Calendarul nu s-a putut actualiza. ${String(e?.message || '')}`);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [rangeKeys, calendarPerm, user?.id]);

  const notifyCalendarChange = useCalendarWindowSync(!permLoading && calendarPerm !== 'none', user?.id, reloadEntriesSilent);
  useEffect(() => { latestCalendarReload.current = reloadEntriesSilent; }, [reloadEntriesSilent]);
  useEffect(() => { notifyCalendarRef.current = notifyCalendarChange; }, [notifyCalendarChange]);
  const handleWindowDrop = async (payload: CalendarWindowDrag, day: string, slot: number, clone: boolean) => {
    if (isReadOnly || calendarPerm === 'none' || permLoading || dndBusy || autoBusy || nativeTransferBusy.current || !user?.id || !rangeKeys.includes(day) && !isShelfDay(day)) return;
    nativeTransferBusy.current = true; setDndBusy(true); setWindowMessage(''); setTip(emptyTip);
    try {
      const transferOrderId = (await pb.collection('calendar_entries').getOne(payload.entryId)).comanda;
      const save = () => transferCalendarEntry({ payload, day, slot, clone, userId: user.id, canEdit: !isReadOnly });
      const result = typeof navigator.locks?.request === 'function' ? await navigator.locks.request('production-calendar-transfer', save) : await save();
      if (result.changed) await reportCalendarProductionStatus(transferOrderId);
      setWindowMessage(result.warning || `Cartonaș ${result.cloned ? 'clonat' : 'mutat'} în ${isShelfDay(result.day) ? 'Așteptare' : result.day}, slot ${result.slot + 1}.${result.slot !== slot ? ' Slotul ales era ocupat; am folosit următorul slot liber.' : ''}`);
    } catch (error) { setWindowMessage(error instanceof Error ? error.message : 'Transferul nu a putut fi confirmat. Reîncarcă și verifică poziția cartonașului.'); }
    finally {
      notifyCalendarChange(); await latestCalendarReload.current(); nativeTransferBusy.current = false; setDndBusy(false);
    }
  };

  const forceRefreshSlot = async (entry: CalendarEntry) => {
    if (isReadOnly || dndBusy) return;
    if (!entry?.id) return;
    setForceRefreshingId(entry.id);
    try {
      setTip(emptyTip);
      await reloadEntriesSilent();
    } finally {
      setForceRefreshingId(null);
    }
  };

  useEffect(() => {
    void loadEntries();
    return invalidateEntryLoads;
  }, [loadEntries, invalidateEntryLoads]);

  const entriesByDay = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    for (const k of rangeKeys) map[k] = [];
    map[CALENDAR_SHELF_DAY] = [];
    for (const e of entries) {
      if (isShelfDay(e.day)) {
        map[CALENDAR_SHELF_DAY].push(e);
      } else if (map[e.day]) {
        map[e.day].push(e);
      }
    }
    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => a.slot - b.slot);
    }
    return map;
  }, [entries, rangeKeys]);

  const shelfEntryCount = entriesByDay[CALENDAR_SHELF_DAY]?.length ?? 0;
  const entryPositions = useMemo(() => {
    const map = new Map<string, CalendarEntry>();
    for (const entry of entries) { const key = `${entry.day}:${entry.slot}`; if (!map.has(key)) map.set(key, entry); }
    return map;
  }, [entries]);
  const operationsByOrder = useMemo(() => {
    const visible = entries.flatMap(entry => {
      const id = entry.comanda || entry.expand?.comanda?.id;
      return id ? [{ id, expanded: entry.expand?.comanda as MachineOrder | undefined }] : [];
    });
    return machineOperationsByOrder(machineCalendar.orders, machineCalendar.machines, visible);
  }, [entries, machineCalendar.orders, machineCalendar.machines]);
  const productionByOrder = useMemo(() => new Map([...operationsByOrder].map(([id, tasks]) => [id, tasks.map(task => ({ machine: task.machine.nume, key: task.key, plan: task.plan }))])), [operationsByOrder]);
  const operationsForEntry = (entry: CalendarEntry | null): MachineCalendarTask[] => operationsByOrder.get(entry?.comanda || entry?.expand?.comanda?.id || '') || [];
  const productionForEntry = (entry: CalendarEntry | null): OrderMachineProgress[] => productionByOrder.get(entry?.comanda || entry?.expand?.comanda?.id || '') || [];
  const contextOperations = contextMenu ? contextMenu.task ? [contextMenu.task] : operationsForEntry(entries.find(entry => (entry.comanda || entry.expand?.comanda?.id) === contextMenu.id) || null) : [];
  const shelfOpen = shelfLocked || shelfHover;

  useEffect(() => {
    try {
      setShelfLocked(window.localStorage.getItem("calendar_shelf_locked") === "1");
      const w = Number(window.localStorage.getItem("calendar_shelf_width"));
      if (Number.isFinite(w) && w >= 160 && w <= 520) setShelfWidth(w);
    } catch {
      /* ignore */
    }
  }, []);

  const persistShelfLocked = (locked: boolean) => {
    setShelfLocked(locked);
    try {
      window.localStorage.setItem("calendar_shelf_locked", locked ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const persistShelfWidth = (w: number) => {
    const clamped = Math.max(160, Math.min(520, Math.round(w)));
    setShelfWidth(clamped);
    try {
      window.localStorage.setItem("calendar_shelf_width", String(clamped));
    } catch {
      /* ignore */
    }
  };

  const onShelfResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    persistShelfLocked(true);
    shelfResizeRef.current = { startX: e.clientX, startW: shelfWidth };
    let lastW = shelfWidth;
    const onMove = (ev: MouseEvent) => {
      const start = shelfResizeRef.current;
      if (!start) return;
      lastW = Math.max(160, Math.min(520, Math.round(start.startW + (ev.clientX - start.startX))));
      setShelfWidth(lastW);
    };
    const onUp = () => {
      shelfResizeRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      persistShelfWidth(lastW);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const mapPbCalendarRows = (list: any[]): CalendarEntry[] =>
    list.map((r) => ({
      id: r.id,
      day: r.day,
      slot: Number(r.slot) || 0,
      comanda: typeof r.comanda === "string" ? r.comanda : r.comanda || undefined,
      text: r.text || "",
      notes: r.notes || "",
      color: r.color || "",
      pinned: !!r.pinned,
      done: !!r.done,
      group_id: r.group_id || "",
      expand: r.expand,
    }));

  const currentPdfWeekend = () => {
    const weekId = toLocalDateStr(weekStart);
    const weekendDays = getWeekendDays(getWeekDays(weekStart));
    const weekendEntryCount = weekendDays.reduce(
      (n, d) => n + (entriesByDay[d.key]?.length || 0),
      0
    );
    return weekId in weekendOpenByWeek ? weekendOpenByWeek[weekId] : weekendEntryCount > 0;
  };

  const exportCurrentWeekPdf = async (format: "a4" | "a3") => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const { exportCalendarWeekPdf } = await import("@/lib/calendarPdf");
      await exportCalendarWeekPdf({
        weekStart,
        entriesByDay,
        format,
        includeWeekend: currentPdfWeekend(),
        includeShelf: true,
        shelfEntries: entriesByDay[CALENDAR_SHELF_DAY] || [],
      });
      rememberPdfChoice({ ...pdfChoice, kind: 'week', format });
    } catch (error) { alert(error instanceof Error ? error.message : 'Eroare la exportul PDF'); }
    finally { setPdfBusy(false); }
  };

  const openPdfRangeDialog = (format: "a4" | "a3") => {
    setPdfFormat(format);
    setPdfFrom(toLocalDateStr(weekStart));
    setPdfTo(toLocalDateStr(addDays(weekStart, 6)));
    setPdfWeekendMode(pdfChoice.weekendMode ?? (currentPdfWeekend() ? "always" : "never"));
    setPdfShelf(pdfChoice.includeShelf ?? true);
    setPdfRangeOpen(true);
  };

  const runPdfRangeExport = async () => {
    if (!pdfFrom || !pdfTo) return;
    const fromDate = new Date(pdfFrom + "T12:00:00");
    const toDate = new Date(pdfTo + "T12:00:00");
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      alert("Interval invalid.");
      return;
    }
    if (toDate < fromDate) {
      alert("Data de sfârșit trebuie să fie după data de început.");
      return;
    }
    let ws = startOfWeekMonday(fromDate);
    const last = startOfWeekMonday(toDate);
    const weekStarts: Date[] = [];
    while (ws.getTime() <= last.getTime() && weekStarts.length < 26) {
      weekStarts.push(new Date(ws));
      ws = addDays(ws, 7);
    }
    if (!weekStarts.length) return;

    const fromKey = toLocalDateStr(weekStarts[0]);
    const toKey = toLocalDateStr(addDays(weekStarts[weekStarts.length - 1], 6));
    setPdfBusy(true);
    try {
      const list = await pb.collection("calendar_entries").getFullList({
        filter: calendarEntriesLoadFilter(fromKey, toKey),
        sort: "day,slot",
        expand: "comanda",
        requestKey: null,
      });
      const mapped = mapPbCalendarRows(list as any[]);
      const byDay: Record<string, CalendarEntry[]> = {};
      const shelf: CalendarEntry[] = [];
      for (const e of mapped) {
        if (isShelfDay(e.day)) shelf.push(e);
        else {
          if (!byDay[e.day]) byDay[e.day] = [];
          byDay[e.day].push(e);
        }
      }
      const { exportCalendarRangePdf } = await import("@/lib/calendarPdf");
      await exportCalendarRangePdf({
        weekStarts,
        entriesByDay: byDay,
        format: pdfFormat,
        weekendMode: pdfWeekendMode,
        includeShelf: pdfShelf,
        shelfEntries: shelf,
      });
      rememberPdfChoice({ kind: 'range', format: pdfFormat, weekendMode: pdfWeekendMode, includeShelf: pdfShelf });
      setPdfRangeOpen(false);
    } catch (e: any) {
      alert(e?.message || "Eroare la exportul PDF");
    } finally {
      setPdfBusy(false);
    }
  };

  const entryAt = (dayKey: string, slot: number) =>
    entryPositions.get(`${dayKey}:${slot}`) || null;

  const openCell = (dayKey: string, dayLabel: string, slot: number) => {
    setEditor({
      dayKey,
      dayLabel,
      slot,
      entry: entryAt(dayKey, slot),
    });
  };

  const saveCell = async (payload: {
    comanda?: string | null;
    text?: string;
    notes?: string;
    color?: string;
    done?: boolean;
  }) => {
    if (!editor || isReadOnly) return;
    const { dayKey, slot, entry } = editor;
    const body: Record<string, any> = {
      day: dayKey,
      slot,
      notes: payload.notes ?? "",
      color: payload.color ?? "",
      text: payload.text ?? "",
      comanda: payload.comanda || "",
      done: !!payload.done,
      pinned: !!entry?.pinned,
      group_id: entry?.group_id || "",
      created_by: user?.id || undefined,
    };
    if (!payload.comanda) {
      body.comanda = null;
    }

    if (entry?.id) {
      await pb.collection("calendar_entries").update(entry.id, body);
    } else {
      const existing = entryAt(dayKey, slot);
      if (existing?.id) {
        await pb.collection("calendar_entries").update(existing.id, body);
      } else {
        await pb.collection("calendar_entries").create(body);
      }
    }

    if (payload.comanda && (!entry?.id || entry.comanda !== payload.comanda)) await reportCalendarProductionStatus(payload.comanda);

    // Bifă livrat în editor → status comandă = livrată
    if (payload.done && !entry?.done) {
      const orderId = payload.comanda || entry?.comanda || entry?.expand?.comanda?.id;
      try {
        await markOrderAsLivrata(orderId);
      } catch (e: any) {
        console.error("[calendar] markOrderAsLivrata", e);
        alert(
          e?.message ||
            "Celula a fost marcată livrat, dar statusul comenzii nu a putut fi actualizat."
        );
      }
    }

    await loadEntries();
  };

  const deleteCell = async () => {
    if (!editor?.entry?.id || isReadOnly) return;
    const removed = editor.entry;
    await pb.collection("calendar_entries").delete(removed.id);
    try {
      await closeCalendarSlotGap(removed);
    } catch {
      alert('Cartonașul a fost scos din calendar, dar comenzile de dedesubt nu au putut fi urcate complet. Verifică ordinea din ziua respectivă.');
    } finally {
      await loadEntries();
    }
  };

  const handleAutoPopulate = async () => {
    if (isReadOnly || autoBusy) return;
    const label = autoPopulateWeekLabel(weekStart);
    const ok = window.confirm(
      `Auto populează calendarul pentru săptămâna ${label}?\n\n` +
        `Se adaugă comenzile cu deadline FIX în această săptămână, ` +
        `excluzând statusurile: Livrată, On hold, Necesar cotație, Anulată.\n` +
        `Comenzile deja prezente în săptămână sunt sărite.`
    );
    if (!ok) return;

    setAutoBusy(true);
    setAutoMsg("");
    try {
      const result = await autoPopulateCalendarWeek({
        weekStart,
        existingEntries: entries,
        userId: user?.id,
      });
      await loadEntries();
      if (result.added === 0) {
        setAutoMsg(
          `Nicio comandă nouă de adăugat pentru ${label}` +
            (result.skippedExisting
              ? ` (${result.skippedExisting} deja în calendar).`
              : ".")
        );
      } else {
        setAutoMsg(
          `Adăugate ${result.added} comenzi în ${label}` +
            (result.skippedExisting ? ` · ${result.skippedExisting} sărite (deja există)` : "")
        );
      }
    } catch (e: any) {
      setAutoMsg(e?.message || "Eroare la auto-populare");
    } finally {
      setAutoBusy(false);
    }
  };

  const closeCalendarSlotGap = async (removed: CalendarEntry) => {
    const remaining = await pb.collection('calendar_entries').getFullList({
      filter: `day="${escapePbFilter(removed.day)}" && group_id !~ "machine-task:"`,
      fields: 'id,day,slot', requestKey: null,
    });
    // De sus în jos, ca fiecare actualizare să ocupe un slot deja eliberat.
    for (const update of calendarSlotUpdatesAfterRemoval(removed, remaining as unknown as CalendarEntry[])) {
      await pb.collection("calendar_entries").update(update.id, { slot: update.slot });
    }
  };

  /** Mută o înregistrare pe (day, slot), cu swap dacă e ocupat. */
  const moveEntryToSlot = async (entry: CalendarEntry, day: string, slot: number) => {
    if (entry.day === day && entry.slot === slot) return;
    const occupant = entries.find((e) => e.day === day && e.slot === slot && e.id !== entry.id);
    if (!occupant) {
      await pb.collection("calendar_entries").update(entry.id, { day, slot });
      return;
    }
    const tempSlot = 9000 + Math.floor(Math.random() * 1000);
    await pb.collection("calendar_entries").update(occupant.id, { day: entry.day, slot: tempSlot });
    await pb.collection("calendar_entries").update(entry.id, { day, slot });
    await pb.collection("calendar_entries").update(occupant.id, {
      day: entry.day,
      slot: entry.slot,
    });
  };

  const toggleDone = async (entry: CalendarEntry) => {
    if (isReadOnly || dndBusy) return;
    setDndBusy(true);
    const nextDone = !entry.done;
    try {
      await pb.collection("calendar_entries").update(entry.id, {
        done: nextDone,
      });

      // Bifă livrat pe slot → status comandă = livrată (nu se reversează la debifare)
      if (nextDone) {
        const orderId = entry.comanda || entry.expand?.comanda?.id;
        try {
          await markOrderAsLivrata(orderId);
        } catch (e: any) {
          console.error("[calendar] markOrderAsLivrata", e);
          alert(
            e?.message ||
              "Celula a fost marcată livrat, dar statusul comenzii nu a putut fi actualizat."
          );
        }
      }

      await loadEntries();
    } catch (e: any) {
      alert(
        e?.message ||
          'Eroare la bifare. Verifică dacă există câmpul "done" (bool) pe calendar_entries în PocketBase.'
      );
    } finally {
      setDndBusy(false);
    }
  };

  const handleSyncDelivery = async (entry: CalendarEntry) => {
    if (isReadOnly || dndBusy) return;
    const orderId = entry.comanda || entry.expand?.comanda?.id;
    if (!orderId || !entry.day || entry.day === "0000-00-00") return;
    const ok = window.confirm(
      `Setezi termenul de livrare pe ${entry.day} (FIX) pentru comanda #${entry.expand?.comanda?.ibee_id || "—"}?`
    );
    if (!ok) return;
    setDndBusy(true);
    try {
      const changed = await syncOrderDeliveryToCalendarDay(orderId, entry.day);
      if (!changed) {
        alert("Termenul este deja sincronizat cu data din calendar.");
      }
    } catch (e: any) {
      alert(e?.message || "Eroare la sincronizarea termenului de livrare.");
    } finally {
      setDndBusy(false);
    }
  };

  const togglePin = async (entry: CalendarEntry) => {
    if (isReadOnly || dndBusy) return;
    setDndBusy(true);
    try {
      const nextPinned = !entry.pinned;
      const groupMembers = entry.group_id
        ? entries.filter((e) => e.group_id && e.group_id === entry.group_id)
        : [entry];
      const groupIdSet = new Set(groupMembers.map((m) => m.id));

      if (!nextPinned) {
        // Unpin: doar scoate flag-ul, lasă pozițiile (nu deranjează celelalte rânduri pinuite)
        for (const m of groupMembers) {
          try {
            await pb.collection("calendar_entries").update(m.id, { pinned: false });
          } catch {
            /* ignore */
          }
        }
        await loadEntries();
        return;
      }

      // Pin: alege următorul rând liber sus, FĂRĂ să muti grupurile deja pinuite
      const otherPinnedSlots = new Set(
        entries.filter((e) => e.pinned && !groupIdSet.has(e.id)).map((e) => e.slot)
      );
      let targetSlot = 0;
      while (otherPinnedSlots.has(targetSlot)) targetSlot++;

      // Parcare temporară (evită conflicte de slot unic pe zi)
      for (let i = 0; i < groupMembers.length; i++) {
        await pb.collection("calendar_entries").update(groupMembers[i].id, {
          slot: 9200 + i,
          pinned: true,
        });
      }

      for (const m of groupMembers) {
        const occupants = await pb.collection("calendar_entries").getFullList({
          filter: `day="${m.day}" && slot=${targetSlot} && group_id !~ "machine-task:"`,
          requestKey: null,
        });
        const occupant = (occupants as any[]).find((o) => !groupIdSet.has(o.id));

        if (occupant) {
          // Nu mutăm alte grupuri pinuite de pe rândul lor — pe targetSlot liber de pinned
          // doar împingem conținut ne-pinuit (sau stray) mai jos
          const dayRows = await pb.collection("calendar_entries").getFullList({
            filter: `day="${m.day}" && group_id !~ "machine-task:"`,
            fields: "id,slot,pinned",
            requestKey: null,
          });
          const used = new Set((dayRows as any[]).map((x) => Number(x.slot)));
          let free = 0;
          while (
            used.has(free) ||
            free === targetSlot ||
            otherPinnedSlots.has(free)
          ) {
            free++;
          }
          await pb.collection("calendar_entries").update(occupant.id, { slot: free });
        }

        await pb.collection("calendar_entries").update(m.id, {
          day: m.day,
          slot: targetSlot,
          pinned: true,
        });
      }

      await loadEntries();
    } catch (e: any) {
      alert(e?.message || "Eroare la pin");
      await loadEntries();
    } finally {
      setDndBusy(false);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    // Read the snapshot before clearing visual drag state. React state and the
    // live draggable registration can already be empty after a drawer switches.
    const captured = machineDragRef.current?.id === String(event.active.id) ? machineDragRef.current : null;
    machineDragRef.current = null;
    setDraggingEntry(null);
    setDraggingMachineTask(null);
    setDraggingSearchOrder(null);
    const sourceMachine = event.active.data.current?.machineBarId as string | undefined;
    if (sourceMachine) {
      const targetMachine = event.over?.data.current?.machineBarId as string | undefined;
      if (targetMachine && !dndBusy && !machineCalendar.busy) machineCalendar.reorderMachines(sourceMachine, targetMachine);
      return;
    }
    if (isReadOnly || dndBusy || machineCalendar.busy) return;
    const { active, over } = event;
    if (!over) return;

    const machineDrop = over.data.current as MachineCalendarDrop | undefined;
    // Hovering a different machine replaces the source drawer and may unmount
    // its draggable card. Keep the operation captured at drag start available.
    const machineTask = (active.data.current?.machineTask || captured?.task
      || machineTaskFromDragId(String(active.id), machineCalendar.orders, machineCalendar.machines)) as MachineCalendarTask | undefined;
    const searchOrder = (active.data.current?.machineSearchOrder || captured?.searchOrder) as MachineOrder | undefined;
    const dayDrop = over.data.current?.calendarDayDrop
      ? over.data.current as { dayKey: string; dayLabel: string } : undefined;
    if (machineDrop?.machineCalendarDrop) {
      const cloneHeld = machineTask && (shiftDownRef.current || captured?.clone || !!(event.activatorEvent && "shiftKey" in event.activatorEvent && event.activatorEvent.shiftKey));
      if (cloneHeld) {
        try {
          const target = machineCalendar.machines.find((machine) => machine.id === machineDrop.machineId);
          if (!target) throw new Error("Utilajul destinație nu mai este disponibil.");
          setMachineClone(machineCloneDraft(machineTask, target, machineDrop.day));
        } catch (err) { alert(err instanceof Error ? err.message : "Clonarea nu a putut fi pregătită."); }
        return;
      }
      const entry = (active.data.current?.entry || captured?.entry) as CalendarEntry | undefined;
      const orderId = machineTask?.order.id || searchOrder?.id || entry?.comanda;
      if (!orderId) { alert(String(active.id).startsWith("machine-task:")
        ? "Lucrarea sursă nu mai este disponibilă. Reîncarcă utilajele și reîncearcă tragerea."
        : "Acest cartonaș nu este legat de o comandă. Pentru o lucrare nouă, folosește «Task fără comandă»."); return; }
      try {
        await machineCalendar.schedule(orderId, machineDrop.machineId, machineDrop.day,
          machineTask?.machine.id === machineDrop.machineId ? machineTask.key : undefined);
      } catch (err) { alert(err instanceof Error ? err.message : "Planificarea utilajului a eșuat."); }
      return;
    }
    if (String(active.id).startsWith('calendar-order:') && searchOrder) {
      const destination = dayDrop ? { dayKey: dayDrop.dayKey, slot: 0 } : parseCellDropId(String(over.id));
      if (!destination || (!rangeKeys.includes(destination.dayKey) && !isShelfDay(destination.dayKey))) return;
      setDndBusy(true);
      try {
        const saved = await placeCalendarOrder({ orderId: searchOrder.id, day: destination.dayKey, slot: destination.slot, userId: user?.id || '', canEdit: !isReadOnly, requestId: crypto.randomUUID().replaceAll('-', '').slice(0, 15) });
        await loadEntries();
        if (dayDrop) setEditor({ dayKey: saved.day, dayLabel: dayDrop.dayLabel, slot: Number(saved.slot), entry: { ...saved, day: saved.day, slot: Number(saved.slot), expand: { comanda: searchOrder } } });
      } catch (error) { alert(error instanceof Error ? error.message : 'Programarea comenzii a eșuat.'); }
      finally { setDndBusy(false); }
      return;
    }
    // Operațiile utilajelor se replasează în sertare sau în calendarul dedicat.
    if (machineTask || searchOrder) return;

    // A header always targets a free position, never swaps or replaces a card.
    if (dayDrop) {
      const source = (active.data.current?.entry || captured?.entry) as CalendarEntry | undefined;
      if (!source?.id || !rangeKeys.includes(dayDrop.dayKey)) return;
      const clone = !isShelfDay(source.day) && (shiftDownRef.current || captured?.clone || !!(event.activatorEvent && 'shiftKey' in event.activatorEvent && event.activatorEvent.shiftKey));
      setDndBusy(true);
      try {
        const rows = await pb.collection('calendar_entries').getFullList({ filter: `day="${escapePbFilter(dayDrop.dayKey)}" && group_id !~ "machine-task:"`, fields: 'id,slot', requestKey: null });
        const occupied = new Set(rows.filter(row => clone || row.id !== source.id).map(row => Number(row.slot)));
        let slot = 0; while (occupied.has(slot) && slot <= 10000) slot++;
        if (slot > 10000) throw new Error('Nu mai există un slot liber în această zi.');
        const saved = clone
          ? await pb.collection('calendar_entries').create(entryPayload(source, dayDrop.dayKey, slot, user?.id))
          : await pb.collection('calendar_entries').update(source.id, { day: dayDrop.dayKey, slot });
        await reportCalendarProductionStatus(source.comanda);
        if (!clone && source.day !== dayDrop.dayKey && !isShelfDay(source.day)) await closeCalendarSlotGap(source);
        await loadEntries();
        setEditor({ dayKey: dayDrop.dayKey, dayLabel: dayDrop.dayLabel, slot, entry: { ...source, ...saved, expand: source.expand } as CalendarEntry });
      } catch (error) { alert(error instanceof Error ? error.message : 'Programarea comenzii a eșuat.'); await loadEntries(); }
      finally { setDndBusy(false); }
      return;
    }

    // The waiting drawer unmounts its cards as soon as the pointer leaves.
    // Its live draggable data can therefore be empty at drop time, just like
    // a machine drawer's. Recover only the snapshot for this exact drag ID.
    const from = (active.data.current?.entry ? active.data.current : captured?.entry ? {
      dayKey: captured.entry.day,
      slot: captured.entry.slot,
      entry: captured.entry,
    } : undefined) as
      | { dayKey: string; slot: number; entry?: CalendarEntry }
      | undefined;
    const fromOverData = over.data.current as { dayKey?: string; slot?: number } | undefined;
    const toParsed =
      parseCellDropId(String(over.id)) ||
      (fromOverData?.dayKey != null && fromOverData.slot != null
        ? { dayKey: fromOverData.dayKey, slot: Number(fromOverData.slot) }
        : null);

    if (!from?.entry?.id || !toParsed?.dayKey || toParsed.slot == null) return;

    const source = from.entry;
    const fromShelf = isShelfDay(from.dayKey);
    const toShelf = isShelfDay(toParsed.dayKey);

    // Shelf → calendar: primul slot liber din ziua țintă (fără popup, fără swap)
    if (fromShelf && !toShelf) {
      if (!rangeKeys.includes(toParsed.dayKey)) return;
      const toDay = toParsed.dayKey;
      const toSlot = firstFreeSlot(toDay, entriesByDay);
      setDndBusy(true);
      try {
        await pb.collection("calendar_entries").update(source.id, {
          day: toDay,
          slot: toSlot,
        });
        await reportCalendarProductionStatus(source.comanda);
        await loadEntries();
      } catch (e: any) {
        alert(e?.message || "Eroare la mutarea din așteptare");
        await loadEntries();
      } finally {
        setDndBusy(false);
      }
      return;
    }

    // Drag invers: calendar -> shelf (mută în primul slot liber din shelf)
    if (!fromShelf && toShelf) {
      const toDay = CALENDAR_SHELF_DAY;
      const toSlot = firstFreeSlot(toDay, entriesByDay);
      setDndBusy(true);
      try {
        await pb.collection("calendar_entries").update(source.id, {
          day: toDay,
          slot: toSlot,
        });
        await reportCalendarProductionStatus(source.comanda);
        await closeCalendarSlotGap(source);
        await loadEntries();
      } catch (e: any) {
        alert(e?.message || "Eroare la mutarea în așteptare");
        await loadEntries();
      } finally {
        setDndBusy(false);
      }
      return;
    }

    const toDay = toParsed.dayKey;
    let toSlot = Number(toParsed.slot);
    if (from.dayKey === toDay && from.slot === toSlot) return;

    const activatorShift =
      event.activatorEvent && "shiftKey" in event.activatorEvent
        ? !!(event.activatorEvent as MouseEvent).shiftKey
        : false;
    const clone = !fromShelf && (shiftDownRef.current || activatorShift);
    const adjacent = Math.abs(dayKeyDiff(from.dayKey, toDay)) === 1;

    // Clonă pe zi vecină: același slot (aliniere pe rând) + group_id comun
    if (clone && adjacent) {
      toSlot = from.slot;
    }

    const target = entryAt(toDay, toSlot);

    setDndBusy(true);
    try {
      if (clone) {
        let groupId = source.group_id || "";
        if (adjacent) {
          if (!groupId) {
            groupId = newCalendarGroupId();
            try {
              await pb.collection("calendar_entries").update(source.id, { group_id: groupId });
            } catch {
              /* group_id poate lipsi pe server */
            }
          }
        }

        if (target?.id) {
          await pb.collection("calendar_entries").delete(target.id);
        }
        await pb.collection("calendar_entries").create(
          entryPayload(source, toDay, toSlot, user?.id, {
            group_id: adjacent ? groupId : source.group_id || "",
            pinned: !!source.pinned,
          })
        );
      } else if (!target) {
        await pb.collection("calendar_entries").update(source.id, {
          day: toDay,
          slot: toSlot,
        });
        if (source.day !== toDay && !fromShelf) {
          await closeCalendarSlotGap(source);
        }
      } else {
        // Dacă mutăm un membru din grup pe zi vecină, păstrăm group_id;
        // la mutare pe același rând în zi vecină, alinierea rămâne pe slot.
        await moveEntryToSlot(source, toDay, toSlot);
      }
      await reportCalendarProductionStatus(source.comanda);
      await loadEntries();
    } catch (e: any) {
      alert(e?.message || "Eroare la mutarea celulei");
      await loadEntries();
    } finally {
      setDndBusy(false);
    }
  };

  const showCtrlTip = async (e: React.MouseEvent, entry: CalendarEntry | null) => {
    if (!articlePreviewEnabled || !ctrlDown || !entry?.comanda) {
      setTip(emptyTip);
      return;
    }
    const comandaId =
      typeof entry.comanda === "string" ? entry.comanda : entry.expand?.comanda?.id || "";
    if (!comandaId) {
      setTip(emptyTip);
      return;
    }

    let data = tipCacheRef.current[comandaId];
    if (!data) {
      try {
        const cmd =
          entry.expand?.comanda?.elemente_oferta != null ||
          entry.expand?.comanda?.descriere != null
            ? entry.expand.comanda
            : await pb.collection("comenzi").getOne(comandaId, {
                fields: "id,ibee_id,client,titlu,descriere,elemente_oferta",
                requestKey: null,
              });
        const articole = Array.isArray((cmd as any).elemente_oferta)
          ? (cmd as any).elemente_oferta.map((l: any, idx: number) => {
              const den = l?.denumire || "—";
              const qty = l?.cantitate != null ? `${l.cantitate} ${l.um || "buc"}` : "";
              const description = String(l?.descriere || "").trim();
              return `${idx + 1}. ${den}${qty ? ` (${qty})` : ""}${description ? `\n${description}` : ""}`;
            })
          : [];
        data = {
          articole,
          observatii: String((cmd as any).descriere || "").trim(),
          ibee: (cmd as any).ibee_id,
          client: (cmd as any).client,
          titlu: (cmd as any).titlu,
        };
        tipCacheRef.current[comandaId] = data;
      } catch {
        setTip(emptyTip);
        return;
      }
    }

    const colorLabel = entry.done
      ? CALENDAR_COLOR_LEGEND.find((i) => normalizeColorId(i.id) === "done")?.label
      : CALENDAR_COLOR_LEGEND.find(
          (i) => normalizeColorId(i.id) === normalizeColorId(entry.color)
        )?.label;

    setTip({
      visible: true,
      x: e.clientX + 14,
      y: e.clientY + 14,
      ibee: data.ibee,
      client: data.client,
      titlu: data.titlu,
      colorLabel: colorLabel || "",
      articole: data.articole,
      observatii: data.observatii,
    });
  };

  const todayKey = toLocalDateStr(new Date());

  if (permLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500">
        Se încarcă...
      </div>
    );
  }
  if (calendarPerm === "none") return null;

  const overlayColor = getCalendarColor(draggingEntry?.color);
  const overlayCmd = draggingEntry?.expand?.comanda;

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-100">
      {!detached && <Sidebar onToggle={setSidebarOpen} />}
      <main
        className={`flex-1 transition-all duration-300 ${
          detached ? "!ml-0" : sidebarOpen ? "md:ml-64" : "ml-0"
        } h-full min-h-0 min-w-0 flex flex-col overflow-hidden`}
      >
        <CalendarTutorial readOnly={isReadOnly}/>
        <CalendarDesktopHeader help={<CalendarTutorialAnchor/>} range={rangeLabel} onPrevious={() => setWeekStart(w => addDays(w, -7))} onCurrent={() => setWeekStart(startOfWeekMonday(new Date()))} onNext={() => setWeekStart(w => addDays(w, 7))}>
        {help=><header data-calendar-main-header className="ui-page-header relative z-30 shrink-0 bg-white/95 backdrop-blur border-b border-slate-200 px-2 py-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 justify-between">
          <div className={`flex shrink-0 items-center gap-2 min-w-0 ${detached ? '' : 'pl-10 sm:pl-0'}`}>
            <div className="w-8 h-8 rounded-[3px] bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <CalendarIcon size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2"><h1 className="text-lg font-bold text-slate-900 truncate">{t("nav_calendar")}{detached ? ' · Fereastră separată' : ''}</h1>{help}</div>
              <p className="text-xs text-slate-500 truncate">{rangeLabel}</p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto whitespace-nowrap">
{detachEnabled && (<button type="button" aria-label="Deschide săptămâna în fereastră separată" title="Deschide săptămâna de referință într-o fereastră independentă" onClick={() => openDetachedWeek(weekStart)} className="inline-flex shrink-0 items-center gap-1 border border-indigo-200 bg-indigo-50 px-2 py-1.5 text-xs font-semibold text-indigo-800"><ExternalLink size={16}/></button>)}
            <div data-tour="calendar-navigation" className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Săptămâna anterioară" title="Săptămâna anterioară"
              onClick={() => setWeekStart((w) => addDays(w, -7))}
              className="inline-flex shrink-0 items-center gap-1 px-2 py-1.5 rounded-[3px] border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(startOfWeekMonday(new Date()))}
              className="px-2 py-1.5 rounded-[3px] border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100"
            >
              Săpt. curentă
            </button>
            <button
              type="button"
              aria-label="Săptămâna următoare" title="Săptămâna următoare"
              onClick={() => setWeekStart((w) => addDays(w, 7))}
              className="inline-flex shrink-0 items-center gap-1 px-2 py-1.5 rounded-[3px] border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold"
            >
              <ChevronRight size={18} />
            </button>

            </div>
            <div className="shrink-0 w-px h-6 bg-slate-200 mx-1 hidden sm:block" />

            <div className="inline-flex shrink-0 rounded-[3px] border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setMultiMode("off")}
                className={`px-2 py-1.5 text-xs font-bold ${
                  multiMode === "off" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
                }`}
                title="O săptămână"
              >
                1 săpt.
              </button>
              <button
                type="button"
                onClick={() => setMultiMode((m) => (m === "past" ? "off" : "past"))}
                className={`px-2 py-1.5 text-xs font-bold border-l border-slate-200 inline-flex items-center gap-1 ${
                  multiMode === "past" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
                }`}
                title="Săptămâna anterioară + curentă"
              >
                <Columns2 size={14} /> −1 / 0
              </button>
              <button
                type="button"
                onClick={() => setMultiMode((m) => (m === "future" ? "off" : "future"))}
                className={`px-2 py-1.5 text-xs font-bold border-l border-slate-200 inline-flex items-center gap-1 ${
                  multiMode === "future" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
                }`}
                title="Săptămâna curentă + următoare"
              >
                <Columns2 size={14} /> 0 / +1
              </button>
            </div>

            <div className="shrink-0 w-px h-6 bg-slate-200 mx-1 hidden sm:block" />

            {!isReadOnly && (
              <button
                type="button"
                onClick={handleAutoPopulate}
                disabled={autoBusy || loading}
                className="inline-flex shrink-0 items-center gap-1.5 px-2 py-1.5 rounded-[3px] border border-violet-300 bg-violet-50 text-violet-900 text-xs font-bold hover:bg-violet-100 disabled:opacity-50"
                title="Adaugă în calendar comenzile cu deadline FIX din săptămâna de referință (cea navigată cu săpt. ant./urm.)"
              >
                <Wand2 size={16} />
                {autoBusy ? "Se populează..." : "Auto populează"}
              </button>
            )}

            <OperatorReportsButton />
            <CalendarPdfExportButton choice={pdfChoice} busy={pdfBusy} disabled={loading}
              onWeek={format => { void exportCurrentWeekPdf(format); }} onRange={() => openPdfRangeDialog(pdfChoice.format)} />
            <WorkspaceUtilities />
            <CalendarCreateActions/>
          </div>
        </header>}
        </CalendarDesktopHeader>

        {mobileViewport.narrow && <div data-calendar-mobile-days className="shrink-0 border-b bg-white px-2 py-1">
          <div className="flex min-w-0 items-center gap-1 text-xs">
            {mobileDayView ? <>
              <button aria-label="Ziua anterioară" onClick={() => { if (mobileDayIndex === 0) { setWeekStart(w => addDays(w, -7)); setMobileDayIndex(6); } else setMobileDayIndex(index => index - 1); }} className="h-8 border p-1"><ChevronLeft size={16}/></button>
              <select aria-label="Zi calendar" value={mobileDayIndex} onChange={event => setMobileDayIndex(Number(event.target.value))} className="h-8 min-w-0 flex-1 border bg-white px-2 font-semibold">{visibleWeeks[0]?.days.map((day,index) => <option key={day.key} value={index}>{day.label} {day.short}</option>)}</select>
              <button aria-label="Ziua următoare" onClick={() => { if (mobileDayIndex === 6) { setWeekStart(w => addDays(w, 7)); setMobileDayIndex(0); } else setMobileDayIndex(index => index + 1); }} className="h-8 border p-1"><ChevronRight size={16}/></button>
            </> : <div className="flex min-w-0 flex-1 gap-1 overflow-auto">{visibleWeeks[0]?.days.map((day,index) => <button key={day.key} onClick={() => { setMobileDayIndex(index); setMobileMode('day'); }} className="h-8 shrink-0 border px-2">{day.label.slice(0,2)} {day.short}</button>)}</div>}
            <button onClick={() => setMobileMode(mode => mode === 'day' ? 'week' : 'day')} className="h-8 shrink-0 border bg-indigo-50 px-2">{mobileDayView ? 'Săptămână' : 'Zi'}</button>
          </div>
        </div>}
        <div className="px-2 sm:px-3 py-2 flex-1 flex flex-col min-h-0 overflow-hidden">
          {windowMessage && <div role="status" className="mb-2 flex shrink-0 items-start justify-between gap-3 rounded border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900"><span>{windowMessage}</span><button type="button" aria-label="Închide mesajul calendarului" onClick={() => setWindowMessage('')}>×</button></div>}

          {loadError && (
            <div className="mb-3 rounded-[3px] border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 text-sm">
              {loadError}
            </div>
          )}

          {autoMsg && (
            <div className="mb-3 rounded-[3px] border border-violet-200 bg-violet-50 text-violet-900 px-4 py-3 text-sm flex items-start justify-between gap-3">
              <span>{autoMsg}</span>
              <button
                type="button"
                className="text-violet-700 font-bold hover:underline shrink-0"
                onClick={() => setAutoMsg("")}
              >
                OK
              </button>
            </div>
          )}

            <DndContext
              sensors={sensors}
              measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
              collisionDetection={(args) => {
                const draggingBar = !!args.active.data.current?.machineBarId;
                const canDropOnDay = String(args.active.id).startsWith('calendar-order:') || String(args.active.id).startsWith('entry:');
                const filteredArgs = { ...args, droppableContainers: args.droppableContainers.filter((container) => (!draggingBar || !!container.data.current?.machineBarId) && (!container.data.current?.calendarDayDrop || canDropOnDay)) };
                if (args.pointerCoordinates) {
                  const target = document.elementFromPoint(args.pointerCoordinates.x, args.pointerCoordinates.y);
                  // Offscreen calendar rows still have droppable rectangles behind
                  // the list. Only accept the surface actually under the cursor.
                  if (target?.closest('#calendar-orders-panel, [aria-controls="calendar-orders-panel"]')) return [];
                }
                if (draggingBar) return closestCenter(filteredArgs);
                const hits = pointerWithin(filteredArgs);
                const chipHits = hits.filter(hit => args.droppableContainers.find(container => container.id === hit.id)?.data.current?.machineBarId);
                if (chipHits.length && args.pointerCoordinates && document.elementFromPoint(args.pointerCoordinates.x, args.pointerCoordinates.y)?.closest('[data-machine-chip]')) return chipHits;
                const machineHits = hits.filter((hit) => args.droppableContainers.find((container) => container.id === hit.id)?.data.current?.machineCalendarDrop);
                if (machineHits.length) return machineHits;
                if (chipHits.length) return chipHits;
                const dayHits = hits.filter(hit => args.droppableContainers.find(container => container.id === hit.id)?.data.current?.calendarDayDrop);
                if (dayHits.length && args.pointerCoordinates && document.elementFromPoint(args.pointerCoordinates.x, args.pointerCoordinates.y)?.closest('[data-calendar-day]')) return dayHits;
                const cellHits = hits.filter(hit => !args.droppableContainers.find(container => container.id === hit.id)?.data.current?.calendarDayDrop);
                if (String(args.active.id).startsWith('calendar-order:')) return cellHits;
                return cellHits.length ? cellHits : closestCenter({ ...filteredArgs, droppableContainers: filteredArgs.droppableContainers.filter(container => !container.data.current?.calendarDayDrop && !container.data.current?.machineBarId) });
              }}
              onDragStart={(e) => {
                const entry = (e.active.data.current as any)?.entry as CalendarEntry | undefined;
                const task = e.active.data.current?.machineTask
                  || machineTaskFromDragId(String(e.active.id), machineCalendar.orders, machineCalendar.machines);
                machineDragRef.current = {
                  id: String(e.active.id), task, entry,
                  searchOrder: e.active.data.current?.machineSearchOrder,
                  clone: shiftDownRef.current || !!(e.activatorEvent && "shiftKey" in e.activatorEvent && e.activatorEvent.shiftKey),
                };
                setDraggingEntry(entry || null);
                setDraggingMachineTask(task || null);
                setDraggingSearchOrder(e.active.data.current?.machineSearchOrder || null);
                setTip(emptyTip);
                setHoverGroupId(entry?.group_id || null);
              }}
              onDragEnd={handleDragEnd}
              onDragCancel={() => {
                machineDragRef.current = null;
                setDraggingEntry(null);
                setDraggingMachineTask(null);
                setDraggingSearchOrder(null);
                setHoverGroupId(null);
              }}
            >
              <CalendarToolbar controls={zoomEnabled ? <CalendarZoomControl value={calendarZoom} onChange={setCalendarZoom}/> : undefined} shiftDown={shiftDown} readOnly={isReadOnly} busy={dndBusy || machineCalendar.busy} onWheel={scrollCalendarFromToolbar}>
              <CalendarMachineBar machines={machineCalendar.machines} orders={machineCalendar.orders}
                onEditOperation={(task, anchor) => openOperationEditor([task], anchor)} operationEditorOpen={operationEditingEnabled&&!!operationEditing}
                selectedIds={machineCalendar.selectedIds} onSelect={machineCalendar.selectMachines}
                readOnly={isReadOnly} busy={machineCalendar.busy || dndBusy} error={machineCalendar.error}
                onReload={() => { void machineCalendar.load(); }} onChangeDates={machineCalendar.changeDates}
                onSearchOrders={machineCalendar.searchOrders} onSchedule={machineCalendar.schedule} browseRecentDays={machineCalendar.browseRecentDays} onRemoveTask={machineCalendar.removeTask} onReorderTask={machineCalendar.reorderTask}
                onSaveStandalone={machineCalendar.saveStandalone} getServerRoot={machineCalendar.getServerRoot}
                onSaveTaskDetails={machineCalendar.saveTaskDetails}
                onLinkStandalone={machineCalendar.linkStandalone}
                onExportSchedule={async (machine, day, mode) => {
                  const { exportMachineSchedulePdf } = await import("@/lib/machineSchedulePdf");
                  exportMachineSchedulePdf({ machine, day, mode, orders: machineCalendar.orders, names: machineCalendar.machines.map((item) => item.nume) });
                }}
                onOrderContextMenu={can("meniu_contextual") !== "none" ? (id, x, y, context) => setContextMenu({ id, x, y, task: context?.task, openDetails: context?.openDetails }) : undefined}
                orderContextMenuOpen={!!contextMenu} pendingAlerts={machineAlerts.pendingByMachine} sendingAlertMachine={machineAlerts.sendingMachine} onNotifyOperator={machineAlerts.sendScheduleAlert}
                folderStorageKey={`calendar-server-root-${user?.id || "default"}`} />
              </CalendarToolbar>
              <CalendarOrdersSplit enabled={ordersSplitEnabled && can('lista_comenzi') !== 'none'} userId={user?.id}
                orders={<OrdersWorkspace embedded calendarReadOnly={isReadOnly || dndBusy || machineCalendar.busy}/> }>
              {loading ? <div className="flex-1 flex items-center justify-center text-slate-500">Se încarcă săptămâna...</div> : <>
              {(() => {
                const compact = isMulti;
                // Sidebar vizibil → coloane mai înguste: densitate redusă (font + înălțime)
                const density = compact ? "compact" : sidebarOpen ? "dense" : "comfortable";
                const rowMin =
                  density === "compact" ? "2.75rem" : density === "dense" ? "3.25rem" : "4.5rem";

                return (
                  <div className="flex flex-1 min-h-0">
                    {/* Coloana „În așteptare” — ascunsă, expandată la hover */}
                    <div data-tour="calendar-waiting"
                      className={`relative shrink-0 flex flex-col ${
                        shelfOpen ? "" : "w-9 transition-[width] duration-200 ease-out"
                      }`}
                      style={shelfOpen ? { width: shelfWidth } : undefined}
                      onMouseEnter={() => setShelfHover(true)}
                      onMouseLeave={() => {
                        if (!shelfLocked && !shelfResizeRef.current) setShelfHover(false);
                      }}
                    >
                      {!shelfOpen ? (
                        <div
                          className="h-full rounded-l-[3px] border border-r-0 border-slate-200 bg-white flex flex-col items-center justify-center gap-1 py-3 cursor-default"
                          title={`În așteptare (${shelfEntryCount}) — treci cu mouse-ul pentru a deschide`}
                        >
                          <Inbox
                            size={16}
                            className="text-indigo-600 shrink-0"
                            strokeWidth={2.25}
                          />
                          <span
                            className="text-[9px] font-black text-indigo-700 tracking-tight"
                            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                          >
                            Așteptare
                          </span>
                          {shelfEntryCount > 0 && (
                            <span className="text-[10px] font-black text-white bg-indigo-600 rounded-full min-w-[1.125rem] h-[1.125rem] flex items-center justify-center px-0.5">
                              {shelfEntryCount}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="relative h-full flex flex-col rounded-l-[3px] border border-r-0 border-indigo-200 bg-white shadow-sm overflow-hidden min-w-0">
                          <div
                            className={`sticky z-20 bg-indigo-50/95 backdrop-blur border-b border-indigo-100 ${
                              density === "compact"
                                ? "px-1 py-1"
                                : density === "dense"
                                  ? "px-1 py-1.5"
                                  : "px-1 py-2"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="min-w-0 text-left pl-0.5">
                                <div
                                  className={`font-bold text-indigo-900 truncate ${
                                    density === "compact"
                                      ? "text-[11px]"
                                      : density === "dense"
                                        ? "text-xs"
                                        : "text-sm"
                                  }`}
                                >
                                  {CALENDAR_SHELF_LABEL}
                                </div>
                                <div className="text-indigo-600/80 font-semibold text-[10px]">
                                  {shelfEntryCount} {shelfEntryCount === 1 ? "intrare" : "intrări"}
                                </div>
                              </div>
                              <button
                                type="button"
                                title={
                                  shelfLocked
                                    ? "Deblochează — sertarul se va ascunde la hover"
                                    : "Blochează sertarul deschis"
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  persistShelfLocked(!shelfLocked);
                                  if (!shelfLocked) setShelfHover(true);
                                }}
                                className={`shrink-0 rounded-[3px] p-1 border ${
                                  shelfLocked
                                    ? "bg-indigo-600 text-white border-indigo-700"
                                    : "bg-white text-slate-500 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700"
                                }`}
                              >
                                {shelfLocked ? <Lock size={13} /> : <LockOpen size={13} />}
                              </button>
                            </div>
                          </div>
                          <div
                            role="separator"
                            aria-orientation="vertical"
                            title="Trage pentru lățime"
                            onMouseDown={onShelfResizeStart}
                            className="absolute top-0 right-0 z-30 w-1.5 h-full cursor-col-resize bg-transparent hover:bg-indigo-400/50 active:bg-indigo-500/60"
                          />

                          <div
                            className="flex-1 overflow-y-auto flex flex-col gap-0.5 p-0.5"
                          >
                            {(() => {
                              const shelfEntries = entriesByDay[CALENDAR_SHELF_DAY] || [];
                              const shelfMaxSlot = shelfEntries.reduce(
                                (m, e) => Math.max(m, e.slot),
                                -1
                              );
                              const shelfSlotCount = slotsForDay(
                                shelfMaxSlot,
                                isMulti ? CALENDAR_MIN_SLOTS_MULTI : CALENDAR_MIN_SLOTS
                              );

                              return Array.from({ length: shelfSlotCount }, (_, slot) => {
                                const entry = entryAt(CALENDAR_SHELF_DAY, slot);
                                const groupHighlight = !!(
                                  entry?.group_id &&
                                  hoverGroupId &&
                                  entry.group_id === hoverGroupId
                                );
                                return (
                                  <div key={`shelf-${slot}`} className="shrink-0">
                                    <CalendarSlotCell
                                      dayKey={CALENDAR_SHELF_DAY}
                                      windowUserId={user?.id}
                                      allowWindowDrag={false}
                                      onWindowDrop={handleWindowDrop}
                                      dayLabel={CALENDAR_SHELF_LABEL}
                                      slot={slot}
                                      production={productionForEntry(entry)}
                                      onEditProduction={entry?.comanda || operationsForEntry(entry).length ? anchor => openOperationEditor(operationsForEntry(entry), anchor, entry?.comanda || undefined) : undefined}
                                      entry={entry}
                                      density="compact"
                                      isReadOnly={isReadOnly || dndBusy}
                                      groupHighlight={groupHighlight}
                                      onOpen={() =>
                                        openCell(CALENDAR_SHELF_DAY, CALENDAR_SHELF_LABEL, slot)
                                      }
                                      onTogglePin={entry ? () => togglePin(entry) : undefined}
                                      onToggleDone={entry ? () => toggleDone(entry) : undefined}
                                      onForceRefresh={
                                        entry && !isReadOnly && forceRefreshingId !== entry.id
                                          ? () => forceRefreshSlot(entry)
                                          : undefined
                                      }
                                      onSyncDelivery={
                                        entry && !isReadOnly && (entry.comanda || entry.expand?.comanda?.id)
                                          ? () => handleSyncDelivery(entry)
                                          : undefined
                                      }
                                      onContextMenu={
                                        entry?.comanda || entry?.expand?.comanda?.id
                                          ? (e) => {
                                              if (can("meniu_contextual") === "none") return;
                                              const orderId =
                                                entry.comanda || entry.expand?.comanda?.id || "";
                                              if (!orderId) return;
                                              setContextMenu({
                                                id: orderId,
                                                x: e.clientX,
                                                y: e.clientY,
                                              });
                                            }
                                          : undefined
                                      }
                                      onMouseMove={(e) => {
                                        if (entry?.group_id) setHoverGroupId(entry.group_id);
                                        showCtrlTip(e, entry);
                                      }}
                                      onMouseLeave={() => {
                                        setHoverGroupId(null);
                                        setTip(emptyTip);
                                      }}
                                    />
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      )}
                    </div>

                    <div
                      ref={calendarScrollRef}
                      data-calendar-grid-scroll
                      className={`flex-1 min-w-0 overflow-auto overscroll-contain rounded-[3px] border border-slate-200 bg-slate-50/80 ${
                        isMulti ? "space-y-2 p-1.5" : ""
                      }`}
                    >
                    <div data-calendar-zoom-content className={isMulti ? 'space-y-2' : undefined} style={{ zoom: zoomEnabled ? calendarZoom / 100 : 1 }}>
                    {visibleWeeks.map((week, wi) => {
                      const weekId = week.days[0].key;
                      const weekendDays = getWeekendDays(week.days);
                      const weekendEntryCount = weekendDays.reduce(
                        (n, d) => n + (entriesByDay[d.key]?.length || 0),
                        0
                      );
                      const showWeekend = mobileDayView || (
                        weekId in weekendOpenByWeek
                          ? weekendOpenByWeek[weekId]
                          : weekendEntryCount > 0);
                      const displayDays = mobileDayView ? [week.days[mobileDayIndex]] : showWeekend ? week.days : getWeekdaysOnly(week.days);
                      const gridColsClass = mobileDayView ? "grid-cols-1" : showWeekend
                        ? "grid-cols-7"
                        : "grid-cols-[repeat(5,minmax(0,1fr))_2.25rem]";

                      const weekEntries = week.days.flatMap((d) => entriesByDay[d.key] || []);
                      const maxSlot = weekEntries.reduce((m, e) => Math.max(m, e.slot), -1);
                      const slotCount = slotsForDay(maxSlot, isMulti ? CALENDAR_MIN_SLOTS_MULTI : CALENDAR_MIN_SLOTS);
                      const isAnchor = week.start.getTime() === weekStart.getTime();

                      const toggleWeekend = () =>
                        setWeekendOpenByWeek((prev) => ({
                          ...prev,
                          [weekId]: !showWeekend,
                        }));

                      return (
                        <div
                          key={weekId}
                          style={{minWidth: mobileViewport.narrow && !mobileDayView ? 960 : undefined}}
                          className={`rounded-[3px] border overflow-hidden bg-white ${
                            isAnchor ? "border-indigo-300 shadow-sm" : "border-slate-200"
                          }`}
                        >
                          {isMulti && (
                            <div
                              className={`px-2 py-1 text-[11px] font-bold border-b ${
                                isAnchor
                                  ? "bg-indigo-50 text-indigo-800 border-indigo-100"
                                  : "bg-slate-50 text-slate-600 border-slate-100"
                              }`}
                            >
                              {wi === 0 && multiMode === "past"
                                ? "Săptămâna anterioară"
                                : wi === 1 && multiMode === "past"
                                  ? "Săptămâna curentă (referință)"
                                  : wi === 0 && multiMode === "future"
                                    ? "Săptămâna curentă (referință)"
                                    : "Săptămâna următoare"}
                              <span className="font-semibold text-slate-500"> · {week.label}</span>
{detachEnabled && (<button type="button" aria-label={`Deschide separat săptămâna ${week.label}`} title="Deschide această săptămână în fereastră separată" onClick={() => openDetachedWeek(week.start)} className="ml-2 inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-indigo-700"><ExternalLink size={12}/>Fereastră separată</button>)}
                            </div>
                          )}

                          <div
                            className={`sticky z-20 grid ${gridColsClass} bg-slate-100/95 backdrop-blur border-b border-slate-200 ${
                              density === "compact"
                                ? "top-0 p-0.5 gap-0.5"
                                : density === "dense"
                                  ? "top-0 p-1 gap-x-1 gap-y-1"
                                  : "top-0 p-1 gap-x-1 gap-y-1"
                            }`}
                          >
                            {displayDays.map((day) => {
                              const isToday = day.key === todayKey;
                              return (
                                <CalendarDayHeader
                                  key={day.key}
                                  dayKey={day.key}
                                  dayLabel={`${day.label} ${day.short}`}
                                  disabled={isReadOnly || dndBusy || machineCalendar.busy}
                                  className={`rounded-[3px] text-center border ${
                                    density === "compact"
                                      ? "px-0.5 py-1"
                                      : density === "dense"
                                        ? "px-1 py-1.5"
                                        : "px-1 py-2"
                                  } ${
                                    isToday
                                      ? "bg-indigo-50 border-indigo-300 ring-1 ring-indigo-200"
                                      : "bg-white border-slate-200"
                                  }`}
                                >
                                  <div data-ui-type="calendarDay"
                                    className={`font-bold text-slate-900 ${
                                      density === "compact"
                                        ? "text-[11px]"
                                        : density === "dense"
                                          ? "text-xs"
                                          : "text-sm"
                                    }`}
                                  >
                                    {day.label}
                                  </div>
                                  <div data-ui-type="calendarDate"
                                    className={`text-slate-500 font-semibold ${
                                      density === "compact"
                                        ? "text-[10px]"
                                        : density === "dense"
                                          ? "text-[10px]"
                                          : "text-xs"
                                    }`}
                                  >
                                    {day.short}
                                  </div>
                                </CalendarDayHeader>
                              );
                            })}

                            {!showWeekend && (
                              <button
                                type="button"
                                onClick={toggleWeekend}
                                title={
                                  weekendEntryCount > 0
                                    ? `Arată Sâm/Dum (${weekendEntryCount} pe weekend)`
                                    : "Arată Sâmbătă și Duminică"
                                }
                                className={`rounded-[3px] border border-dashed border-slate-300 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-slate-500 hover:text-indigo-700 flex flex-col items-center justify-center gap-0.5 transition ${
                                  density === "compact" ? "py-1" : "py-1.5"
                                }`}
                              >
                                <Plus size={density === "compact" ? 14 : 16} strokeWidth={2.5} />
                                {weekendEntryCount > 0 && (
                                  <span className="text-[9px] font-bold text-indigo-600 leading-none">
                                    {weekendEntryCount}
                                  </span>
                                )}
                              </button>
                            )}
                          </div>

                          {showWeekend && !mobileDayView && (
                            <div className="flex justify-end px-1.5 py-0.5 bg-slate-50/80 border-b border-slate-100">
                              <button
                                type="button"
                                onClick={toggleWeekend}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-indigo-700 px-1.5 py-0.5 rounded hover:bg-indigo-50"
                                title="Ascunde Sâmbătă și Duminică"
                              >
                                <Minus size={12} /> Ascunde weekend
                              </button>
                            </div>
                          )}

                          <div
                            className={`flex flex-col ${
                              density === "compact"
                                ? "gap-0.5 p-0.5"
                                : density === "dense"
                                  ? "gap-y-1 p-1"
                                  : "gap-y-1.5 p-1"
                            }`}
                          >
                            {Array.from({ length: slotCount }, (_, slot) => {
                              const dayKeys = displayDays.map((d) => d.key);
                              const rowHasNotes = slotRowHasNotes(dayKeys, slot, entriesByDay);
                              const rowGap =
                                density === "compact"
                                  ? "gap-0.5"
                                  : density === "dense"
                                    ? "gap-x-1"
                                    : "gap-x-1";

                              return (
                                <div
                                  key={slot}
                                  className={`grid ${gridColsClass} items-stretch ${rowGap}`}
                                  style={{
                                    minHeight: rowMin,
                                  }}
                                  data-slot-row={slot}
                                  data-row-has-notes={rowHasNotes || undefined}
                                >
                                  {displayDays.map((day) => {
                                    const entry = entryAt(day.key, slot);
                                    const groupHighlight = !!(
                                      entry?.group_id &&
                                      hoverGroupId &&
                                      entry.group_id === hoverGroupId
                                    );
                                    return (
                                      <CalendarSlotCell
                                        key={`${day.key}-${slot}`}
                                        dayKey={day.key}
                                        windowUserId={user?.id}
                                        onWindowDrop={handleWindowDrop}
                                        dayLabel={`${day.label} ${day.short}`}
                                        slot={slot}
                                        production={productionForEntry(entry)}
                                      onEditProduction={entry?.comanda || operationsForEntry(entry).length ? anchor => openOperationEditor(operationsForEntry(entry), anchor, entry?.comanda || undefined) : undefined}
                                        entry={entry}
                                        density={density}
                                        isReadOnly={isReadOnly || dndBusy}
                                        groupHighlight={groupHighlight}
                                        onOpen={() => openCell(day.key, `${day.label} ${day.short}`, slot)}
                                        onTogglePin={entry ? () => togglePin(entry) : undefined}
                                        onToggleDone={entry ? () => toggleDone(entry) : undefined}
                                        onForceRefresh={
                                          entry && !isReadOnly && forceRefreshingId !== entry.id
                                            ? () => forceRefreshSlot(entry)
                                            : undefined
                                        }
                                        onSyncDelivery={
                                          entry && !isReadOnly && (entry.comanda || entry.expand?.comanda?.id)
                                            ? () => handleSyncDelivery(entry)
                                            : undefined
                                        }
                                        onContextMenu={
                                          entry?.comanda || entry?.expand?.comanda?.id
                                            ? (e) => {
                                                if (can("meniu_contextual") === "none") return;
                                                const orderId =
                                                  entry.comanda || entry.expand?.comanda?.id || "";
                                                if (!orderId) return;
                                                setContextMenu({
                                                  id: orderId,
                                                  x: e.clientX,
                                                  y: e.clientY,
                                                });
                                              }
                                            : undefined
                                        }
                                        onMouseMove={(e) => {
                                          if (entry?.group_id) setHoverGroupId(entry.group_id);
                                          showCtrlTip(e, entry);
                                        }}
                                        onMouseLeave={() => {
                                          setHoverGroupId(null);
                                          setTip(emptyTip);
                                        }}
                                      />
                                    );
                                  })}
                                  {!showWeekend && (
                                    <div
                                      className="rounded-[3px] border border-transparent bg-transparent pointer-events-none"
                                      aria-hidden
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    </div>
                    </div>
                  </div>
                );
              })()}

              </>}
              </CalendarOrdersSplit>
              <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
                {draggingEntry ? (
                  <div
                    className={`w-44 rounded-[3px] border px-2 py-2 min-h-[4.5rem] shadow-xl ${overlayColor.bg} ${overlayColor.border} ${overlayColor.text} ${
                      shiftDown ? "ring-2 ring-amber-400" : ""
                    }`}
                  >
                    {shiftDown && (
                      <div className="text-[10px] font-black text-amber-700 mb-1">CLONĂ</div>
                    )}
                    {overlayCmd ? (
                      <>
                        <div className="font-mono text-[11px] font-bold">#{overlayCmd.ibee_id || "—"}</div>
                        <div className="text-xs font-bold line-clamp-2">{overlayCmd.client}</div>
                        <div className="text-[11px] line-clamp-2">{overlayCmd.titlu}</div>
                      </>
                    ) : (
                      <div className="text-xs font-semibold line-clamp-4">
                        {draggingEntry.text || "—"}
                      </div>
                    )}
                  </div>
                ) : draggingMachineTask ? (
                  <div className={`w-56 rounded border p-2 shadow-xl ${machineStatus(draggingMachineTask.plan.status).card}`}>
                    <MachineTaskContent task={draggingMachineTask} />
                  </div>
                ) : draggingSearchOrder ? (
                  <div className="w-56 rounded border border-indigo-300 bg-white p-2 text-xs shadow-xl">
                    <b>#{draggingSearchOrder.ibee_id || "—"} · {draggingSearchOrder.client}</b>
                    <p>{draggingSearchOrder.titlu}</p>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
        </div>
      </main>

      {editor && (
        <CalendarCellEditor
          open
          dayKey={editor.dayKey}
          dayLabel={editor.dayLabel}
          slot={editor.slot}
          entry={editor.entry}
          isReadOnly={isReadOnly}
          onClose={() => setEditor(null)}
          onSave={saveCell}
          onDelete={deleteCell}
        />
      )}

      {pdfRangeOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center pt-[14vh] px-4 bg-black/40"
          onClick={() => !pdfBusy && setPdfRangeOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
              <h2 className="text-sm font-bold text-slate-900">Export PDF pe interval</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Fiecare săptămână = o pagină. Sertarul „În așteptare” se adaugă la final.
              </p>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-bold text-slate-500 uppercase">
                  De la
                  <input
                    type="date"
                    value={pdfFrom}
                    onChange={(e) => setPdfFrom(e.target.value)}
                    className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-2 text-sm font-semibold text-slate-800"
                  />
                </label>
                <label className="text-xs font-bold text-slate-500 uppercase">
                  Până la
                  <input
                    type="date"
                    value={pdfTo}
                    onChange={(e) => setPdfTo(e.target.value)}
                    className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-2 text-sm font-semibold text-slate-800"
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPdfFormat("a4")}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-bold border ${
                    pdfFormat === "a4"
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  A4
                </button>
                <button
                  type="button"
                  onClick={() => setPdfFormat("a3")}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-bold border ${
                    pdfFormat === "a3"
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  A3
                </button>
              </div>
              <label className="block text-sm text-slate-700">
                Sâmbătă și duminică
                <select
                  value={pdfWeekendMode}
                  onChange={(e) => setPdfWeekendMode(e.target.value as CalendarPdfWeekendMode)}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-2 text-sm text-slate-800"
                >
                  <option value="always">Include în toate săptămânile</option>
                  <option value="with-entries">Include doar în săptămânile cu activități în weekend</option>
                  <option value="never">Nu include</option>
                </select>
              </label>
              <p className="text-xs text-slate-500">
                Dacă există activități sâmbătă sau duminică, opțiunea automată include ambele zile în acea săptămână.
              </p>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={pdfShelf}
                  onChange={(e) => setPdfShelf(e.target.checked)}
                />
                Include sertarul „În așteptare”
              </label>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                disabled={pdfBusy}
                onClick={() => setPdfRangeOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200"
              >
                Anulează
              </button>
              <button
                type="button"
                disabled={pdfBusy}
                onClick={runPdfRangeExport}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-50"
              >
                {pdfBusy ? "Se generează..." : "Exportă"}
              </button>
            </div>
          </div>
        </div>
      )}

      {machineClone && <MachineCloneEditor initial={machineClone} busy={machineCalendar.busy || dndBusy} readOnly={isReadOnly} onSave={machineCalendar.saveClone} onClose={() => setMachineClone(null)} />}

      {contextMenu && (
        <OrderContextMenu
          orderId={contextMenu.id}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onUpdate={async () => {
            await Promise.all([loadEntries(), machineCalendar.load()]);
          }}
          source={contextMenu.task ? 'calendar_machine' : 'calendar'}
          onEditProduction={(contextOperations.length || contextMenu.id) && calendarPerm === 'edit' && !machineCalendar.busy && !dndBusy ? anchor => { openOperationEditor(contextOperations, anchor, contextMenu.task ? undefined : contextMenu.id); setContextMenu(null); } : undefined}
          onOpenOperationDetails={contextMenu.openDetails ? () => { contextMenu.openDetails!(); setContextMenu(null); } : undefined}
        />
      )}

      {operationEditingEnabled && operationEditing && <CalendarOperationEditor target={operationEditing.target} tasks={editingOperations} anchor={operationEditing.anchor} disabled={calendarPerm !== 'edit' || dndBusy || machineCalendar.busy} onClose={() => setOperationEditing(null)} onAction={machineCalendar.editOperation} />}

      {articlePreviewEnabled && tip.visible && (
        <div
          className="fixed z-[90] max-w-sm pointer-events-none rounded-[3px] border border-slate-700 bg-slate-900 text-white shadow-2xl p-3 text-xs"
          style={{
            left: Math.min(tip.x, window.innerWidth - 340),
            top: Math.min(tip.y, Math.max(8, window.innerHeight - 460)),
          }}
        >
          <div className="font-mono font-bold text-blue-300">#{tip.ibee || "—"}</div>
          <div className="font-bold text-sm mt-0.5">{tip.client || "—"}</div>
          <div className="text-slate-300 mb-2">{tip.titlu || "—"}</div>
          {tip.colorLabel ? (
            <div className="text-slate-300 font-bold uppercase tracking-wide text-[10px] mb-2">
              {tip.colorLabel}
            </div>
          ) : null}
          <div className="font-bold text-amber-300 uppercase tracking-wide mb-1">Articole</div>
          {tip.articole.length === 0 ? (
            <p className="text-slate-400 mb-2">Fără articole</p>
          ) : (
            <ul className="mb-2 space-y-2 max-h-[50vh] overflow-hidden">
              {tip.articole.slice(0, 12).map((a, i) => (
                <li key={i} className="whitespace-pre-wrap break-words text-slate-200 leading-snug">
                  {a}
                </li>
              ))}
              {tip.articole.length > 12 && (
                <li className="text-slate-500">… +{tip.articole.length - 12}</li>
              )}
            </ul>
          )}
          <div className="font-bold text-amber-300 uppercase tracking-wide mb-1">Observații</div>
          <p className="text-slate-200 whitespace-pre-wrap leading-snug max-h-28 overflow-hidden">
            {tip.observatii || "—"}
          </p>
        </div>
      )}
    </div>
  );
}
