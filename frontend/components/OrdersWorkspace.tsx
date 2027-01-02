"use client";
import { anunta } from '@/components/ui/Anulare';
import { tr } from '@/lib/limba/motor';
import { visibleRefresh } from '@/lib/visibleRefresh';
import type { DragEndEvent } from '@dnd-kit/core';
import type { RowInput } from 'jspdf-autotable';
import type { OrderListView } from '@/lib/orderArchive';
import { pageEstimateFilter, dropIndices, procurementPreviewRows, orderCopyPatch, orderSortValue, type CopyableField, type ListOrder, type OrderOption, type OrderTag, type OrderTask, type OrderEstimate, type SalesAgent } from '@/lib/orderListModel';
import OrderDeadline from '@/components/OrderDeadline';
import OrderColumnsMenu from '@/components/OrderColumnsMenu';
import {isDeliveredOnlyView} from '@/lib/orderDelivery';
import {useOrdersArchiveData} from '@/hooks/useOrdersArchiveData';
import {archiveOrders,ensureOrderHistoryViews,orderHistoryFilter,orderHistorySort} from '@/lib/orderArchive';
import {isOrderDelivered} from '@/lib/orderDelivery';
import { syncCalendarChecks } from '@/lib/calendarDelivery';
import {adresaComanda,esteCerere,numeScurtCerere,STARI_CERERE,stareCerere} from '@/lib/comercial';
import {isSurveyJob} from "@/lib/surveyJobs";
import {apel,comercial} from "@/lib/apel";
import {intrebareCerere} from '@/components/ui/Sterge';
import {esteMontaj,ETICHETA_STARE,lucrareTeren,paginaTeren} from "@/lib/montaje";
import useOrderTouchMenu from '@/hooks/useOrderTouchMenu';
import useMobileDesktop from '@/hooks/useMobileDesktop';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { useMachineAlerts } from '@/context/MachineAlertsProvider';
import React, { useState, useEffect, useMemo, Suspense, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { CalendarOrderHandle, CalendarOrderRow } from "@/components/CalendarOrderDrag";
import dynamic from "next/dynamic";
const OrderContextMenu = dynamic(() => import("@/components/OrderContextMenu"));
import { OrdersListTools, OrdersActiveFilters, OrderStatusBadge, OrderFluxIndicators as StatusLeds, OrdersListLegend } from '@/components/OrdersListPresentation';
import WorkspaceUtilities from '@/components/WorkspaceUtilities';
import OrdersTutorial from "@/components/OrdersTutorial";
import {deleteSurveyJob} from '@/lib/surveyJobsClient';
import { usePermissions } from "@/hooks/usePermissions"; 
import { Plus, Settings, Filter, ArrowUpDown, ArrowUp, ArrowDown, Search, GripVertical, Truck, Hammer, Package, Store, FolderCheck, EyeOff, Highlighter, ChevronLeft, ChevronRight, ChevronDown, FileDown, Check, Archive, ArchiveRestore, Trash2, CalendarDays as Calendar } from 'lucide-react';

// --- IMPORTURI ---
import { usePersistentState } from "@/hooks/usePersistentState"; 
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ro } from 'date-fns/locale';
import ViewConfigModal from "@/components/ViewConfigModal";
import ActiveOnStrip from "@/components/ActiveOnStrip";
import Taburi from "@/components/ui/Taburi";
import { BUTON } from "@/components/calendar/stil";
import PageSkeleton from "@/components/ui/PageSkeleton";
import { applyRules, normalizeRules } from '@/lib/viewHelpers';
import { useLanguage } from "@/context/LanguageContext";
import { getLivratStatusSlug } from '@/lib/ibeeIdRules';

registerLocale('ro', ro);

// --- HELPER TEXT ---
const cleanText = (str: string) => {
    if (!str) return "";
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
              .replace(/ă/g, "a").replace(/Ă/g, "A").replace(/â/g, "a").replace(/Â/g, "A")
              .replace(/î/g, "i").replace(/Î/g, "I").replace(/ș/g, "s").replace(/Ș/g, "S")
              .replace(/ț/g, "t").replace(/Ț/g, "T");
};

// --- COMPONENTE DRAG & DROP ---
const SortableTab = ({ view, activeViewId, setActiveViewId, viewCount }: { view: OrderListView; activeViewId: string; setActiveViewId: (id: string) => void; viewCount?: number }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: view.id });
    const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, cursor: 'grab', zIndex: isDragging ? 999 : 'auto' };

    return (
        <div ref={setNodeRef} style={style} {...attributes} {...listeners} className="relative select-none h-full">
             <button type="button" onClick={() => setActiveViewId(view.id)} aria-pressed={activeViewId === view.id} className="tab">
                {view.name}<span className="ml-1.5 font-normal tabular-nums text-slate-500">{typeof viewCount==='number'?new Intl.NumberFormat('ro-RO').format(viewCount):'…'}</span>
             </button>
        </div>
    );
};

/** Cererile, releveele și montajele au o dungă colorată în stânga rândului. */
const culoareRand = (c: ListOrder) => esteCerere(c) ? stareCerere(c) === 'lansata' ? '' : STARI_CERERE[stareCerere(c)].culoare : isSurveyJob(c.id) ? '#0891b2' : esteMontaj(c.id) ? '#7c3aed' : '';
const dunga = (c: ListOrder) => { const culoare = culoareRand(c); return culoare ? { boxShadow: `inset 4px 0 0 ${culoare}` } : undefined; };

const SortableRow = ({ order, highlightColor, children, ...props }: React.HTMLAttributes<HTMLTableRowElement> & { order: ListOrder & { _historyList: boolean }; highlightColor?: string }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: order.id, disabled: !!order._historyList });
    const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 999 : 'auto', position: 'relative' as const };
    let bgClass = 'bg-white';
    let rowStyle = {};
    if (isDragging) { bgClass = 'bg-indigo-50 shadow-xl opacity-90 border-indigo-300 border scale-[1.01]'; } 
    else if (highlightColor && highlightColor !== 'transparent') { rowStyle = { backgroundColor: highlightColor }; bgClass = ''; }

    return (
        <tr ref={setNodeRef} style={{ ...style, ...rowStyle }} data-order-id={order.id} {...attributes} {...props} className={`${props.className} ${bgClass}`}>
            <td className="w-6 cursor-grab touch-none p-1 text-center text-transparent group-hover:text-slate-400 active:cursor-grabbing" style={dunga(order)} {...listeners}>
                <div className="flex justify-center"><GripVertical size={12} /></div>
            </td>
            {React.Children.toArray(children)}
        </tr>
    );
};

// --- HELPERE UI ---
type ListUser = { id: string; table_config?: Record<string, unknown> | string; saved_views?: OrderListView[] };
const CopyableCell = ({ field, cmd, isShiftPressed, onCopyTo, children, className }: { field: CopyableField; cmd: ListOrder; isShiftPressed: boolean; onCopyTo: (targetOrderId: string, field: CopyableField, value: unknown) => void; children: React.ReactNode; className?: string }) => {
    const getValue = () => {
        switch (field) { case 'status': return cmd.status; case 'flux': return cmd.status_flux ?? {}; case 'utilaje': return cmd.tags_utilaje ?? []; case 'echipa': return cmd.tags_persoane ?? []; default: return undefined; }
    };
    return (
        <td
            className={className}
            title={isShiftPressed ? 'Trage pe altă comandă pentru a copia aici' : undefined}
            draggable={isShiftPressed}
            onDragStart={(e) => {
                if (!isShiftPressed) return;
                e.dataTransfer.setData('application/json', JSON.stringify({ field, sourceOrderId: cmd.id, value: getValue() }));
                e.dataTransfer.effectAllowed = 'copy';
                e.stopPropagation();
            }}
            onDragOver={(e) => {
                if (e.dataTransfer.types.includes('application/json')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
                e.stopPropagation();
            }}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                    const data = JSON.parse(e.dataTransfer.getData('application/json'));
                    if (data.field !== field || data.sourceOrderId === cmd.id) return;
                    onCopyTo(cmd.id, data.field, data.value);
                } catch {}
            }}
        >
            {children}
        </td>
    );
};

const statusAprovLabel = (s: string) => { if (s === 'stoc') return 'În stoc'; if (s === 'comandat') return 'Comandat'; return 'Necomandat'; };

// Lista din Centralizator Aprovizionare: citim strict câmpul necesar_aprovizionare de pe comanda (acolo se salvează la „Salvează Modificări”)
const fetchAprovPreview = async (orderId: string): Promise<{ nume: string; status: string }[]> => {
  try {
    const cmd = await pb.collection('comenzi').getOne<{ necesar_aprovizionare?: unknown }>(orderId, { fields: 'necesar_aprovizionare' });
    const rows = procurementPreviewRows(cmd.necesar_aprovizionare);
    return rows.map(row => ({ nume: row.nume, status: statusAprovLabel(row.status) }));
  } catch { return []; }
};

const insignaCerere=(c:ListOrder)=>{const s=stareCerere(c);return {label:numeScurtCerere(s),color:s==='lansata'?'#e2e8f0':STARI_CERERE[s].culoare};};
function getDefaultViews(): OrderListView[] {
  return [
    { id: 'toate', name: 'Toate', static: true, rules: { status_not: ['anulata'] } },
    { id: 'cereri', name: 'Cereri', static: true, rules: { tipologie_is: ['cerere'] } },
    { id: 'cotatii', name: 'Cotații', static: true, rules: { status_is: ['cotatie'] } },
    { id: 'anulate', name: 'Anulate', static: true, rules: { status_is: ['anulata'] } }
  ];
}

const DEFAULT_COL_WIDTHS: Record<string, number> = {
    plan: 30, ibee: 118, client: 170, titlu: 235, agent: 92, flux: 76, logistica: 104, utilaje: 150, echipa: 145, status: 148, prioritate: 96, deadline: 104, livrata_la: 115, aprov: 52, actiuni: 40
};

const LIST_CONFIG_MOBILE_BREAKPOINT = 1024; // px: sub acest prag = mobil/tabletă
const DEFAULT_MOBILE_HIDDEN_COLS = ['flux', 'logistica', 'utilaje', 'echipa', 'prioritate'];

type ListViewConfig = { hiddenCols: string[]; widths: Record<string, number> };
function getDefaultDesktopConfig(): ListViewConfig {
  return { hiddenCols: [], widths: { ...DEFAULT_COL_WIDTHS } };
}
function getDefaultMobileConfig(): ListViewConfig {
  return { hiddenCols: [...DEFAULT_MOBILE_HIDDEN_COLS], widths: { ...DEFAULT_COL_WIDTHS } };
}

type OrdersWorkspaceProps = { embedded?: boolean; calendarReadOnly?: boolean };
function OrdersRowsDnd({ embedded, children, ...props }: React.ComponentProps<typeof DndContext> & { embedded: boolean }) {
  return embedded ? <>{children}</> : <DndContext {...props}>{children}</DndContext>;
}
function ListaComenziContent({ embedded = false, calendarReadOnly = false }: OrdersWorkspaceProps) {
  const { problemOrderIds = [] } = useMachineAlerts();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can, loading: permLoading, homePage } = usePermissions();
  const { t, locale } = useLanguage();

  const [comenzi, setComenzi] = useState<ListOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [listReady,setListReady]=useState(false),[includeArchive,setIncludeArchive]=useState(false),[archiveSelection,setArchiveSelection]=useState<string[]>([]),[archiveBusy,setArchiveBusy]=useState(false),[archiveMessage,setArchiveMessage]=useState('');
  const [currentUser, setCurrentUser] = useState<ListUser | null>(null);

  const [nasRoot, setNasRoot] = useState("Z:"); 

  const [statusesList, setStatusesList] = useState<OrderOption[]>([]);
  const [prioritiesList, setPrioritiesList] = useState<OrderOption[]>([]);
  const [agentiList, setAgentiList] = useState<SalesAgent[]>([]);
  const [globalTags, setGlobalTags] = useState<OrderTag[]>([]);

  const [views, setViews] = useState<OrderListView[]>(getDefaultViews());
  const [activeViewId, setActiveViewId] = usePersistentState('comenzi_active_view', 'toate');
  
  const [highlights, setHighlights] = useState<Record<string, string>>({});
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const [grayscaleMode, setGrayscaleMode] = useState(false);
  const [exportLimit, setExportLimit] = useState<number | string>(50);
  
  const [currentPage, setCurrentPage] = usePersistentState('comenzi_current_page', 1);
  const ITEMS_PER_PAGE = 50;

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingView, setEditingView] = useState<OrderListView | null>(null);

  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);
  const [configDesktop, setConfigDesktop] = useState<ListViewConfig>(getDefaultDesktopConfig);
  const [configMobile, setConfigMobile] = useState<ListViewConfig>(getDefaultMobileConfig);

  const desktopOnPhone = useMobileDesktop(), mobileConfig = isMobileOrTablet && !desktopOnPhone;
  const hiddenCols = mobileConfig ? configMobile.hiddenCols : configDesktop.hiddenCols;
  const configuredWidths = mobileConfig ? configMobile.widths : configDesktop.widths;
  const colWidths = useMemo(() => {
    if (!desktopOnPhone) return { ...configuredWidths, ibee: Math.max(116, Number(configuredWidths.ibee) || 0) };
    const minimums: Record<string, number> = { plan: 30, ibee: 124, client: 220, titlu: 300, agent: 48, flux: 68, logistica: 96, utilaje: 160, echipa: 150, status: 110, prioritate: 96, deadline: 134, aprov: 96 };
    return Object.fromEntries(Object.entries(DEFAULT_COL_WIDTHS).map(([id, fallback]) => [id, Math.max(minimums[id] || fallback, Number(configuredWidths[id]) || fallback)]));
  }, [desktopOnPhone, configuredWidths]);
  const sortare = useRef<HTMLDetailsElement>(null);
  const colWidthsRef = useRef(DEFAULT_COL_WIDTHS);
  const isMobileOrTabletRef = useRef(false);
  isMobileOrTabletRef.current = mobileConfig;
  const resizingRef = useRef<{ key: string, startX: number, startWidth: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${LIST_CONFIG_MOBILE_BREAKPOINT - 1}px)`);
    const handler = () => setIsMobileOrTablet(mq.matches);
    handler();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => { colWidthsRef.current = colWidths; }, [colWidths]);

  const [searchTerm, setSearchTerm] = useState("");
  const filtersCollapsible = useAppFeature('ordersCollapsibleFilters');
  const [filtersCollapsed, setFiltersCollapsed] = usePersistentState(`orders-filters-collapsed:${embedded ? 'calendar' : 'page'}:${pb.authStore.record?.id || 'default'}`, false);
  const hideFilters = filtersCollapsible && filtersCollapsed;
  const [deepSearch, setDeepSearch] = useState(false); 
  const [sortConfig, setSortConfig] = useState<{key: string, dir: 'asc' | 'desc'}>({ key: 'custom', dir: 'asc' });
  
  const [contextMenu, setContextMenu] = useState<{ id: string, x: number, y: number } | null>(null);
  const articlePreviewEnabled=useAppFeature('orderArticlePreview');
  const [hoverTooltip, setHoverTooltip] = useState<{visible: boolean, x: number, y: number, data: ListOrder, type?: 'aprov' | 'details'} | null>(null);
  const [aprovTooltipContent, setAprovTooltipContent] = useState<{ orderId: string; items: { nume: string; status: string }[] } | null>(null);
  const [aprovPreviewPinned, setAprovPreviewPinned] = useState<{ orderId: string; data: ListOrder; x: number; y: number } | null>(null);
  const aprovTooltipScrollRef = useRef<HTMLUListElement>(null);
  const hoveredOrderRef = useRef<{ id: string; data: ListOrder; x: number; y: number } | null>(null);
  const [orderIdsWithPersonalTasks, setOrderIdsWithPersonalTasks] = useState<Set<string>>(new Set());
  const [orderIdsWithAprovizionare, setOrderIdsWithAprovizionare] = useState<Set<string>>(new Set());
  const [isShiftPressed, setIsShiftPressed] = useState(false);
  const [markingLivrataId, setMarkingLivrataId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setIsShiftPressed(true);
      if (e.altKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        setAprovPreviewPinned((prev) => {
          if (prev) return null;
          const h = hoveredOrderRef.current;
          if (h) return { orderId: h.id, data: h.data, x: h.x + 20, y: h.y + 20 };
          return null;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === 'Shift') setIsShiftPressed(false); };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, []);

  const previewOrderId = aprovPreviewPinned?.orderId;
  useEffect(() => {
    if (!previewOrderId) return;
    let active = true;
    fetchAprovPreview(previewOrderId).then(items => {
      if (active) setAprovTooltipContent({ orderId: previewOrderId, items });
    });
    return () => { active = false; };
  }, [previewOrderId]);

  useEffect(() => {
    if (!aprovPreviewPinned) return;
    const onWheel = (e: WheelEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const overRow = el?.closest?.('[data-order-id]');
      const overTooltip = el?.closest?.('[data-aprov-tooltip]');
      if (overRow?.getAttribute('data-order-id') === aprovPreviewPinned.orderId || overTooltip) {
        const scrollEl = aprovTooltipScrollRef.current;
        if (scrollEl) {
          scrollEl.scrollTop += e.deltaY;
          e.preventDefault();
        }
      }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [aprovPreviewPinned]);

  const copyFieldToOrder = async (targetOrderId: string, field: CopyableField, value: unknown) => {
    const payload = orderCopyPatch(field, value);
    if (!payload) return;
    try {
      await pb.collection('comenzi').update(targetOrderId, payload);
      setComenzi(prev => prev.map(c => c.id === targetOrderId ? { ...c, ...payload } : c));
      fetchOrders();
    } catch (e) { console.error('Copy field failed:', e); }
  };


  const archiveData=useOrdersArchiveData({ready:listReady,views,activeViewId,statuses:statusesList,user:currentUser,page:currentPage,search:searchTerm,deep:deepSearch,sort:sortConfig,includeArchive,setOrders:setComenzi,setPage:setCurrentPage,setLoading});
  const changeView=(id:string)=>{setCurrentPage(1);setArchiveSelection([]);setIncludeArchive(false);setActiveViewId(id);};
  const handleMarkLivrata = async (cmdId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const slug = getLivratStatusSlug(statusesList);
    setMarkingLivrataId(cmdId);
    try {
      const saved=await pb.collection('comenzi').update(cmdId, { status: slug });
      archiveData.refresh();
      await syncCalendarChecks(pb, cmdId, slug, statusesList);
      setComenzi((prev) =>
        prev.map((c) => (c.id === cmdId ? { ...c, ...saved } : c))
      );
    } catch (err) {
      alert(t('save_error_label') + ': ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setMarkingLivrataId(null);
    }
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const tagColorMap = useMemo(() => { const map: Record<string, string> = {}; globalTags.forEach(tag => map[tag.nume] = tag.culoare); return map; }, [globalTags]);

  const fetchOrders = archiveData.refresh;

  useEffect(() => {
    async function init() {
        try {
            const user: ListUser | null = pb.authStore.model;
            setCurrentUser(user);
            if (user) {
                const savedSort = localStorage.getItem(`vertex_sort_${user.id}`);
                if (savedSort) { try { setSortConfig(JSON.parse(savedSort)); } catch {} }
                try {
                    if(user.table_config) {
                        const prefs = typeof user.table_config === 'string' ? JSON.parse(user.table_config) : user.table_config;
                        if (prefs.listConfigDesktop) {
                          setConfigDesktop({ hiddenCols: prefs.listConfigDesktop.hiddenCols ?? [], widths: { ...DEFAULT_COL_WIDTHS, ...prefs.listConfigDesktop.widths } });
                        } else if (prefs.hiddenCols || prefs.widths) {
                          setConfigDesktop({ hiddenCols: prefs.hiddenCols ?? [], widths: { ...DEFAULT_COL_WIDTHS, ...prefs.widths } });
                        }
                        if (prefs.listConfigMobile) {
                          setConfigMobile({ hiddenCols: prefs.listConfigMobile.hiddenCols ?? [], widths: { ...DEFAULT_COL_WIDTHS, ...prefs.listConfigMobile.widths } });
                        }
                        if(prefs.highlights) setHighlights(prefs.highlights);
                        if(prefs.customOrder) setCustomOrder(prefs.customOrder);
                        if(prefs.grayscaleMode !== undefined) setGrayscaleMode(prefs.grayscaleMode);
                    }
                } catch {}
            }
            try { const settings = await pb.collection('app_settings').getFirstListItem(''); if (settings && settings.nas_path) setNasRoot(settings.nas_path); } catch {}
            const [sList, pList, aList, tList] = await Promise.all([
                pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine' }),
                pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine' }),
                pb.collection('agenti_vanzari').getFullList<SalesAgent>({ sort: 'nume' }),
                pb.collection('global_tags').getFullList<OrderTag>()
            ]);
            setStatusesList(sList); setPrioritiesList(pList); setAgentiList(aList); setGlobalTags(tList);
            
            let currentViews = getDefaultViews();
            if (user && user.saved_views && Array.isArray(user.saved_views) && user.saved_views.length > 0) {
                currentViews = user.saved_views.map((v) => ({ ...v, rules: normalizeRules(v.rules) }));
            }
            setViews(ensureOrderHistoryViews(currentViews,sList.map(status=>({slug:status.slug,nume:status.nume}))));setListReady(true); 
        } catch(e) { console.error("Err init:", e); setLoading(false); }
    }
    init();
  }, []);

  const orderSync = useRef<ReturnType<typeof visibleRefresh> | null>(null);
  useEffect(() => {
    if (!listReady || archiveBusy) return;
    const sync = visibleRefresh(fetchOrders, 500);
    orderSync.current = sync;
    const subscription = pb.collection('comenzi').subscribe('*', sync.schedule).catch(() => null);
    return () => {
      orderSync.current = null;
      sync.stop();
      void subscription.then(stop => stop?.()).catch(() => {});
    };
  }, [archiveBusy, fetchOrders, listReady]);
  useEffect(() => {
    orderSync.current?.setBusy(loading);
  }, [loading, archiveBusy, fetchOrders, listReady]);

  useEffect(() => {
    const uid = currentUser?.id;
    if (!uid) return;
    const sync = visibleRefresh(async signal => {
      if (pb.authStore.record?.id !== uid) return;
      const tasks = await pb.collection('personal_tasks').getFullList<OrderTask>({
        filter: `user="${uid}"`, fields:'comanda', signal, requestKey:null,
      });
      if (signal.aborted || pb.authStore.record?.id !== uid) return;
      const ids = new Set(tasks.map(task => task.comanda).filter(Boolean));
      setOrderIdsWithPersonalTasks(old => old.size === ids.size && [...old].every(id => ids.has(id)) ? old : ids);
    }, 150);
    const subscription = pb.collection('personal_tasks').subscribe('*', sync.schedule).catch(() => null);
    sync.schedule();
    return () => {
      sync.stop();
      void subscription.then(stop => stop?.()).catch(() => {});
    };
  }, [currentUser?.id]);

  const activateFromUrl = React.useEffectEvent((id: string) => setActiveViewId(id));
  // --- FILTRARE DIN URL (VIEW ID) ---
  useEffect(() => {
      const viewIdParam = searchParams.get('viewId');
      if (viewIdParam) {
          const timer = setTimeout(() => {
              activateFromUrl(viewIdParam);
              if (typeof window !== 'undefined') {
                 sessionStorage.setItem('persistent_state_comenzi_active_view', JSON.stringify(viewIdParam));
              }
          }, 100);
          return () => clearTimeout(timer);
      }
  }, [searchParams]);

  const saveUserPrefs = useCallback(async (partialPrefs: Record<string, unknown>) => { if(!currentUser) return; const currentPrefs = currentUser.table_config && typeof currentUser.table_config === 'object' ? currentUser.table_config : {}; const finalPrefs = { ...currentPrefs, ...partialPrefs }; setCurrentUser(prev => prev ? { ...prev, table_config: finalPrefs } : prev); try { await pb.collection('users').update(currentUser.id, { table_config: finalPrefs }); } catch {} }, [currentUser]);

  // Buton "Sarcinile mele" (din meniul contextual pe comanda) => creează un task personal legat de comanda respectivă.
  const createPersonalTaskForOrder = async (orderId: string) => {
    try {
      const uid = pb.authStore.model?.id || currentUser?.id;
      if (!uid) {
        alert("Trebuie să fii logat pentru a crea un task.");
        return;
      }

      // Prevenim duplicate (dacă există deja un task pentru această comanda).
      if (orderIdsWithPersonalTasks.has(orderId)) {
        router.push("/personal-tasks");
        return;
      }

      const order = comenzi.find((c) => c.id === orderId);
      const titlu = order?.titlu || "(fără titlu)";

      await pb.collection("personal_tasks").create({
        user: uid,
        titlu,
        comanda: orderId,
        prioritate: "medie",
        done: false,
      });

      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
      router.push("/personal-tasks");
    } catch (e) {
      console.error(e);
      alert(e instanceof Error && e.message || "Eroare la crearea task-ului personal.");
    }
  };
  const toggleColumn = (colId: string) => {
    const newHidden = hiddenCols.includes(colId) ? hiddenCols.filter(c => c !== colId) : [...hiddenCols, colId];
    if (mobileConfig) {
      setConfigMobile(m => ({ ...m, hiddenCols: newHidden }));
      saveUserPrefs({ listConfigMobile: { ...configMobile, hiddenCols: newHidden } });
    } else {
      setConfigDesktop(d => ({ ...d, hiddenCols: newHidden }));
      saveUserPrefs({ listConfigDesktop: { ...configDesktop, hiddenCols: newHidden } });
    }
  };
  const toggleGrayscale = () => { const newVal = !grayscaleMode; setGrayscaleMode(newVal); saveUserPrefs({ grayscaleMode: newVal }); };
  const toggleHighlight = (orderId: string) => { const COLORS = ['transparent', '#dcfce7', '#fef9c3', '#fee2e2']; const currentColor = highlights[orderId] || 'transparent'; let nextIndex = COLORS.indexOf(currentColor) + 1; if(nextIndex >= COLORS.length) nextIndex = 0; const newColor = COLORS[nextIndex]; const newHighlights = { ...highlights }; if(newColor === 'transparent') delete newHighlights[orderId]; else newHighlights[orderId] = newColor; setHighlights(newHighlights); saveUserPrefs({ highlights: newHighlights }); };
  
  // DEFINE FUNCTIONS BEFORE USE
  const handleSort = (key: string) => { setCurrentPage(1); const newConfig = { key, dir: sortConfig.key === key && sortConfig.dir === 'asc' ? 'desc' : 'asc' } as const; setSortConfig(newConfig); if (currentUser) { localStorage.setItem(`vertex_sort_${currentUser.id}`, JSON.stringify(newConfig)); } };

  const handleRowMouseMove = (e: React.MouseEvent, cmd: ListOrder) => {
    hoveredOrderRef.current = { id: cmd.id, data: cmd, x: e.clientX, y: e.clientY };
    if (articlePreviewEnabled && e.ctrlKey) {
      setHoverTooltip({ visible: true, x: e.clientX + 20, y: e.clientY + 20, data: cmd, type: 'details' });
    } else {
      if (hoverTooltip?.visible) setHoverTooltip(null);
    }
  };
  const handleRowMouseLeave = () => {
    hoveredOrderRef.current = null;
    setHoverTooltip(null);
  };
  const handleDelete = async (id: string, titlu: string, client: string, ibee: string) => { if(esteMontaj(id)){if(!confirm(`Ștergi montajul „${titlu}”, cu pozele, semnătura și programările lui? Comanda legată rămâne.`))return;try{await apel(`/api/montaje/${id}/sterge`,{});setComenzi(prev=>prev.filter(c=>c.id!==id));}catch(e){alert((e as Error).message);}return;} const rand=comenzi.find(c=>c.id===id);if(rand&&esteCerere(rand)){if(!confirm(intrebareCerere(titlu)))return;try{await comercial(`cereri/${rand.cerere_ref}/sterge`);setComenzi(prev=>prev.filter(c=>c.id!==id));}catch(e){alert((e as Error).message);}return;} if(isSurveyJob(id)){if(!confirm(`Ștergi releveul „${titlu}”, fotografiile și programările lui? Comanda mamă rămâne păstrată.`))return;try{await deleteSurveyJob(id);setComenzi(prev=>prev.filter(c=>c.id!==id));}catch(e){alert((e as Error).message);}return;} if(!confirm(`${t('confirm_delete_order')} "${titlu}"?`)) return; const safeRoot = nasRoot.trim(); const safeClient = (client || "Client_Necunoscut").replace(/[|&;$%@"<>()+,]/g, "").trim(); const safeOrderName = `${ibee ? ibee + ' - ' : ''}${titlu}`.replace(/[|&;$%@"<>()+,]/g, "").trim(); const deleteFiles = confirm(`${t('confirm_delete_folders')}\n(${safeRoot}\\${safeClient}\\...)\n\n[OK] = ${t('yes')}, șterge tot\n[Cancel] = ${t('no')}, doar redenumește (Arhivează)`); try { if (deleteFiles) { window.open(`vertex:delete:${safeRoot};${safeClient};${safeOrderName}`, '_self'); } else { window.open(`vertex:archive:${safeRoot};${safeClient};${safeOrderName}`, '_self'); } await pb.collection('comenzi').delete(id); setComenzi(prev => prev.filter(c => c.id !== id)); } catch(err) { alert(t('error_delete_msg') + ": " + (err instanceof Error ? err.message : String(err))); } };
  const handleContextMenu = (e: React.MouseEvent, orderId: string) => { e.preventDefault(); if(lucrareTeren(orderId)){router.push(paginaTeren(orderId));return;} const rand=comenzi.find(c=>c.id===orderId);if(rand&&esteCerere(rand)){router.push(adresaComanda(rand));return;} if (can('meniu_contextual') === 'none') return; setContextMenu({ id: orderId, x: e.clientX, y: e.clientY }); };
  const touchMenuRoot = useOrderTouchMenu((id, x, y) => { const rand = comenzi.find(c => c.id === id); if (rand && esteCerere(rand)) router.push(adresaComanda(rand)); else if (can('meniu_contextual') !== 'none') setContextMenu({ id, x, y }); });

  const handleExportPDF = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('@/lib/limba/jspdf'), import('@/lib/limba/autotable')]);
    const doc = new jsPDF('l', 'mm', 'a4');
    const limit = Math.max(1,Math.min(500,Number(exportLimit)||50));
    let dataToExport = filteredAndSortedOrders.slice(0, limit);
    if(archiveData.serverMode){
      try{dataToExport=[];let page=1,totalPages=1;do{const result=await pb.collection('comenzi').getList<ListOrder>(page,Math.min(500,limit),{filter:orderHistoryFilter(views.find(v=>v.id===activeViewId)||views[0],statusesList,{archiveReady:archiveData.archiveReady,includeArchive,search:searchTerm,deep:deepSearch,user:currentUser ?? undefined}),sort:orderHistorySort(sortConfig.key,sortConfig.dir,archiveData.deliveryReady),expand:'agent_vanzari_ref,tags_utilaje,tags_persoane',requestKey:null});dataToExport.push(...result.items);totalPages=result.totalPages;page++;}while(page<=totalPages&&dataToExport.length<limit);dataToExport=dataToExport.slice(0,limit);}catch(error){alert('Exportul nu a putut fi pregătit. '+(error as Error).message);return;}
    }
    const userId = pb.authStore.model?.id;
    const personalTasksByOrder: Record<string, OrderTask[]> = {};
    if (userId) {
      try {
        const orderIds = dataToExport.map((c) => c.id);
        const ptList = await pb.collection('personal_tasks').getFullList<OrderTask>({ filter: `user="${userId}"`, sort: 'created' });
        ptList.forEach((t) => { if (t.comanda && orderIds.includes(t.comanda)) { if (!personalTasksByOrder[t.comanda]) personalTasksByOrder[t.comanda] = []; personalTasksByOrder[t.comanda].push(t); } });
      } catch {}
    }
    const headRow = ['#', 'IBEE', 'Client', 'Lucrare', 'Agent', 'Status', 'Deadline', 'Prod.', 'Ordine', 'Estimare timp'];
    const pageH = doc.internal.pageSize.getHeight();
    const colWidths = [10, 18, 38, 58, 24, 20, 24, 14, 20, 31];
    const tableOpts = {
      styles: { fontSize: 8, lineColor: [0, 0, 0] as [number, number, number], lineWidth: 0.35 },
      headStyles: { fillColor: [66, 66, 66] as [number, number, number] },
      theme: 'grid' as const,
      rowPageBreak: 'avoid' as const,
      margin: { left: 8, right: 8 },
      columnStyles: headRow.reduce<Record<number, { cellWidth: number }>>((acc, _, i) => ({ ...acc, [i]: { cellWidth: colWidths[i] } }), {}),
    };
    let startY = 10;
    dataToExport.forEach((cmd: ListOrder, index: number) => {
      const tip = cmd.tip_deadline || 'fix';
      const deadlineCell = tip === 'tbd' ? 'TBD' : (tip === 'fix' || tip === 'estimat' || tip === 'in_transe') && cmd.termen_limita ? new Date(cmd.termen_limita).toLocaleDateString('ro-RO') : '';
      const orderRows: RowInput[] = [];
      orderRows.push([ index + 1, cmd.ibee_id || cmd.numar || '-', cleanText(cmd.client), cleanText(cmd.titlu), cleanText(cmd.expand?.agent_vanzari_ref?.nume || '-'), cleanText(cmd.status), deadlineCell, cmd.in_productie ? 'DA' : 'NU', '', '' ]);
      const tasks = personalTasksByOrder[cmd.id] || [];
      tasks.forEach((t) => {
        const symbol = t.done ? '\u25A0' : '\u2022';
        orderRows.push([{ content: `  ${symbol} ${cleanText(t.text)}`, colSpan: 10, styles: { fontSize: 7, textColor: [60, 60, 60], fillColor: [248, 250, 252], cellPadding: 1, halign: 'left', font: 'times', fontStyle: 'normal' } }]);
      });
      const utilaje = (cmd.tags_utilaje || []).join(', ');
      const oameni = (cmd.tags_persoane || []).join(', ');
      let logistica = '';
      if (cmd.montaj) logistica = `Montaj: ${cmd.info_montaj || ''}`;
      else if (cmd.livrare_curier) logistica = `Curier: ${cmd.info_livrare || ''}`;
      else if (cmd.info_livrare === 'RIDICARE') logistica = 'Ridicare Sediu';
      else if (cmd.info_livrare) logistica = `Livrare: ${cmd.info_livrare}`;
      const detailsText = `Departamente: ${utilaje || '-'}  |  Echipa: ${oameni || '-'}  |  Logistica: ${logistica || '-'}`;
      orderRows.push([{ content: cleanText(detailsText), colSpan: 10, styles: { fontSize: 7, textColor: [80, 80, 80], fillColor: [240, 240, 240], cellPadding: 1, halign: 'left', fontStyle: 'italic' } }]);
      if (startY > pageH - 40) { doc.addPage('a4', 'landscape'); startY = 10; }
      const isFirst = index === 0;
      autoTable(doc, {
        ...tableOpts,
        head: isFirst ? [headRow] : undefined,
        body: orderRows,
        startY,
      });
      startY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    });
    const today = new Date().toLocaleDateString('ro-RO').replace(/\./g, '-');
    doc.save(`Comenzi_Craftelis_${today}.pdf`);
  };
  const startResize = (e: React.MouseEvent, key: string) => { e.preventDefault(); resizingRef.current = { key, startX: e.clientX, startWidth: colWidthsRef.current[key] || 100 }; document.addEventListener('mousemove', handleResizeMove); document.addEventListener('mouseup', handleResizeUp); document.body.style.cursor = 'col-resize'; };
  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!resizingRef.current) return;
    const { key, startX, startWidth } = resizingRef.current;
    const delta = e.clientX - startX;
    const newWidth = Math.max(15, startWidth + delta);
    colWidthsRef.current = { ...colWidthsRef.current, [key]: newWidth };
    if (isMobileOrTabletRef.current) setConfigMobile(m => ({ ...m, widths: { ...m.widths, [key]: newWidth } }));
    else setConfigDesktop(d => ({ ...d, widths: { ...d.widths, [key]: newWidth } }));
  }, []);
  const handleResizeUp = useCallback(() => {
    if (!resizingRef.current) return;
    document.removeEventListener('mousemove', handleResizeMove);
    document.removeEventListener('mouseup', handleResizeUp);
    document.body.style.cursor = 'default';
    const payload = isMobileOrTabletRef.current
      ? { listConfigMobile: { ...configMobile, widths: { ...colWidthsRef.current } } }
      : { listConfigDesktop: { ...configDesktop, widths: { ...colWidthsRef.current } } };
    saveUserPrefs(payload);
    resizingRef.current = null;
  }, [handleResizeMove, saveUserPrefs, configDesktop, configMobile]);
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const moved = dropIndices(filteredAndSortedOrders, active.id, over?.id);
    if (!moved) return;
    const visible = arrayMove(filteredAndSortedOrders, moved.from, moved.to).map(order => order.id);
    const visibleIds = new Set(visible);
    const nextOrder = [...visible, ...customOrder.filter(id => !visibleIds.has(id))];
    setCustomOrder(nextOrder);
    void saveUserPrefs({ customOrder: nextOrder });
    const sort = { key: 'custom', dir: 'asc' } as const;
    setSortConfig(sort);
    if (currentUser) localStorage.setItem('vertex_sort_' + currentUser.id, JSON.stringify(sort));
  };
  const handleTabDragEnd = ({ active, over }: DragEndEvent) => {
    const moved = dropIndices(views, active.id, over?.id);
    if (!moved) return;
    const nextViews = arrayMove(views, moved.from, moved.to);
    setViews(nextViews);
    if (currentUser) pb.collection('users').update(currentUser.id, { saved_views: nextViews }).catch(console.error);
  };
  
  const filteredAndSortedOrders = useMemo(() => { 
      if(archiveData.serverMode)return comenzi;
      const currentView = views.find(v => v.id === activeViewId) || views[0]; 
      if (!currentView) return []; 
      let list = comenzi.filter(c => applyRules(c, currentView.rules, currentUser));
      if (searchTerm) { const lower = searchTerm.toLowerCase(); list = list.filter(c => { const basicMatch = (c.titlu && c.titlu.toLowerCase().includes(lower)) || (c.client && c.client.toLowerCase().includes(lower)) || [c.ibee_id, c.numar, c.expand?.cerere_ref?.numar].some(n => n && n.toLowerCase().includes(lower)); if (basicMatch) return true; if (deepSearch) { const descMatch = c.descriere && c.descriere.toLowerCase().includes(lower); const itemsMatch = c.elemente_oferta && Array.isArray(c.elemente_oferta) && c.elemente_oferta.some((el) => el.denumire && el.denumire.toLowerCase().includes(lower)); return descMatch || itemsMatch; } return false; }); }
      if (sortConfig.key === 'custom') { if (customOrder.length > 0) { const orderMap = new Map(customOrder.map((id, index) => [id, index])); list.sort((a, b) => { const indexA = orderMap.has(a.id) ? orderMap.get(a.id)! : 9999999; const indexB = orderMap.has(b.id) ? orderMap.get(b.id)! : 9999999; return indexA - indexB; }); } } else { list.sort((a, b) => { const valA = orderSortValue(a, sortConfig.key); const valB = orderSortValue(b, sortConfig.key); if (valA < valB) return sortConfig.dir === 'asc' ? -1 : 1; if (valA > valB) return sortConfig.dir === 'asc' ? 1 : -1; return 0; }); } return list;
  }, [comenzi, activeViewId, views, searchTerm, deepSearch, sortConfig, customOrder, currentUser,archiveData.serverMode]);
  
  const totalPages = archiveData.serverMode?archiveData.totals.totalPages:Math.ceil(filteredAndSortedOrders.length / ITEMS_PER_PAGE);
  const paginatedOrders = useMemo(() => {if(archiveData.serverMode)return filteredAndSortedOrders; const start = (currentPage - 1) * ITEMS_PER_PAGE; return filteredAndSortedOrders.slice(start, start + ITEMS_PER_PAGE); }, [filteredAndSortedOrders, currentPage,archiveData.serverMode]);

  const estimatesFilter = can('coloana_aprov') !== 'none' && !hiddenCols.includes('aprov')
    ? pageEstimateFilter(paginatedOrders.map(row => row.id)) : '';
  useEffect(() => {
    if (!estimatesFilter) return;
    const controller = new AbortController();
    const {signal} = controller;
    const timer = setTimeout(async () => {
      try {
        const estimates = await pb.collection('estimari').getFullList<OrderEstimate>({
          filter: estimatesFilter, expand: 'articol_id',
          fields: 'expand.articol_id.comanda_id,json_materiale,json_procese,json_ambalare',
          signal, requestKey: null,
        });
        if (signal.aborted) return;
        const ids = new Set<string>();
        for (const est of estimates) {
          const id = est.expand?.articol_id?.comanda_id;
          if (id && (est.json_materiale?.length || est.json_procese?.length || est.json_ambalare?.length)) ids.add(id);
        }
        setOrderIdsWithAprovizionare(ids);
      } catch {
        if (!signal.aborted) console.warn('[orders] Procurement indicators unavailable');
      }
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [estimatesFilter, comenzi]);
  const viewCounts=archiveData.counts;
  const openNewViewModal = () => { setEditingView({ id: `view_${Date.now()}`, name: t('tab_new'), rules: normalizeRules({}) }); setShowConfigModal(true); };
  const openEditViewModal = (view: OrderListView) => { const safeView = structuredClone(view); safeView.rules = normalizeRules(safeView.rules); setEditingView(safeView); setShowConfigModal(true); };
  const saveView = async () => {
    if (!editingView?.name) return alert(t('name_required'));
    const newViews = [...views];
    const existingIdx = newViews.findIndex(v => v.id === editingView.id);
    if (existingIdx >= 0) newViews[existingIdx] = { ...editingView, name: editingView.name.trim() };
    else newViews.push({ ...editingView, name: editingView.name.trim() });
    setViews(newViews);
    setShowConfigModal(false);
    setEditingView(null);
    if (existingIdx < 0) setActiveViewId(editingView.id);
    if (currentUser) {
      try {
        const payload = newViews;
        await pb.collection('users').update(currentUser.id, { saved_views: payload });
        setCurrentUser(prev => prev ? { ...prev, saved_views: payload } : prev);
      } catch (e) {
        console.error('saveView', e);
        alert(t('save_error_label') + (e instanceof Error && e.message ? ': ' + e.message : ''));
      }
    }
  };
  const deleteView = async (id: string) => { const scos = views.find(v => v.id === id), newViews = views.filter(v => v.id !== id); setViews(newViews); if (activeViewId === id && newViews.length > 0) setActiveViewId(newViews[0].id); if (!currentUser) return; const scrie = (v: typeof views) => pb.collection('users').update(currentUser.id, { saved_views: v }); await scrie(newViews); anunta(`Tabul „${scos?.name || ''}” a fost șters`, async () => { await scrie(views); setViews(views); setActiveViewId(activeViewId); }); };
  
  // UI COMPONENTS DEFINED IN SCOPE (FIX ERROR)
  const renderTags = (list: string[], expanded?: OrderTag[]) => (expanded && expanded.length > 0 ? expanded : list.map(n => ({nume: n, culoare: tagColorMap[n]}))).map((t, i: number) => <span data-ui-type="ordersDetails" key={i} className="inline-flex max-w-full items-center gap-1.5 text-[13px] leading-5 text-slate-800" title={t.nume}><span className="h-3 w-[3px] shrink-0 rounded-sm" style={{ backgroundColor: grayscaleMode ? '#94a3b8' : (t.culoare || '#94a3b8') }}/><span className="truncate">{t.nume}</span></span>);
  const getBadgeStyle = (slug: string, type: 'status'|'priority') => { const def = (type === 'status' ? statusesList : prioritiesList).find(x => x.slug === slug); return def ? { label: def.nume, color: def.culoare } : { label: slug, color: '#ccc' }; };
  const SortBtn = ({ label, sortKey }: { label: string, sortKey: string }) => { const ales = sortConfig.key === sortKey, blocat = archiveData.serverMode && sortKey === 'custom'; return <button type="button" disabled={blocat} aria-pressed={ales} title={blocat ? 'Istoricul se sortează pe server; ordinea manuală rămâne disponibilă pentru comenzile active.' : undefined} onClick={() => handleSort(sortKey)} className={`flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-slate-100 disabled:opacity-40 ${ales ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{label}{ales && (sortConfig.dir === 'asc' ? <ArrowUp size={14}/> : <ArrowDown size={14}/>)}</button>; };
  const titluComanda = (cmd: ListOrder) => <span className="block text-[13px] leading-snug"><Link draggable={false} href={adresaComanda(cmd)} prefetch={false} onDoubleClick={e => e.stopPropagation()} className={`legatura-rand ${hiddenCols.includes('client') ? 'font-medium text-slate-900' : 'text-slate-600'}`} data-ui-type="ordersTitle" title={cmd.titlu}>{cmd.titlu || '—'}</Link>{cmd.este_ferma && <span className="ml-1.5 whitespace-nowrap text-xs font-medium text-green-700">{t('farm_badge')}</span>}</span>;
  const numeScurt = (nume: string) => { const p = nume.trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : nume; };
  const renderDeadline = (cmd: ListOrder) => <OrderDeadline order={esteCerere(cmd) && cmd.expand?.cerere_ref?.deadline ? { ...cmd, termen_limita: cmd.expand.cerere_ref.deadline, tip_deadline: 'fix' } : cmd} statuses={statusesList} t={t}/>;
  const ResizableHeader = ({ id, label }: { id: string, label: string|React.ReactNode }) => { if (hiddenCols.includes(id)) return null; const w = latime(id); return ( <th data-tour={`orders-column-${id}`} data-ui-type="ordersHead" className="group relative overflow-hidden px-2 py-2 align-middle text-[13px] font-medium text-slate-500" style={{ width: w, maxWidth: w, minWidth: w }}><div className="relative flex h-full w-full items-center"><span className="block w-full truncate text-left">{label}</span><button type="button" aria-label="Ascunde coloana" title="Ascunde coloana" onClick={() => toggleColumn(id)} className="absolute right-0 top-1/2 z-20 -translate-y-1/2 bg-slate-100 p-1 opacity-0 transition hover:text-red-700 focus-visible:opacity-100 group-hover:opacity-100"><EyeOff size={13}/></button></div><div onMouseDown={(e) => startResize(e, id)} className="absolute bottom-0 right-0 top-0 z-10 w-1 cursor-col-resize transition-colors hover:bg-indigo-500"/></th> ); };
  const getLogisticsInfo = (cmd: ListOrder) => { const icon = (I: typeof Truck) => <I size={15} className="shrink-0 text-slate-500"/>; if(cmd.montaj) return { icon: icon(Hammer), label: t('assembly_label'), info: cmd.info_montaj }; if(cmd.livrare_curier) return { icon: icon(Package), label: t('courier'), info: cmd.info_livrare }; if(cmd.info_livrare === 'RIDICARE') return { icon: icon(Store), label: t('pickup'), info: '' }; if(cmd.info_livrare) return { icon: icon(Truck), label: t('delivery'), info: cmd.info_livrare }; return { icon: null, label: '—', info: '' }; };

  const viewDisplayName = (v: OrderListView) => v.id === 'toate' ? t('view_all') : v.id === 'cotatii' ? t('view_quotes') : v.id === 'anulate' ? t('view_cancelled') : v.name || v.id;
  const listaPerm = can('lista_comenzi');
  const deliveredOnlyView=!!(views.find(v=>v.id===activeViewId)||views[0])?.rules?.archive_only||isDeliveredOnlyView((views.find(v=>v.id===activeViewId)||views[0])?.rules,statusesList);
  const deliveryDate=(value?:string)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleDateString('ro-RO'):'—';
  const restoreColumns=()=>{if(mobileConfig){setConfigMobile(m=>({...m,hiddenCols:[]}));void saveUserPrefs({listConfigMobile:{...configMobile,hiddenCols:[]}});}else{setConfigDesktop(d=>({...d,hiddenCols:[]}));void saveUserPrefs({listConfigDesktop:{...configDesktop,hiddenCols:[]}});}};
  const columnLabels:Record<string,string>={plan:'Planificare',ibee:'Număr',client:'Client',titlu:'Titlu',agent:'Agent',flux:'Flux',logistica:'Logistică',utilaje:'Departamente',echipa:'Echipă',status:'Status',prioritate:'Prioritate',deadline:'Deadline',livrata_la:'Data livrare (taburi Livrate)',aprov:'Aprovizionare'};
  const historyView=(views.find(v=>v.id===activeViewId)||views[0]),archiveOnly=!!historyView?.rules?.archive_only;
  const toggleArchiveSelection=(id:string)=>setArchiveSelection(previous=>previous.includes(id)?previous.filter(value=>value!==id):[...previous,id]);
  const runArchive=async(all=false)=>{
    if(archiveBusy||loading||archiveData.searchPending||!archiveData.archiveReady||can('lista_comenzi')!=='edit')return;
    setArchiveBusy(true);setArchiveMessage('Se pregătește lista…');
    try{
      let ids=archiveSelection;
      if(all){ids=[];let page=1,totalPages=1;do{const result=await pb.collection('comenzi').getList(page,500,{filter:orderHistoryFilter(historyView,statusesList,{archiveReady:true,includeArchive:false,search:searchTerm,deep:deepSearch,user:currentUser ?? undefined}),fields:'id',sort:'id',requestKey:null});ids.push(...result.items.map(row=>row.id));totalPages=result.totalPages;page++;}while(page<=totalPages);}
      if(!ids.length){setArchiveMessage('Nu sunt comenzi de procesat.');return;}
      const done=await archiveOrders(pb,ids,archiveOnly,statusesList,(count,total)=>setArchiveMessage(`${count} / ${total} comenzi procesate…`));setArchiveSelection([]);setArchiveMessage(`${done} comenzi ${archiveOnly?'restabilite':'arhivate'}.`);
      anunta(`${done} comenzi ${archiveOnly?'restabilite':'arhivate'}`,async()=>{await archiveOrders(pb,ids,!archiveOnly,statusesList,()=>{});setArchiveMessage('');archiveData.refresh();});
    }catch(error){setArchiveMessage((error as Error).message+' Operațiunile deja confirmate sunt păstrate; poți actualiza și reîncerca.');}
    finally{setArchiveBusy(false);archiveData.refresh();}
  };
  const tableColumns = Object.keys(DEFAULT_COL_WIDTHS).filter(id => id !== 'actiuni' && (id!=='livrata_la'||deliveredOnlyView) && !hiddenCols.includes(id) && (id !== 'aprov' || can('coloana_aprov') !== 'none'));
  // Clientul și lucrarea stau una sub alta când sunt arătate amândouă.
  const unite = !hiddenCols.includes('client') && !hiddenCols.includes('titlu'), latime = (id: string) => id === 'client' && unite ? Math.max(colWidths.client, colWidths.titlu) + 40 : colWidths[id];
  const coloaneTabel = unite ? tableColumns.filter(id => id !== 'titlu') : tableColumns;
  const tableMinimumWidth = 72 + coloaneTabel.reduce((total, id) => total + latime(id), 0);

  useEffect(() => { const inchide = (e: PointerEvent) => { if (sortare.current && !sortare.current.contains(e.target as Node)) sortare.current.open = false; }; document.addEventListener('pointerdown', inchide); return () => document.removeEventListener('pointerdown', inchide); }, []);
  useEffect(() => {
    if (permLoading) return;
    if (listaPerm === 'none' && !embedded) router.replace(homePage);
  }, [permLoading, homePage, listaPerm, embedded, router]);

  if (permLoading) return <div className="p-10 text-slate-500">{t('checking_permissions')}</div>;
  if (listaPerm === 'none') return null;
  const currentViewObj = views.find(v => v.id === activeViewId);
  const resetViewId = views.some(view => view.id === 'toate') ? 'toate' : views[0]?.id || activeViewId;
  const Row = embedded ? CalendarOrderRow : SortableRow;
  const ScrollContainer = embedded ? 'div' : 'main';
  const sortLabels: Record<string, string> = { custom: t('sort_drag'), created: t('sort_created'), termen_limita: t('deadline'), ibee_id: 'IBEE', client: t('client'), agent: t('agent'), prioritate: t('priority'),...(deliveredOnlyView?{livrata_la:'Data livrare'}:{}) };

  return (
    <div ref={touchMenuRoot} data-orders-workspace={embedded ? "calendar" : "page"} data-orders-desktop={desktopOnPhone || undefined} className={embedded ? "flex h-full min-h-0 bg-slate-50" : "flex min-h-screen bg-slate-50"}>
      <style>{'[data-order-delivered="true"][data-ui-type="ordersDeadline"]{color:#000!important;}'}</style>
      {!embedded && <Sidebar />}
      <ScrollContainer data-sidebar-page-gutter={embedded ? undefined : true} id={embedded ? "calendar-orders-scroll" : "app-scroll-container"} className={embedded ? "flex-1 min-h-0 min-w-0 overflow-auto overscroll-contain px-2 py-1.5" : "flex-1 w-full min-w-0 px-3 md:px-5 transition-all duration-300 pt-16 md:pt-3 pb-20 overflow-y-auto h-screen"}>
          <div className="mb-2 flex flex-col">
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-2 ${embedded ? "" : "md:pr-8"}`}>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                    <h1 className={`font-semibold text-slate-900 ${embedded ? 'text-lg' : 'text-2xl'}`}>{t('orders')}</h1>
                    <OrdersTutorial embedded={embedded} readOnly={listaPerm !== 'edit'} canOpenContext={can('meniu_contextual') !== 'none'} history={archiveData.serverMode} filtersHidden={hideFilters} canSchedule={embedded && !calendarReadOnly}/>
                    {!embedded && <div className="min-w-0 max-w-full [&>div]:!py-0 [&>div]:!text-[13px]"><ActiveOnStrip /></div>}{embedded && <span className="text-[13px] text-slate-500">Trage de mâner pentru programare</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {filtersCollapsible && <button data-tour="orders-filter-toggle" type="button" aria-expanded={!hideFilters} aria-controls={embedded ? 'calendar-orders-filters' : 'orders-filters'}
                      onClick={() => setFiltersCollapsed(value => !value)} title={hideFilters ? 'Filtrele și căutarea curente rămân aplicate' : 'Ascunde vederile, căutarea și filtrele'} className={BUTON}>
                      <Filter size={15}/>{locale === 'en' ? hideFilters ? 'Show filters' : 'Hide filters' : hideFilters ? 'Arată filtrele' : 'Ascunde filtrele'}
                    </button>}
                    <OrderColumnsMenu columns={Object.keys(columnLabels).filter(id=>id!=='aprov'||can('coloana_aprov')!=='none').map(id=>({id,label:columnLabels[id]}))} hidden={hiddenCols} onToggle={toggleColumn} onRestore={restoreColumns}/>
                    <OrdersListTools>
                    <div className="space-y-1"><label htmlFor="orders-export-limit" className="block text-xs font-semibold text-slate-500">{t('export_count_title')}</label><div className="flex gap-2"><input id="orders-export-limit" type="number" min="1" max="500" className="w-20 rounded border border-slate-300 px-2 py-2 text-sm" value={exportLimit} onChange={(e) => setExportLimit(e.target.value)} /><button type="button" onClick={handleExportPDF} className={`${BUTON} flex-1`} title={t('export_pdf_title')}><FileDown size={15} />{locale === 'en' ? 'Export PDF' : 'Exportă PDF'}</button></div></div>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-800" title={t('tag_colors_mode')}><input type="checkbox" checked={grayscaleMode} onChange={toggleGrayscale} className="h-4 w-4"/>{locale === 'en' ? 'Muted tag colors' : 'Culori discrete pentru etichete'}</label>
                    </OrdersListTools>
                    {!embedded && <WorkspaceUtilities />}
                  </div>
              </div>
              <div data-ui-type-group="ordersFilters" id={embedded ? 'calendar-orders-filters' : 'orders-filters'} hidden={hideFilters}>
              <div data-tour="orders-views" className="no-scrollbar overflow-x-auto">
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleTabDragEnd}>
                    <Taburi className="w-max min-w-full items-center">
                        <SortableContext items={views.map(v => v.id)} strategy={horizontalListSortingStrategy}>
                            {views.map(view => (<SortableTab key={view.id} view={{ ...view, name: viewDisplayName(view) }} activeViewId={activeViewId} setActiveViewId={changeView} viewCount={viewCounts[view.id]} />))}
                        </SortableContext>
                        <div className="flex gap-0.5 self-center">{currentViewObj && (<button type="button" onClick={() => openEditViewModal(currentViewObj)} className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-slate-900" title={`${t('tab_settings_title')}: ${tr(currentViewObj.name || "")}`}><Settings size={16} /></button>)}<button type="button" onClick={openNewViewModal} className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-slate-900" title={t('tab_new')}><Plus size={16} /></button></div>
                    </Taburi>
                  </DndContext>
              </div>
              <div className="space-y-1.5 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                      <div data-tour="orders-search" className="relative min-w-[180px] flex-1"><input aria-label={locale === 'en' ? 'Search orders' : 'Caută în comenzi'} type="search" placeholder={deepSearch ? t('search_placeholder_deep') : t('search_placeholder_simple')} className="h-9 w-full rounded border border-slate-300 bg-white pl-9 pr-3 text-sm" value={searchTerm} onChange={e => {setCurrentPage(1);setArchiveSelection([]);setSearchTerm(e.target.value);}} /><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15}/></div>
                      <label className={`${BUTON} cursor-pointer select-none`}><input type="checkbox" checked={deepSearch} onChange={e => {setCurrentPage(1);setDeepSearch(e.target.checked);}} className="h-4 w-4"/>{t('deep_search')}</label>
                  <details data-meniu data-tour="orders-sort" ref={sortare} className="group relative shrink-0" aria-label={locale === 'en' ? 'Order sorting' : 'Sortarea comenzilor'}><summary className={`${BUTON} cursor-pointer list-none`}><ArrowUpDown size={14} />{t('sort_label')}: {sortLabels[sortConfig.key] || sortConfig.key}{sortConfig.key !== 'custom' && (sortConfig.dir === 'asc' ? ' ↑' : ' ↓')}<ChevronDown size={14} className="transition-transform group-open:rotate-180" /></summary><div className="absolute right-0 z-40 mt-1 w-52 rounded border border-slate-300 bg-white py-1 shadow-xl"><SortBtn label={t('sort_drag')} sortKey="custom" /><SortBtn label={t('sort_created')} sortKey="created" /><SortBtn label={t('deadline')} sortKey="termen_limita" /><SortBtn label="IBEE" sortKey="ibee_id" /><SortBtn label={t('client')} sortKey="client" /><SortBtn label={t('agent')} sortKey="agent" /><SortBtn label={t('priority')} sortKey="prioritate" />{deliveredOnlyView&&<SortBtn label="Data livrare" sortKey="livrata_la" />}</div></details>
                  </div>
                  <div data-tour="orders-active-filters" className="flex flex-wrap items-start gap-x-2 gap-y-1">
                  <OrdersActiveFilters rules={(currentViewObj || views[0])?.rules} viewName={currentViewObj || views[0] ? viewDisplayName(currentViewObj || views[0]) : '—'} search={searchTerm} deep={deepSearch} canReset={!!searchTerm || deepSearch || activeViewId !== resetViewId} onReset={() => { setSearchTerm(''); setDeepSearch(false); setActiveViewId(resetViewId); setCurrentPage(1); }} statuses={statusesList} priorities={prioritiesList} agents={agentiList} tags={globalTags} />
                  <OrdersListLegend />
                  </div>
              </div>
              </div>
          </div>
          {archiveData.error&&<p role="alert" className="mb-2 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700">{archiveData.error}<button type="button" className="ml-2 underline" onClick={archiveData.refresh}>Reîncearcă</button></p>}
          {archiveData.serverMode&&<div data-tour="orders-archive" className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
            <span className="font-semibold text-slate-600">{archiveOnly?'Arhivă · căutare în baza de date':'Livrate · căutare în baza de date'}</span>
            {!archiveOnly&&<label className="flex items-center gap-1"><input type="checkbox" checked={includeArchive} disabled={!archiveData.archiveReady||archiveBusy} onChange={event=>{setIncludeArchive(event.target.checked);setCurrentPage(1);setArchiveSelection([]);}}/>Include arhiva</label>}
            <button type="button" className="rounded border px-2 py-1" onClick={archiveData.refresh} disabled={archiveBusy}>Actualizează</button>
            {!archiveData.archiveReady&&<span className="text-amber-700">Pentru arhivare adaugă în PocketBase → comenzi câmpul Date opțional „arhivata_la”, apoi actualizează.</span>}
            {deliveredOnlyView&&archiveData.archiveReady&&can('lista_comenzi')==='edit'&&<><button type="button" disabled={archiveBusy||loading||archiveData.searchPending} className="rounded border px-2 py-1" onClick={()=>setArchiveSelection(paginatedOrders.filter(order=>isOrderDelivered(order.status,statusesList)&&(archiveOnly||!order.arhivata_la)).map(order=>order.id))}>Selectează pagina</button><button type="button" disabled={archiveBusy||loading||archiveData.searchPending||!archiveSelection.length} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-indigo-700 disabled:opacity-40" onClick={()=>void runArchive()}>{archiveOnly?<ArchiveRestore size={13}/>:<Archive size={13}/>} {archiveOnly?'Restabilește':'Arhivează'} selectate ({archiveSelection.length})</button><button type="button" disabled={archiveBusy||loading||archiveData.searchPending||!archiveData.totals.totalItems} className="rounded border px-2 py-1 text-indigo-700 disabled:opacity-40" onClick={()=>void runArchive(true)}>{archiveOnly?'Restabilește':'Arhivează'} toate rezultatele ({archiveData.totals.totalItems})</button></>}
          </div>}
          {archiveMessage&&<p role="status" className="mb-2 rounded border bg-slate-50 p-2 text-xs text-slate-700">{archiveMessage}</p>}
          {(loading||archiveData.searchPending) ? <PageSkeleton /> : (
            <>
            <div className="relative hidden md:block">
                <div data-orders-table-scroll className="overflow-x-auto pb-2">
                    <OrdersRowsDnd embedded={embedded} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <table data-orders-table className="w-full table-fixed whitespace-nowrap text-left text-sm" style={{ minWidth: desktopOnPhone ? tableMinimumWidth : '100%' }}>
                        {desktopOnPhone && <colgroup><col style={{ width: 32 }}/>{coloaneTabel.map(id => <col key={id} style={{ width: latime(id) }}/>)}<col style={{ width: 40 }}/></colgroup>}
                        <thead className="border-b border-slate-900">
                            <tr><th className="w-8 p-2"></th><ResizableHeader id="plan" label={<Calendar size={14} aria-label="Planificare"/>} /><ResizableHeader id="ibee" label="Număr" /><ResizableHeader id="client" label={unite ? 'Client și lucrare' : t('client')} />{!unite && <ResizableHeader id="titlu" label={t('title')} />}<ResizableHeader id="agent" label={t('agent')} /><ResizableHeader id="flux" label={t('flux')} /><ResizableHeader id="logistica" label={t('logistics')} /><ResizableHeader id="utilaje" label={t('machines')} /><ResizableHeader id="echipa" label={t('team')} /><ResizableHeader id="status" label={t('status')} /><ResizableHeader id="prioritate" label={t('priority')} /><ResizableHeader id="deadline" label={t('deadline')} />{deliveredOnlyView&&<ResizableHeader id="livrata_la" label="Data livrare" />}{can('coloana_aprov') !== 'none' && <ResizableHeader id="aprov" label="Aprov." />}<th className="w-10 p-2"></th></tr>
                        </thead>
                        <tbody>
                            <SortableContext items={paginatedOrders.map(c => c.id)} strategy={verticalListSortingStrategy}>
                            {paginatedOrders.length === 0 ? ( <tr><td colSpan={coloaneTabel.length+2} className="p-8 text-center text-slate-400 italic">{t('no_orders_in_view')}</td></tr> ) : paginatedOrders.map(cmd => {
                                const st = esteCerere(cmd) ? insignaCerere(cmd) : isSurveyJob(cmd.id) ? {label:'RELEVEU',color:'#0891b2'} : esteMontaj(cmd.id) ? ETICHETA_STARE(cmd.status) : getBadgeStyle(cmd.status, 'status'); const pr = getBadgeStyle(cmd.prioritate, 'priority'); const agentName = cmd.expand?.agent_vanzari_ref?.nume || '-'; const log = getLogisticsInfo(cmd); const hlColor = problemOrderIds.includes(cmd.id) ? '#fee2e2' : highlights[cmd.id] || 'transparent';
                                return ( <Row key={cmd.id} {...(embedded ? { dragDisabled: calendarReadOnly } : {})} order={{...cmd,_historyList:archiveData.serverMode}} highlightColor={hlColor} data-order-touch={cmd.id} data-workflow-problem={problemOrderIds.includes(cmd.id) || undefined} onContextMenu={(e: React.MouseEvent<HTMLTableRowElement>) => handleContextMenu(e, cmd.id)} onDoubleClick={() => router.push(adresaComanda(cmd))} onMouseMove={(e: React.MouseEvent<HTMLTableRowElement>) => handleRowMouseMove(e, cmd)} onMouseLeave={handleRowMouseLeave} className="rand group cursor-pointer border-b border-slate-200">
                                        {!hiddenCols.includes('plan') && <td className="overflow-hidden px-1"><div className="flex items-center gap-1">{cmd.in_productie && <span className="h-2 w-2 rounded-full bg-green-600" title={t('planned')}/>}{orderIdsWithPersonalTasks.has(cmd.id) && <span className="h-2 w-2 rounded-sm bg-indigo-600" title="Tasks personale"/>}</div></td>}
                                        {!hiddenCols.includes('ibee') && <td className="overflow-hidden px-2 py-1.5" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                                            {archiveData.serverMode&&archiveData.archiveReady&&can('lista_comenzi')==='edit'&&isOrderDelivered(cmd.status,statusesList)&&(archiveOnly||!cmd.arhivata_la)&&<input type="checkbox" aria-label={`Selectează pentru arhivă ${cmd.ibee_id||cmd.titlu}`} checked={archiveSelection.includes(cmd.id)} disabled={archiveBusy} onChange={()=>toggleArchiveSelection(cmd.id)} className="mr-1"/>}<span className="whitespace-normal break-words text-[13px] font-medium leading-tight tabular-nums text-slate-900" data-ui-type="ordersNumber" title={cmd.ibee_id ? `Comandă din iBee: ${cmd.ibee_id}` : undefined}>{cmd.ibee_id || cmd.numar || cmd.expand?.cerere_ref?.numar || '-'}</span>
                                        </td>}
                                        {!hiddenCols.includes('client') && <td className="whitespace-normal break-words px-2 py-1.5 leading-snug"><Link draggable={false} href={adresaComanda(cmd)} prefetch={false} onDoubleClick={e => e.stopPropagation()} className="legatura-rand font-semibold text-slate-900" data-ui-type="ordersClient" title={cmd.client}>{cmd.client || '—'}</Link>{unite && titluComanda(cmd)}</td>}
                                        {!hiddenCols.includes('titlu') && !unite && <td className="whitespace-normal break-words px-2 py-1.5 leading-snug">{titluComanda(cmd)}</td>}
                                        {!hiddenCols.includes('agent') && <td className="px-2 py-1.5"><span data-ui-type="ordersDetails" className="block truncate text-[13px]" title={agentName}>{numeScurt(agentName)}</span></td>}
                                        {!hiddenCols.includes('flux') && <CopyableCell field="flux" cmd={cmd} isShiftPressed={isShiftPressed} onCopyTo={copyFieldToOrder} className="overflow-hidden px-2 py-1.5"><StatusLeds flux={cmd.status_flux}/></CopyableCell>}
                                        {!hiddenCols.includes('logistica') && <td className="overflow-hidden px-2 py-1.5"><div className="flex min-w-0 items-center gap-1.5" title={`${log.label}${log.info ? `: ${log.info}` : ''}`} aria-label={`${locale === 'en' ? 'Logistics' : 'Logistică'}: ${log.label}`}>{log.icon}<span data-ui-type="ordersDetails" className={`truncate text-[13px] ${log.icon ? 'hidden xl:inline' : 'text-slate-400'}`}>{log.label}</span></div></td>}
                                        {!hiddenCols.includes('utilaje') && <CopyableCell field="utilaje" cmd={cmd} isShiftPressed={isShiftPressed} onCopyTo={copyFieldToOrder} className="overflow-hidden px-2 py-1.5"><div className="flex flex-wrap gap-x-2.5">{renderTags(cmd.tags_utilaje, cmd.expand?.tags_utilaje)}</div></CopyableCell>}
                                        {!hiddenCols.includes('echipa') && <CopyableCell field="echipa" cmd={cmd} isShiftPressed={isShiftPressed} onCopyTo={copyFieldToOrder} className="overflow-hidden px-2 py-1.5"><div className="flex flex-wrap gap-x-2.5">{renderTags(cmd.tags_persoane, cmd.expand?.tags_persoane)}</div></CopyableCell>}
                                        {!hiddenCols.includes('status') && <CopyableCell field="status" cmd={cmd} isShiftPressed={isShiftPressed} onCopyTo={copyFieldToOrder} className="overflow-hidden px-2 py-1.5"><OrderStatusBadge label={st.label} color={st.color} /></CopyableCell>}
                                        {!hiddenCols.includes('prioritate') && <td className="overflow-hidden px-2 py-1.5"><span data-ui-type="ordersStatus" className={`flex min-w-0 items-center gap-1.5 text-[13px] ${/^normal/i.test(pr.label || '') ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{pr.label && !/^normal/i.test(pr.label) && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: pr.color }}/>}<span className="truncate">{pr.label || '—'}</span></span></td>}
                                        {!hiddenCols.includes('deadline') && <td className="overflow-hidden px-2 py-1.5">{renderDeadline(cmd)}</td>}
                                        {deliveredOnlyView&&!hiddenCols.includes('livrata_la')&&<td className="p-1 text-xs text-black" title={cmd.livrata_la?new Date(cmd.livrata_la).toLocaleString('ro-RO'):'Data livrării nu a fost înregistrată pentru această comandă.'}>{deliveryDate(cmd.livrata_la)}</td>}
                                        {can('coloana_aprov') !== 'none' && !hiddenCols.includes('aprov') && <td className="overflow-hidden px-1 py-1.5" onClick={(e) => e.stopPropagation()}><Link prefetch={false} href={esteCerere(cmd) ? `${adresaComanda(cmd)}?zona=estimare&tab=aprovizionare` : `/comenzi/${cmd.id}/estimari?tab=aprovizionare`} aria-label="Aprovizionare" title={orderIdsWithAprovizionare.has(cmd.id) ? 'Aprovizionare completată' : 'Fără date aprovizionare'} className={`inline-flex rounded p-1.5 hover:bg-slate-100 ${orderIdsWithAprovizionare.has(cmd.id) ? 'text-indigo-600' : 'text-slate-300 hover:text-slate-700'}`}><Package size={16}/></Link></td>}
                                        <td className="relative p-0" onDoubleClick={(e) => e.stopPropagation()}><div className="rand-actiuni">{!lucrareTeren(cmd.id) && !esteCerere(cmd) && !isOrderDelivered(cmd.status, statusesList) && <button type="button" onClick={(e) => handleMarkLivrata(cmd.id, e)} disabled={markingLivrataId === cmd.id} title="Marchează Livrată"><Check size={16}/></button>}<button type="button" onClick={(e) => { e.stopPropagation(); toggleHighlight(cmd.id); }} aria-pressed={!!highlights[cmd.id]} title={t('highlight_title')}><Highlighter size={15}/></button><button type="button" onClick={(e) => { e.stopPropagation(); handleDelete(cmd.id, cmd.titlu, cmd.client, cmd.ibee_id); }} className="text-red-700" title={t('delete_title')}><Trash2 size={15} aria-hidden="true"/></button></div></td>
                                    </Row>
                                )
                            })}
                            </SortableContext>
                        </tbody>
                    </table>
                    </OrdersRowsDnd>
                </div>
                <div data-tour="orders-pagination" className="flex items-center gap-4 py-3"><div className="flex items-center gap-2"><button disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="p-1.5 rounded border bg-white hover:bg-slate-100 disabled:opacity-50"><ChevronLeft size={16} /></button><span className="text-xs font-bold text-slate-700">{t('page_label')} {currentPage} / {totalPages || 1}</span><button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} className="p-1.5 rounded border bg-white hover:bg-slate-100 disabled:opacity-50"><ChevronRight size={16} /></button></div><span className="text-xs text-slate-400 hidden sm:inline">({t('display_range')} {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, archiveData.serverMode?archiveData.totals.totalItems:filteredAndSortedOrders.length)})</span></div>
            </div>
            <div className="md:hidden space-y-3 pb-20">{paginatedOrders.length === 0 ? <div className="text-center p-10 text-slate-400">{t('no_orders_mobile')}</div> : paginatedOrders.map(cmd => { const st = esteCerere(cmd) ? insignaCerere(cmd) : isSurveyJob(cmd.id) ? {label:'RELEVEU',color:'#0891b2'} : esteMontaj(cmd.id) ? ETICHETA_STARE(cmd.status) : getBadgeStyle(cmd.status, 'status'); const agent = cmd.expand?.agent_vanzari_ref?.nume || '-'; const log = getLogisticsInfo(cmd); const hasFolder = !!cmd.path_nas; return ( <div key={cmd.id} data-order-touch={cmd.id} onContextMenu={event => handleContextMenu(event, cmd.id)} onClick={() => router.push(adresaComanda(cmd))} className="relative flex flex-col gap-2 rounded border border-slate-200 bg-white p-4 active:bg-slate-50" style={{ backgroundColor: problemOrderIds.includes(cmd.id) ? '#fee2e2' : highlights[cmd.id] || 'white', ...dunga(cmd) }}><div className="flex justify-between items-start"><div className="flex gap-2 items-center flex-wrap" onClick={(e) => e.stopPropagation()}>{archiveData.serverMode&&archiveData.archiveReady&&can('lista_comenzi')==='edit'&&isOrderDelivered(cmd.status,statusesList)&&(archiveOnly||!cmd.arhivata_la)&&<input type="checkbox" aria-label={`Selectează pentru arhivă ${cmd.ibee_id||cmd.titlu}`} checked={archiveSelection.includes(cmd.id)} disabled={archiveBusy} onChange={()=>toggleArchiveSelection(cmd.id)} className="h-5 w-5"/>}{embedded && <CalendarOrderHandle order={cmd} disabled={calendarReadOnly} surface="mobile"/>}<span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold tabular-nums text-slate-600" data-ui-type="ordersNumber">{cmd.ibee_id || cmd.numar || cmd.expand?.cerere_ref?.numar || t('no_id')}</span>{cmd.in_productie && <span className="text-[11px] text-green-600 bg-green-50 px-1 rounded font-bold">{t('plan_badge')}</span>}{hasFolder && <span className="text-[11px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-bold flex items-center gap-1 border border-indigo-100"><FolderCheck size={10}/> {t('folder_badge')}</span>}</div><OrderStatusBadge label={st.label} color={st.color} /></div><div><h4 data-ui-type="ordersClient" className="font-bold text-slate-800 text-sm leading-tight">{cmd.client}</h4><p data-ui-type="ordersTitle" className="text-xs text-slate-500 mt-0.5">{cmd.titlu}</p></div><div className="flex justify-between items-center mt-1"><div className="text-xs text-slate-400 flex items-center gap-1"><span className=" font-bold text-[11px]">{t('agent_label')}</span> {agent}</div><div className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-bold border-slate-200 text-slate-700`}>{log.icon} {log.label}</div></div><div className="flex flex-col gap-1 border-t border-slate-100 pt-2 mt-1"><div className="flex gap-1 overflow-x-auto no-scrollbar">{renderTags(cmd.tags_utilaje, cmd.expand?.tags_utilaje)}</div><div className="flex gap-1 overflow-x-auto no-scrollbar">{renderTags(cmd.tags_persoane, cmd.expand?.tags_persoane)}</div><div className="flex justify-between items-center mt-1"><div>{renderDeadline(cmd)}{deliveredOnlyView&&!hiddenCols.includes('livrata_la')&&<span className="mt-1 block text-xs text-black">Livrată: {deliveryDate(cmd.livrata_la)}</span>}</div><div className="flex items-center gap-1">{!lucrareTeren(cmd.id) && !esteCerere(cmd) && !isOrderDelivered(cmd.status, statusesList) && <button onClick={(e) => handleMarkLivrata(cmd.id, e)} disabled={markingLivrataId === cmd.id} className="text-green-500 p-2 active:bg-green-50 rounded disabled:opacity-40" title="Marchează Livrată"><Check size={18}/></button>}<button onClick={(e) => { e.stopPropagation(); handleContextMenu(e, cmd.id); }} className="text-slate-400 px-4 py-2 text-xl font-bold active:bg-slate-100 rounded">⋮</button></div></div></div></div> ) })}</div>
            </>
          )}

          {/* UTILIZĂM COMPONENTA PARTAJATĂ PENTRU MODALA DE CONFIGURARE */}
          {showConfigModal && editingView && (
              <ViewConfigModal 
                  editingView={editingView} 
                  setEditingView={setEditingView} 
                  onClose={() => setShowConfigModal(false)} 
                  onSave={saveView} 
                  onDelete={() => deleteView(editingView.id)}
                  statusesList={statusesList}
                  prioritiesList={prioritiesList}
                  agentiList={agentiList}
                  globalTags={globalTags}
              />
          )}

          {/* MENIU CONTEXTUAL CU UPDATE SILENȚIOS + SCROLL FREEZE */}
          {contextMenu && (
              <OrderContextMenu 
                  source="orders"
                  orderId={contextMenu.id} 
                  x={contextMenu.x} 
                  y={contextMenu.y} 
                  onClose={() => setContextMenu(null)} 
                  onUpdate={async () => {
                      const container = document.getElementById('app-scroll-container');
                      const savedScroll = container ? container.scrollTop : 0;
                      fetchOrders();
                      if (container) requestAnimationFrame(() => { container.scrollTop = savedScroll; });
                  }} 
                  isInSarcinileMele={false}
                  onToggleSarcinileMele={() => { void createPersonalTaskForOrder(contextMenu.id); setContextMenu(null); }}
              />
          )}
          
          {/* Preview aprovizionare fix (Alt+C) – se poate da scroll cu rotița peste rând sau peste tooltip */}
          {aprovPreviewPinned && aprovPreviewPinned.data && (
              <div
                data-aprov-tooltip
                style={{ top: Math.min(window.innerHeight - 220, aprovPreviewPinned.y), left: Math.min(window.innerWidth - 340, aprovPreviewPinned.x) }}
                className="fixed z-[9999] bg-white p-4 shadow-2xl border border-slate-300 rounded-lg w-80 max-h-[70vh] flex flex-col animate-in fade-in zoom-in duration-100"
              >
                  <div className="font-bold text-slate-800 border-b pb-2 mb-2 text-xs bg-orange-50 -mx-4 -mt-4 p-4 rounded-t-lg flex justify-between items-center">
                    <span>Centralizator Aprovizionare</span>
                    <span className="text-[11px] font-normal text-slate-500 normal-case">Alt+C închide</span>
                  </div>
                  {aprovTooltipContent && aprovTooltipContent.orderId === aprovPreviewPinned.orderId ? (
                    aprovTooltipContent.items.length === 0 ? <p className="text-slate-500 text-xs">Nicio linie în centralizator.</p> : (
                      <ul ref={aprovTooltipScrollRef} className="space-y-1 max-h-48 overflow-y-auto overflow-x-hidden text-xs flex-1 min-h-0">
                        {aprovTooltipContent.items.map((row, i) => (
                          <li key={i} className="flex justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                            <span className="text-slate-700 truncate min-w-0">{row.nume}</span>
                            <span className={`shrink-0 font-medium ${row.status === 'În stoc' ? 'text-green-600' : row.status === 'Comandat' ? 'text-amber-600' : 'text-red-600'}`}>{row.status}</span>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : <p className="text-slate-500 text-xs">Se încarcă...</p>}
              </div>
          )}

          {articlePreviewEnabled && hoverTooltip && hoverTooltip.visible && hoverTooltip.data && hoverTooltip.type === 'details' && (
              <div style={{ top: Math.min(Math.max(8, window.innerHeight - 460), hoverTooltip.y), left: Math.min(window.innerWidth - 320, hoverTooltip.x) }} className="fixed z-[9999] bg-white p-4 shadow-2xl border border-slate-300 rounded-lg w-80 text-sm animate-in fade-in zoom-in duration-100 pointer-events-none">
                      <div className="font-bold text-slate-800 border-b pb-2 mb-2 text-xs bg-slate-50 -mx-4 -mt-4 p-4 rounded-t-lg">{t('order_details_tooltip')}</div>
                      {hoverTooltip.data.elemente_oferta && hoverTooltip.data.elemente_oferta.length > 0 && (<div className="mb-3"><h4 className="font-bold text-xs text-slate-500 mb-1">{t('articles_label')}</h4><ul className="list-disc list-inside space-y-2 max-h-[50vh] overflow-hidden">{hoverTooltip.data.elemente_oferta.map((el, idx: number) => (<li key={idx} className="text-slate-700 text-xs"><span className="font-bold">{el.cantitate} {el.um}</span> - {el.denumire}{String(el.descriere || '').trim() && <p className="mt-0.5 whitespace-pre-wrap break-words pl-4 text-[12px] text-slate-500">{el.descriere}</p>}</li>))}</ul></div>)}
                      {hoverTooltip.data.descriere && (<div><h4 className="font-bold text-xs text-slate-500 mb-1">{t('notes')}:</h4><p className="text-slate-600 text-xs whitespace-pre-wrap bg-yellow-50 p-2 rounded border border-yellow-100">{hoverTooltip.data.descriere}</p></div>)}
              </div>
          )}
      </ScrollContainer>
    </div>
  );
}

export default function OrdersWorkspace(props: OrdersWorkspaceProps) {
    return (
        <Suspense fallback={<div className="p-10 text-center">Loading...</div>}>
            <ListaComenziContent {...props} />
        </Suspense>
    );
}
