"use client";
import { EscapeInchide } from '@/hooks/useEscape';
import { WorkflowOverview, WorkflowInstructions, WorkflowJobHeading, WorkflowReference } from '@/components/WorkflowControls';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { DependencyBadge } from '@/components/OperationDependencies';
import { confirmDependencyStart } from '@/lib/operationDependencyClient';
import OpenExplorerButton from '@/components/OpenExplorerButton';
import { machineProductionTarget } from '@/lib/productionTaskTargets';
import CalendarProductionIndicator from '@/components/CalendarProductionIndicator';
import { userHomePage } from "@/lib/appNavigation";
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import pb from '@/lib/pocketbase';
import Link from 'next/link';
import { markOperatorChatReadForAll } from '@/hooks/useOperatorChatUnread';
import FileManager from '../comenzi/[id]/FileManager';
import { sendFromRule } from '@/lib/notifications';
import { Calendar as CalendarIcon, MessageSquare, AlertCircle, Download, ChevronLeft, ChevronRight, House, TriangleAlert } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import PageSkeleton from '@/components/ui/PageSkeleton';
import { useLanguage } from '@/context/LanguageContext';

import OperatorChatWidget from "@/components/OperatorChatWidget";
import { machineCarryoverInfo, machineExecutionRank, machineHasProblem, operatorCompletionHistory, machinesForOperator, tasksForMachineOperator, type MachineOrder, type MachinePlan, type MachineTag } from "@/lib/machineCalendar";
import { useCalendarToday } from "@/hooks/useCalendarToday";
import { postponeOperatorTask, reportOperatorProblem, resolvedProblemChange } from "@/lib/machineOperatorActions";
import OperatorProgressControl from "@/components/OperatorProgressControl";
import OperatorTutorial from "@/components/OperatorTutorial";
import { OperatorTaskShell, OperatorTaskText } from "@/components/OperatorTaskPresentation";
import { toLocalDateStr } from "@/lib/calendarWeek";
import { MACHINE_TASK_FILTER, standaloneMetadata, standalonePlanPayload, standaloneTasksAsOrders, type StandaloneTaskRecord } from "@/lib/machineStandaloneTasks";

type OperatorTask = MachineOrder & {
    _machineKey?: string; _fromHistory?: boolean; comanda_id?: string;
    este_ferma?: boolean; path_nas?: string;
};
type Completion = Pick<MachineOrder, 'id' | 'titlu' | 'client' | 'ibee_id'> & {
    comanda_id: string; machine_key?: string; data_finalizare: string;
};

const operatorTaskId = (task: { id: string; _machineKey?: string }) => `${task.id}:${task._machineKey || "history"}`;

function safeText(input: unknown): string { if (input === null || input === undefined) return ""; return String(input).replace(/[^a-z0-9]/gi, '_'); }
function stripDiacritics(s: string): string {
  const map: Record<string, string> = { ă: 'a', â: 'a', î: 'i', ș: 's', ț: 't', Ă: 'A', Â: 'A', Î: 'I', Ș: 'S', Ț: 'T' };
  return String(s).replace(/[\u0103\u00e2\u00ee\u0219\u021b\u0102\u00c2\u00ce\u0218\u021a]/g, (c) => map[c] ?? c);
}
const PDF_PAGE_BOTTOM = 275;
const PDF_CONTENT_START = 20;

async function exportOperatorPdfMulti(
  sections: { utilaj: string; tasks: OperatorTask[] }[],
  date: Date,
  getDisplayPath: (t: OperatorTask) => string
) {
  const { default: jsPDF } = await import('@/lib/limba/jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 14;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  const lineH = 5;
  const boxPad = 4;
  const infoLabelH = 6;
  const wrap = (text: string, w: number) => doc.splitTextToSize(stripDiacritics(text || '-'), w);

  function getTaskBlockHeight(task: OperatorTask): number {
    const infoH = 4 * lineH + boxPad * 2;
    const mentiuni = task.mentiuni_operator;
    const mentLines = mentiuni ? wrap(mentiuni, contentW - boxPad * 2) : ['-'];
    const mentH = Math.min(mentLines.length, 6) * lineH + boxPad * 2;
    const path = getDisplayPath(task);
    const pathLines = path ? wrap(path, contentW - boxPad * 2) : ['-'];
    const pathH = Math.min(pathLines.length, 3) * lineH + boxPad * 2;
    return infoLabelH + infoH + 4 + infoLabelH + mentH + 4 + infoLabelH + pathH + 8;
  }

  const drawBox = (x: number, y: number, w: number, h: number, fill: [number, number, number], border: [number, number, number]) => {
    doc.setFillColor(...fill);
    doc.setDrawColor(...border);
    doc.rect(x, y, w, h, 'FD');
    doc.rect(x, y, w, h, 'S');
  };

  const drawTaskBlock = (task: OperatorTask, idx: number, startY: number) => {
    let y = startY;
    const pad = 3;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(59, 130, 246);
    doc.text('Informatii comanda', margin + pad, y + 4);
    y += infoLabelH;
    const infoContent = [
      `IBEE: ${stripDiacritics(String(task.ibee_id || task.numar || 'Cotatie'))}`,
      `Client: ${stripDiacritics(String(task.client || '-'))}`,
      `Denumire: ${stripDiacritics(String(task.titlu || '-').substring(0, 60))}`,
      `Deadline: ${task.termen_limita ? new Date(task.termen_limita).toLocaleDateString('ro-RO') : '-'}`,
    ];
    const infoH = infoContent.length * lineH + boxPad * 2;
    drawBox(margin, y, contentW, infoH, [248, 250, 252], [203, 213, 225]);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    infoContent.forEach((line, i) => { doc.text(line, margin + boxPad, y + boxPad + (i + 1) * lineH - 1); });
    y += infoH + 4;

    const mentiuni = task.mentiuni_operator;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text('Mentiuni', margin + pad, y + 4);
    y += infoLabelH;
    const mentLines = mentiuni ? wrap(mentiuni, contentW - boxPad * 2) : ['-'];
    const mentH = Math.min(mentLines.length, 6) * lineH + boxPad * 2;
    drawBox(margin, y, contentW, mentH, [255, 251, 235], [253, 186, 116]);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(146, 64, 14);
    mentLines.slice(0, 6).forEach((line: string, i: number) => { doc.text(line, margin + boxPad, y + boxPad + (i + 1) * lineH - 1); });
    y += mentH + 4;

    const path = getDisplayPath(task);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(67, 56, 202);
    doc.text('Adresa fisiere', margin + pad, y + 4);
    y += infoLabelH;
    const pathLines = path ? wrap(path, contentW - boxPad * 2) : ['-'];
    const pathH = Math.min(pathLines.length, 3) * lineH + boxPad * 2;
    drawBox(margin, y, contentW, pathH, [238, 242, 255], [199, 210, 254]);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(49, 46, 129);
    pathLines.slice(0, 3).forEach((line: string, i: number) => { doc.text(line, margin + boxPad, y + boxPad + (i + 1) * lineH - 1); });
    y += pathH + 8;
    return y;
  };

  function addPageNumbersForSection(startPage: number, endPage: number) {
    const total = endPage - startPage + 1;
    for (let p = startPage; p <= endPage; p++) {
      doc.setPage(p);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(128, 128, 128);
      const text = `pagina ${p - startPage + 1} din ${total}`;
      doc.text(text, pageW / 2, 287, { align: 'center' });
    }
  }

  let firstSection = true;
  sections.forEach(({ utilaj, tasks }) => {
    if (!firstSection) doc.addPage();
    firstSection = false;
    const startPage = doc.getNumberOfPages();
    let y = PDF_CONTENT_START;

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Operator – ${stripDiacritics(utilaj)} – ${date.toLocaleDateString('ro-RO')}`, margin, y);
    y += 12;

    if (tasks.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text('Nicio comanda pentru aceasta zi.', margin, y + 4);
      addPageNumbersForSection(startPage, doc.getNumberOfPages());
      return;
    }

    tasks.forEach((task, idx) => {
      const headerH = 6;
      const blockH = getTaskBlockHeight(task);
      if (y + headerH + blockH > PDF_PAGE_BOTTOM) {
        doc.addPage();
        y = PDF_CONTENT_START;
      }
      doc.setDrawColor(200, 210, 220);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(51, 65, 85);
      doc.text(`Comanda ${idx + 1}/${tasks.length}`, margin, y);
      y += headerH;
      y = drawTaskBlock(task, idx, y);
    });

    const endPage = doc.getNumberOfPages();
    addPageNumbersForSection(startPage, endPage);
  });

  const fileName = `Operator_${date.toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}

const CollapsibleSection = ({ title, count, children, defaultOpen = true, color = "bg-slate-400", tour }: { title: React.ReactNode; count: number; children: React.ReactNode; defaultOpen?: boolean; color?: string; tour?: string }) => {
    const [isOpen, setIsOpen] = useState(defaultOpen);
    return (
        <div data-tour={tour} className="mb-6">
            <button aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="mb-2 flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1 text-left hover:bg-slate-100">
                <ChevronRight size={18} aria-hidden="true" className={`shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-90' : ''}`}/><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`}/><span data-ui-type="operatorHeader" className="text-base font-semibold text-slate-900">{title}</span><span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">{count}</span>
            </button>
            {isOpen && <div className="animate-in fade-in slide-in-from-top-2 duration-300">{children}</div>}
        </div>
    );
};

const WEEK_DAY_KEYS = ['day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat', 'day_sun'] as const;
const WeeklyScheduleModal = ({ utilaj, machineNames, machineTags, onClose, t }: { utilaj: string, machineNames: string[], machineTags: MachineTag[], onClose: () => void, t: (k: string) => string }) => {
    const [schedule, setSchedule] = useState<OperatorTask[]>([]);
    const weekDays = WEEK_DAY_KEYS.map(k => t(k));
    
    useEffect(() => {
        const load = async () => {
            const [res, standalone] = await Promise.all([
                pb.collection('comenzi').getFullList<OperatorTask>({ filter: 'in_productie=true && status!="livrat"', sort: 'termen_limita' }),
                pb.collection('calendar_entries').getFullList<StandaloneTaskRecord>({ filter: MACHINE_TASK_FILTER, requestKey: null }),
            ]);
            setSchedule([...res, ...standaloneTasksAsOrders(standalone, machineTags)]);
        };
        load();
    }, [utilaj, machineTags]);

    const getTasksForDay = (dayIndex: number) => {
        const today = new Date();
        const currentDay = today.getDay(); 
        const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1); 
        const monday = new Date(today.setDate(diff));
        const targetDate = new Date(monday);
        targetDate.setDate(monday.getDate() + dayIndex);
        return tasksForMachineOperator(schedule, utilaj, targetDate, machineNames, new Date(0));
    };

    return (
        <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" aria-label={utilaj} className="bg-white rounded-xl w-full max-w-6xl h-[85vh] flex flex-col shadow-2xl animate-in zoom-in duration-200">
                <EscapeInchide inchide={onClose}/>
                <div className="p-4 border-b flex justify-between items-center bg-slate-50 rounded-t-xl"><h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><CalendarIcon /> {t('program_utilaj')} {utilaj} ({t('week_current')})</h3><button onClick={onClose} className="text-2xl text-slate-400 hover:text-red-500 font-bold px-2">×</button></div>
                <div className="flex-1 overflow-auto p-4 bg-slate-100">
                    <div className="grid grid-cols-7 gap-2 h-full min-w-[900px]">
                        {weekDays.map((day, idx) => {
                            const tasks = getTasksForDay(idx);
                            const isToday = new Date().getDay() === (idx + 1) % 7;
                            return (
                                <div key={day} className={`bg-white border rounded-lg flex flex-col shadow-sm ${isToday ? 'ring-2 ring-indigo-400' : ''}`}>
                                    <div className={`p-2 text-center font-bold text-sm border-b ${isToday ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-50 text-slate-600'}`}>{day}</div>
                                    <div className="p-2 space-y-2 flex-1 overflow-y-auto">{tasks.map(t => (<div key={operatorTaskId(t)} className="bg-indigo-50 border border-indigo-100 rounded p-2 text-xs shadow-sm hover:shadow-md transition-shadow"><div className="font-bold truncate text-slate-800" title={t.client}>{t.client}</div><div className="text-slate-500 truncate" title={t.titlu}>{t.titlu}</div></div>))}{tasks.length === 0 && <div className="text-[11px] text-slate-300 text-center mt-4">-</div>}</div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default function OperatorInterface() {
    const { t } = useLanguage();
    const searchParams = useSearchParams();
    const [utilaje, setUtilaje] = useState<string[]>([]);
    const [machineNames, setMachineNames] = useState<string[]>([]);
    const [machineTags, setMachineTags] = useState<MachineTag[]>([]);
    const [selectedUtilaj, setSelectedUtilaj] = useState<string>("");
    const [isMachineLocked, setIsMachineLocked] = useState(false); 
    const [loadingInit, setLoadingInit] = useState(true);
    const [tasksInCurs, setTasksInCurs] = useState<OperatorTask[]>([]);
    const [tasksFinalizate, setTasksFinalizate] = useState<OperatorTask[]>([]);
    const [currentDate, setCurrentDate] = useState(new Date());
    const today = useCalendarToday();
    const previousToday = React.useRef(today);
    useEffect(() => {
        const previous = previousToday.current;
        previousToday.current = today;
        if (previous !== today) setCurrentDate((date) => toLocalDateStr(date) === previous ? new Date(`${today}T12:00:00`) : date);
    }, [today]);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [selectedOrderForFiles, setSelectedOrderForFiles] = useState<OperatorTask | null>(null);
    const [showProblemModal, setShowProblemModal] = useState<string | null>(null);
    const [problemText, setProblemText] = useState("");
    const [postponingTask, setPostponingTask] = useState<string | null>(null);
    const postponeLock = React.useRef(false);
    const [showCalendar, setShowCalendar] = useState(false);
    const [showExportPdfModal, setShowExportPdfModal] = useState(false);
    const [exportPdfUtilaje, setExportPdfUtilaje] = useState<Set<string>>(new Set());
    const [nasRoot, setNasRoot] = useState("");
    const [mentiuniModalTask, setMentiuniModalTask] = useState<OperatorTask | null>(null);
    const [mentiuniText, setMentiuniText] = useState("");

    const showToast = (msg: string) => { setToastMsg(msg); setTimeout(() => setToastMsg(null), 3000); }

    useEffect(() => {
        const initOperator = async () => {
            setLoadingInit(true);
            try {
                const resTags = await pb.collection('global_tags').getFullList({ filter: 'tip="utilaj" && activ=true', sort: 'nume', expand: 'linked_operators.user_associated' });
                const allMachines = Array.from(new Set(resTags.map((tag) => String(tag.nume).trim()))).filter(Boolean).sort();
                setMachineNames(allMachines);
                setMachineTags(resTags as unknown as MachineTag[]);
                const userId = pb.authStore.model?.id;
                let allowedMachines = allMachines as string[];
                let isRestricted = false;
                if (userId) { try {
                    const userRecord = await pb.collection('users').getOne(userId);
                    const assignedNames = machinesForOperator(resTags as unknown as MachineTag[], userId, userRecord.assigned_machines || []);
                    if (assignedNames.length > 0) { allowedMachines = [...new Set(assignedNames)].sort(); isRestricted = true; }
                } catch (err) { console.warn("Nu s-au putut verifica asignările userului", err); } }
                setUtilaje(allowedMachines);
                if (isRestricted && allowedMachines.length === 1) { setSelectedUtilaj(allowedMachines[0]); setIsMachineLocked(true); } 
                else { const saved = localStorage.getItem("operator_last_utilaj"); if (saved && allowedMachines.includes(saved)) { setSelectedUtilaj(saved); } else if (isRestricted) { setSelectedUtilaj(allowedMachines[0]); } setIsMachineLocked(false); }
            } catch (e) { console.error("Eroare initializare operator:", e); } finally { setLoadingInit(false); }
        };
        initOperator();
    }, []);

    useEffect(() => {
        const utilajFromUrl = searchParams.get('utilaj');
        if (utilajFromUrl && utilaje.length > 0 && utilaje.includes(utilajFromUrl)) {
            setSelectedUtilaj(utilajFromUrl);
            localStorage.setItem("operator_last_utilaj", utilajFromUrl);
        }
    }, [searchParams, utilaje]);

    const markReadDoneRef = React.useRef(false);
    useEffect(() => {
        if (loadingInit || markReadDoneRef.current) return;
        markReadDoneRef.current = true;
        const markRead = async () => {
            try {
                const res = await pb.collection('operator_chat').getList<{ utilaj: string }>(1, 500, { sort: '-created', requestKey: null });
                const items = res?.items || [];
                const utilajeWithChat = [...new Set(items.map((m) => m.utilaj).filter(Boolean))];
                if (utilajeWithChat.length > 0) await markOperatorChatReadForAll(utilajeWithChat);
            } catch {}
        };
        markRead();
    }, [loadingInit]);

    useEffect(() => {
        pb.collection('app_settings').getFirstListItem('').then((res) => { if (res?.nas_path) setNasRoot(res.nas_path); }).catch(() => {});
    }, []);

    const handleUtilajChange = (e: React.ChangeEvent<HTMLSelectElement>) => { const val = e.target.value; setSelectedUtilaj(val); localStorage.setItem("operator_last_utilaj", val); };

    const getTasksForUtilajAndDate = useCallback((records: OperatorTask[], utilaj: string, viewDate: Date): { inCurs: OperatorTask[]; finalizate: OperatorTask[] } => {
        const tasks = tasksForMachineOperator(records, utilaj, viewDate, machineNames.length ? machineNames : [utilaj], new Date(`${today}T12:00:00`));
        return {
            inCurs: tasks.filter((task) => task.planificare_resurse?.[task._machineKey]?.status !== 'finished'),
            finalizate: tasks.filter((task) => task.planificare_resurse?.[task._machineKey]?.status === 'finished'),
        };
    }, [machineNames, today]);

    const fetchTasks = useCallback(async () => {
        if (!selectedUtilaj) { setTasksInCurs([]); setTasksFinalizate([]); return; }
        try {
            const viewStart = new Date(currentDate); viewStart.setHours(0, 0, 0, 0);
            const viewEnd = new Date(currentDate); viewEnd.setHours(23, 59, 59, 999);
            const esc = (s: string) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
            const [records, completariRes, standalone] = await Promise.all([
                pb.collection('comenzi').getFullList<OperatorTask>({ filter: 'in_productie = true && status != "livrat"', sort: 'prioritate,termen_limita', requestKey: null }),
                pb.collection('operator_completari').getList<Completion>(1, 500, {
                    filter: `utilaj = "${esc(selectedUtilaj)}" && data_finalizare >= "${viewStart.toISOString()}" && data_finalizare <= "${viewEnd.toISOString()}"`,
                    sort: '-data_finalizare',
                    requestKey: null,
                }).catch(() => ({ items: [] })),
                pb.collection('calendar_entries').getFullList<StandaloneTaskRecord>({ filter: MACHINE_TASK_FILTER, requestKey: null }),
            ]);
            const { inCurs, finalizate } = getTasksForUtilajAndDate([
                ...records, ...standaloneTasksAsOrders(standalone, machineTags),
            ], selectedUtilaj, currentDate);
            const finalizateIds = new Set(finalizate.map((task) => `${task.id}:${task._machineKey}`));
            const historyOnly = operatorCompletionHistory(completariRes?.items || [], records, finalizateIds);
            const historyAsTasks = historyOnly.map((c) => ({
                id: c.id,
                comanda_id: c.comanda_id,
                titlu: c.titlu || '',
                client: c.client || '',
                ibee_id: c.ibee_id || '',
                termen_limita: c.data_finalizare,
                _fromHistory: true as const,
                _machineKey: c.machine_key,
            }));
            setTasksInCurs(inCurs);
            setTasksFinalizate([...finalizate, ...historyAsTasks]);
        } catch (e) { console.error("Eroare incarcare:", e); }
    }, [selectedUtilaj, currentDate, getTasksForUtilajAndDate, machineTags]);

    useEffect(() => {
        if (!selectedUtilaj) return;
        let disposed = false;
        const unsubscribers: (() => void)[] = [];
        for (const collection of ['comenzi', 'calendar_entries']) {
            pb.collection(collection).subscribe('*', () => { void fetchTasks(); })
                .then((unsubscribe) => { if (disposed) unsubscribe(); else unsubscribers.push(unsubscribe); }).catch(console.error);
        }
        return () => { disposed = true; unsubscribers.forEach((unsubscribe) => unsubscribe()); };
    }, [selectedUtilaj, fetchTasks]);
    useEffect(() => { fetchTasks(); }, [fetchTasks]);

    const updateTaskStatus = async (task: OperatorTask, newStatus: MachinePlan["status"], extraData: MachinePlan = {}, logMessage: string = "") => {
        if (postponeLock.current) return false;
        postponeLock.current = true;
        const toastMessage = logMessage;
        try {
            const time = new Date().toLocaleTimeString('ro-RO', {hour:'2-digit', minute:'2-digit'});
            const plan = task.planificare_resurse || {};
            const activeKey = task._machineKey || Object.keys(plan).find(k => k === selectedUtilaj || k.startsWith(`${selectedUtilaj}_`)) || selectedUtilaj;
            if (newStatus === 'running' && dependenciesEnabled) {
                const approval=await confirmDependencyStart(task.id,activeKey);
                if(!approval.allowed)return false;
                if(approval.note)logMessage=`${logMessage} · ${approval.note}`;
            }
            if (newStatus === 'running') {
                for (const runningTask of tasksInCurs) {
                    const runningKey = runningTask._machineKey || selectedUtilaj;
                    if ((runningTask.id !== task.id || runningKey !== activeKey) && runningTask.planificare_resurse?.[runningKey]?.status === 'running') {
                        await updateOrderInDb(runningTask, runningKey, 'paused', {}, `Pauză automată (Operator a pornit altceva)`);
                    }
                }
            }
            const logEntry = logMessage ? `[${activeKey}] ${time}: ${logMessage}` : "";
            await updateOrderInDb(task, activeKey, newStatus, extraData, logEntry);
            if (newStatus === 'finished') await saveCompletionToHistory(task, activeKey);
            if (logMessage && !task._standaloneTaskId) { await sendFromRule('operator_activitate', { titlu: task.titlu, client: task.client || '', utilaj: selectedUtilaj, operator: pb.authStore.model?.nume_complet || '', operatiune: logMessage }, { comandaId: task.id, link: `/comenzi/${task.id}` }); }
            showToast(toastMessage || "Status actualizat!"); fetchTasks(); return true;
        } catch (e) { alert("Eroare la actualizare."); console.error(e); return false; }
        finally { postponeLock.current = false; }
    };

    const updateOrderInDb = async (task: OperatorTask, machineKey: string, status: MachinePlan["status"], extraData: MachinePlan, logMsg: string) => {
        if (task._standaloneTaskId) {
            const record = await pb.collection('calendar_entries').getOne(task._standaloneTaskId) as unknown as StandaloneTaskRecord;
            await pb.collection('calendar_entries').update(record.id, standalonePlanPayload(record, { status, ...extraData }));
            return;
        }
        const fresh = await pb.collection('comenzi').getOne<OperatorTask>(task.id);
        const currentPlan = { ...(fresh.planificare_resurse || {}) };
        if (!currentPlan[machineKey]) throw new Error('Operația nu mai există în planificare. Reîncarcă lista.');
        const machinePlan = currentPlan[machineKey] || { start: task.data_start, end: task.termen_limita };
        currentPlan[machineKey] = { ...machinePlan, status: status, ...extraData };
        if (status === 'finished') currentPlan[machineKey].completed_at = machinePlan.completed_at || new Date().toISOString();
        else if (status) delete currentPlan[machineKey].completed_at;
        if (logMsg) { const userId = pb.authStore.model?.id; if(userId) { try { await pb.collection('comentarii').create({ comanda_id: task.id, user_id: userId, text: logMsg }); } catch (err) { console.warn(err); } } }
        await pb.collection('comenzi').update(task.id, { planificare_resurse: currentPlan });
    };

    /** Istoric persistent: la "Task finalizat" salvăm în operator_completari ca să rămână în "Completate azi" și după ce operația iese din calendar. */
    const saveCompletionToHistory = async (task: OperatorTask, machineKey: string) => {
        if (task._standaloneTaskId) return;
        try {
            await pb.collection('operator_completari').create({
                utilaj: selectedUtilaj,
                comanda_id: task.id,
                data_finalizare: new Date().toISOString(),
                titlu: task.titlu || '',
                client: task.client || '',
                ibee_id: task.ibee_id || task.numar || '',
                machine_key: machineKey,
            });
        } catch (err) {
            console.warn('operator_completari create failed (collection may not exist yet):', err);
        }
    };

    const dependenciesEnabled=useAppFeature('operationDependencies');
    const handleStart = (task: OperatorTask) => updateTaskStatus(task, 'running', {}, `Start lucru`);
    const handlePause = (task: OperatorTask) => updateTaskStatus(task, 'paused', {}, `Pauză`);
    const handleFinish = (task: OperatorTask) => updateTaskStatus(task, 'finished', { progress: 100 }, `Finalizat`);
    const handleReopen = (task: OperatorTask) => { if(confirm("Redeschizi?")) updateTaskStatus(task, 'paused', { progress: 90 }, `↩️ Redeschis`); }
    const handleProgress = (task: OperatorTask, delta: number) => { const plan = task.planificare_resurse || {}; const key = task._machineKey || Object.keys(plan).find(k => k === selectedUtilaj || k.startsWith(`${selectedUtilaj}_`)) || selectedUtilaj; const currentProg = Number(plan[key]?.progress) || 0; const newProg = Math.min(100, Math.max(0, currentProg + delta)); return updateTaskStatus(task, plan[key]?.status, { progress: newProg }, `Progres: ${newProg}%`); };
    const handleProblemReport = async (task: OperatorTask, description: string) => {
        if (postponeLock.current) return false;
        const machine = machineTags.find((item) => item.nume.trim() === selectedUtilaj), actor = pb.authStore.record;
        if (!machine || !actor) return false;
        postponeLock.current = true; setPostponingTask(operatorTaskId(task));
        try { await reportOperatorProblem(task, task._machineKey || selectedUtilaj, machine, { ...actor, id: actor.id }, description); showToast("Problema a fost raportată destinatarilor aleși."); return true; }
        catch (error) { const message = error instanceof Error ? error.message : "Problema nu a putut fi salvată."; alert(message); return message.startsWith("Problema a fost salvată"); }
        finally { postponeLock.current = false; setPostponingTask(null); await fetchTasks(); }
    };
    const submitProblem = async () => {
        if (!showProblemModal || !problemText.trim()) return;
        const task = [...tasksInCurs, ...tasksFinalizate].find(t => operatorTaskId(t) === showProblemModal);
        if (!task) return;
        if (await handleProblemReport(task, problemText.trim())) { setShowProblemModal(null); setProblemText(""); }
    };
    const toggleProblem = async (task: OperatorTask) => {
        const plan = task.planificare_resurse?.[task._machineKey || selectedUtilaj] || {};
        if (!machineHasProblem(plan)) { setProblemText(""); setShowProblemModal(operatorTaskId(task)); return; }
        const change = resolvedProblemChange(plan);
        await updateTaskStatus(task, String(change.status), change, "Problema a fost rezolvată");
    };
    const handlePostpone = async (task: OperatorTask) => {
        if (postponeLock.current) return;
        const machine = machineTags.find((item) => item.nume.trim() === selectedUtilaj);
        const actor = pb.authStore.record;
        if (!machine || !actor) { showToast("Departamentul sau sesiunea nu mai sunt disponibile."); return; }
        postponeLock.current = true; setPostponingTask(operatorTaskId(task));
        try { await postponeOperatorTask(task, task._machineKey || selectedUtilaj, machine, { ...actor, id: actor.id }, toLocalDateStr(currentDate)); showToast("Programul a fost actualizat. Destinatarii aleși au fost anunțați."); }
        catch (error) { alert(error instanceof Error ? error.message : "Mutarea nu a putut fi salvată."); }
        finally { postponeLock.current = false; setPostponingTask(null); await fetchTasks(); }
    };
    const getFolderActiv = (cmd: OperatorTask) => { const prefix = cmd.este_ferma ? (safeText(cmd.ibee_id || cmd.numar) || 'IBEE') : 'Cotatie'; return `${prefix}_${safeText(cmd.client)}_${safeText(cmd.titlu)}`; };
    const getDisplayPath = (task: OperatorTask) => { if (task._standaloneTaskId) return task.manual_path || ''; if (task.manual_path) return task.manual_path; if (task.path_nas) return task.path_nas; if (!nasRoot || !task.client) return ''; return `${nasRoot}\\${task.client}\\${getFolderActiv(task)}`; };
    const getDisplayPathPrint = (task: OperatorTask) => (task.path_nas_print || '').trim();
    // Ordinea din zi este la alegerea operatorului; zilele rămân cele stabilite de producție.
    const faPrima = async (task: OperatorTask) => {
        const zi = toLocalDateStr(currentDate), ranguri = tasksInCurs.map(t => { const p = t.planificare_resurse?.[t._machineKey || selectedUtilaj]; return p ? machineExecutionRank(p, zi) : 0; }), cheie = task._machineKey || selectedUtilaj, plan = task.planificare_resurse?.[cheie];
        if (!plan) return;
        try { await updateOrderInDb(task, cheie, plan.status, { day_order: { ...(plan.day_order || {}), [zi]: Math.min(0, ...ranguri) - 1 } }, `[${cheie}] Operatorul a pus lucrarea prima în ${zi.split('-').reverse().join('.')}`); showToast('Lucrarea este prima în listă.'); fetchTasks(); }
        catch (e) { console.error(e); alert('Ordinea nu a putut fi salvată.'); }
    };
    const changeDate = (d: number) => { const n = new Date(currentDate); n.setDate(n.getDate() + d); setCurrentDate(n); }
    const getStatusColor = (s?: string) => { if(s==='running') return 'border-l-green-600'; if(s==='paused') return 'border-l-amber-400'; if(s==='problem') return 'border-l-red-600'; if(s==='finished') return 'border-l-indigo-500 opacity-70'; return 'border-l-slate-300'; };
    const getTaskInfo = (task: OperatorTask) => {
        if (task._fromHistory) return { status: 'finished' as const, progress: 100, activeKey: selectedUtilaj, isRestanta: false };
        const plan = task.planificare_resurse || {};
        const key = task._machineKey || Object.keys(plan).find(k => k === selectedUtilaj || k.startsWith(`${selectedUtilaj}_`)) || selectedUtilaj;
        const data = plan[key] || {};
        const carryover = machineCarryoverInfo({ order: task, plan: data, key, machine: { id: selectedUtilaj, nume: selectedUtilaj } }, toLocalDateStr(currentDate), today);
        return { status: data.status || 'idle', progress: data.progress || 0, activeKey: key, isRestanta: !!carryover, carryover };
    };

    const renderTaskCard = (task: OperatorTask, position?: number) => {
        const isHistory = !!task._fromHistory;
        const { status, progress, activeKey, isRestanta, carryover } = getTaskInfo(task);
        const problemActive = machineHasProblem(task.planificare_resurse?.[activeKey] || {});
        const pendingPostpone = !!task.planificare_resurse?.[activeKey]?.pending_postpone_alert;
        const viewOrderId = isHistory ? task.comanda_id : task.id;
        const notes = String(task._standaloneTaskId ? task.detalii || task.mentiuni_operator || '' : task.mentiuni_operator || '').trim();
        const source = task.planificare_resurse?.[activeKey]?.source_task;
        const sourceTitle = source?.title && source.title.trim() !== String(task.titlu || '').trim() ? source.title : '';
        const operationDetails = [...new Set([source?.details, task.planificare_resurse?.[activeKey]?.operator_details].map(value => String(value || '').trim()).filter(value => value && value !== notes))].join('\n\n');
        return (
            <OperatorTaskShell key={operatorTaskId(task)} taskId={operatorTaskId(task)} completed={status === 'finished'} disabled={!!postponingTask} className={`min-w-0 bg-white rounded-xl border border-slate-200 border-l-[6px] shadow-sm flex flex-col ${getStatusColor(problemActive ? 'problem' : status)}`}>
                {(expanded, toggle) => <>
                <div className="p-3 sm:p-4 flex-1 relative">
                    <div className="absolute top-4 right-4 text-xs font-semibold flex flex-col items-end gap-1">
                        {isHistory && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">Istoric</span>}
                        {status === 'running' && !isHistory && <span data-ui-type="operatorStatus" className="rounded-md bg-green-100 px-2 py-1 text-green-800">În lucru</span>}
                        {status === 'paused' && <span data-ui-type="operatorStatus" className="rounded-md bg-amber-100 px-2 py-1 text-amber-900">Pauză</span>}
                        {problemActive && <span data-ui-type="operatorStatus" className="rounded-md bg-red-100 px-2 py-1 text-red-800">Problemă</span>}
                        {status === 'finished' && <span data-ui-type="operatorStatus" className="rounded-md bg-indigo-100 px-2 py-1 text-indigo-800">Gata</span>}
                    </div>
                    <div className="flex flex-wrap gap-2 mb-2 pr-16">
                        {position !== undefined && <b data-ui-type="operatorNumber" className="rounded-md bg-slate-800 px-2 py-1 text-xs text-white">Ordine #{position + 1}</b>}
                        <span data-ui-type="operatorNumber" className="bg-slate-100 text-slate-700 px-2 py-1 rounded-md text-xs font-semibold"><WorkflowReference target={isHistory?undefined:task.id} fallback={task._standaloneTaskId ? 'TASK FĂRĂ COMANDĂ' : task.ibee_id || task.numar || 'COTAȚIE'}/></span>
                        {viewOrderId&&<CalendarProductionIndicator orderId={viewOrderId} preferPendingRevision/>}
                        {!isHistory&&machineProductionTarget(task,activeKey)!==viewOrderId&&<CalendarProductionIndicator orderId={machineProductionTarget(task,activeKey)} preferPendingRevision scopeLabel="Task inițial"/>}
                        {task.termen_limita && <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded-md text-xs font-semibold" title="Termen">{new Date(task.termen_limita).toLocaleDateString('ro-RO')}</span>}
                        {isRestanta && carryover && <span data-machine-carryover title={`Ultima zi planificată: ${carryover.plannedEnd}`} className="bg-orange-100 text-orange-800 px-2 py-1 rounded-md text-xs font-semibold">{carryover.finished ? "Terminat cu întârziere" : "Reportată automat"} · {carryover.days} {carryover.days === 1 ? "zi" : "zile"} întârziere</span>}
                    </div>
                    <div className="my-2"><WorkflowJobHeading variant="operator" target={isHistory?undefined:task.id} title={task.titlu} client={task.client} number={task.ibee_id || task.numar} standalone={!!task._standaloneTaskId}/></div>
                    {!isHistory && getDisplayPath(task) && (
                        <p data-ui-type="operatorPaths" className="text-[12px] font-mono text-slate-500 bg-slate-100 border border-slate-200 rounded px-2 py-1.5 mb-2 break-all leading-tight" title={getDisplayPath(task)}>{getDisplayPath(task)} <OpenExplorerButton value={getDisplayPath(task)} label="Explorer productie" /></p>
                    )}
                    {!isHistory && getDisplayPathPrint(task) && (
                        <p data-ui-type="operatorPaths" className="text-[12px] font-mono text-indigo-600 bg-indigo-50 border border-indigo-200 rounded px-2 py-1.5 mb-3 break-all leading-tight" title={getDisplayPathPrint(task)}><span className="font-semibold text-indigo-700">Print:</span> {getDisplayPathPrint(task)} <OpenExplorerButton value={getDisplayPathPrint(task)} label="Explorer print" /></p>
                    )}
                    {toggle}
                    <div hidden={!expanded} style={{ display: expanded ? undefined : 'none' }}>
                    {notes && <OperatorTaskText className="mb-2 text-sm text-slate-600" text={notes} />}

                    {(sourceTitle || operationDetails) && <div className="mb-2 rounded border border-indigo-200 bg-indigo-50 p-2 text-sm text-indigo-950">
                        <b className="mb-1 block text-xs text-indigo-700">Detalii pentru operație</b>
                        {sourceTitle && <p data-ui-type="operatorInstructions" className="font-bold">{sourceTitle}</p>}
                        {operationDetails && <OperatorTaskText textRole="operatorInstructions" text={operationDetails} />}
                    </div>}
                    {!isHistory && (
                    <><WorkflowInstructions target={task.id} operationKey={activeKey} fallback={operationDetails}/><DependencyBadge orderId={task.id} operationKey={activeKey}/><WorkflowOverview target={task.id}/>                    <OperatorProgressControl target={task.id} operationKey={activeKey} nume={selectedUtilaj} progress={Number(progress)} problem={problemActive} status={status} disabled={!!postponingTask} onCommit={(value) => handleProgress(task, value - Number(progress))} /></>
                    )}
                    </div>
                </div>
                <div data-ui-type-group="operatorActions" className="p-2 border-t border-slate-100 grid grid-cols-4 gap-1.5 items-start">
                    {isHistory ? (
                        <div className="col-span-4 flex gap-2">
                            {viewOrderId ? (
                                <Link href={`/comenzi/${viewOrderId}`} className="flex-1 bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 py-3 rounded-lg font-bold text-sm flex items-center justify-center gap-1">Vizualizează comanda</Link>
                            ) : (
                                <span className="flex-1 py-3 text-center text-slate-400 text-sm">Comandă scoasă din planificare</span>
                            )}
                        </div>
                    ) : (
                        <>
                            {status !== 'running' && status !== 'finished' && <button data-tour="operator-start-pause" onClick={() => handleStart(task)} className="h-11 rounded-lg text-sm font-semibold bg-green-600 hover:bg-green-700 text-white">Start</button>}
                            {status === 'running' && <button data-tour="operator-start-pause" onClick={() => handlePause(task)} className="h-11 rounded-lg text-sm font-semibold bg-amber-400 hover:bg-amber-500 text-slate-900">Pauză</button>}
                            {status === 'finished' ? <button data-tour="operator-reopen" onClick={() => handleReopen(task)} className="col-span-2 h-11 rounded-lg text-sm font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">Redeschide</button> : <><button aria-label="Marchează terminat" onClick={() => handleFinish(task)} className="h-11 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white">Gata</button><button data-tour="operator-problem" aria-label={problemActive ? "Rezolvă problema" : "Raportează o problemă"} aria-pressed={problemActive} title={problemActive ? "Problema este activă; apasă pentru a o rezolva" : "Raportează o problemă"} onClick={() => { void toggleProblem(task); }} className={`h-11 rounded-lg flex items-center justify-center ${problemActive ? "bg-red-600 text-white" : "border border-red-200 bg-white text-red-600 hover:bg-red-50"}`}><TriangleAlert size={16} aria-hidden="true"/></button></>}
                            <details data-meniu data-tour="operator-task-actions" className={`${status === 'finished' ? 'col-span-2' : ''} relative min-w-0 rounded-lg border border-slate-200 bg-white text-sm`}>
                                <summary className="flex h-[42px] cursor-pointer select-none list-none items-center justify-center gap-0.5 rounded-lg px-1 font-semibold text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">Acțiuni</summary>
                                <div className="absolute right-0 top-full z-30 mt-1 w-56 max-w-[calc(100vw-24px)] space-y-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl">
                    {!isHistory && (
                    <div className="flex items-center gap-2 mb-2">
                        <button
                            type="button"
                            onClick={() => { setMentiuniModalTask(task); setMentiuniText(task.mentiuni_operator || ""); }}
                            title="Mențiuni pentru operator"
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition shrink-0 ${task.mentiuni_operator ? 'bg-amber-100 border-amber-300 text-amber-800 hover:bg-amber-200' : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'}`}
                        >
                            {task.mentiuni_operator ? <AlertCircle size={14} className="shrink-0" /> : <MessageSquare size={14} className="shrink-0" />}
                            Editează mențiunile
                        </button>
                    </div>
                    )}

                                    {status !== 'finished' && !!position && <button type="button" onClick={() => { void faPrima(task); }} className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-indigo-700 hover:bg-indigo-50">Fă-o prima azi</button>}
                                    {status !== 'finished' && !pendingPostpone && <button type="button" onClick={() => { void handlePostpone(task); }} className="block w-full rounded-lg bg-amber-50 px-2 py-2 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100">Împinge în ziua următoare →</button>}
                                    {!task._standaloneTaskId && <>
                                        <button type="button" onClick={() => setSelectedOrderForFiles(task)} className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-indigo-700 hover:bg-indigo-50">Gestionare fișiere</button>
                                        <Link href={`/operator/scan?orderId=${task.id}`} className="block rounded-lg px-2 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Scanează QR</Link>
                                        <Link href={`/comenzi/${task.id}`} className="block rounded-lg px-2 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Vizualizează comanda</Link>
                                    </>}
                                    {task._standaloneTaskId && status === 'finished' && <p className="px-2 py-1 text-xs text-slate-500">Fișierele și detaliile sunt disponibile pe cartonaș.</p>}
                                </div>
                            </details>
                            {pendingPostpone && <button data-tour="operator-alert-retry" type="button" onClick={() => { void handlePostpone(task); }} className="col-span-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900 disabled:opacity-50">{postponingTask === operatorTaskId(task) ? "Se actualizează…" : pendingPostpone ? "Retrimite alerta către destinatari" : "Împinge în ziua următoare →"}</button>}
                            {!!task.planificare_resurse?.[activeKey]?.pending_problem_alert && <button data-tour="operator-alert-retry" type="button" onClick={() => { void handleProblemReport(task, task.planificare_resurse?.[activeKey]?.problem_desc || "Problemă raportată"); }} className="col-span-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-700">Retrimite alerta despre problemă</button>}
                            {status === 'finished' && problemActive && <button type="button" aria-pressed="true" onClick={() => { void toggleProblem(task); }} className="col-span-4 rounded-lg bg-red-600 py-2 font-bold text-white">Rezolvă problema</button>}


                        </>
                    )}
                </div>
                </>}
            </OperatorTaskShell>
        );
    };

    if (loadingInit) { return <><Sidebar/><PageSkeleton /></>; }

    return (
        <div data-operator-tour-root className="min-h-screen bg-slate-50 p-2 sm:p-4 md:p-8 font-sans text-slate-800 pb-20 relative">
            <Sidebar/>
            {toastMsg && <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-sm font-medium px-5 py-3 rounded-xl shadow-xl z-50">{toastMsg}</div>}
            
            <div className="flex flex-col gap-3 mb-6 bg-white p-3 md:p-4 rounded-xl shadow-sm border border-slate-200 sticky top-0 z-20">
                <div className="flex flex-col md:flex-row md:flex-wrap xl:flex-nowrap justify-between items-stretch gap-3">
                    <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
                        <Link href={userHomePage(pb.authStore.record?.home_page)} aria-label="Pagina mea de start" title="Pagina mea de start" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"><House size={18} aria-hidden="true"/></Link>
                        <select data-tour="operator-machine" data-ui-type="operatorHeader" value={selectedUtilaj} onChange={handleUtilajChange} disabled={isMachineLocked} className={`h-11 text-lg font-semibold bg-white border border-slate-300 rounded-lg px-3 min-w-0 w-full md:w-auto ${isMachineLocked ? 'text-slate-500 cursor-not-allowed bg-slate-100' : 'cursor-pointer'}`}>
                            <option value="">Alege departamentul</option>{utilaje.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                        <OperatorTutorial machineLocked={isMachineLocked} hasMachine={!!selectedUtilaj} dependenciesEnabled={dependenciesEnabled}/>
                        {isMachineLocked && <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">Fixat</span>}
                    </div>
                    {selectedUtilaj && (
                        <div data-tour="operator-chat" className="w-full flex-1 min-w-[180px] max-w-[720px]">
                            <OperatorChatWidget utilaj={selectedUtilaj} />
                        </div>
                    )}
                    <div data-tour="operator-date" className="flex h-11 w-full shrink-0 items-stretch self-center overflow-hidden rounded-lg border border-slate-200 bg-white divide-x divide-slate-200 md:w-auto">
                        <button aria-label="Ziua anterioară" title="Ziua anterioară" onClick={() => changeDate(-1)} className="grid w-11 shrink-0 place-items-center !rounded-none text-slate-600 hover:bg-slate-50"><ChevronLeft size={18} aria-hidden="true"/></button>
                        <button title="Înapoi la ziua de azi" onClick={() => setCurrentDate(new Date())} className="min-w-28 flex-1 !rounded-none px-4 text-center text-sm font-semibold tabular-nums text-slate-900 hover:bg-slate-50">{currentDate.toDateString() === new Date().toDateString() ? "Azi" : currentDate.toLocaleDateString('ro-RO')}</button>
                        <button aria-label="Ziua următoare" title="Ziua următoare" onClick={() => changeDate(1)} className="grid w-11 shrink-0 place-items-center !rounded-none text-slate-600 hover:bg-slate-50"><ChevronRight size={18} aria-hidden="true"/></button>
                        <button aria-label="Program săptămânal" onClick={() => setShowCalendar(true)} className="grid w-11 shrink-0 place-items-center !rounded-none text-slate-600 hover:bg-slate-50" title="Program săptămânal"><CalendarIcon size={18}/></button>
                        <button onClick={() => { setExportPdfUtilaje(selectedUtilaj ? new Set([selectedUtilaj]) : new Set(utilaje)); setShowExportPdfModal(true); }} className="flex shrink-0 items-center gap-1.5 !rounded-none px-3 text-slate-600 hover:bg-slate-50" title="Exportă în PDF comenzile zilei"><Download size={18}/><span className="hidden text-sm font-medium sm:inline">Export PDF</span></button>
                    </div>
                </div>
            </div>

            {!selectedUtilaj ? <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Alege departamentul ca să vezi lucrările zilei.</div> : (
                <>
                    <p className="mb-2 text-xs text-slate-500">Ordinea vine din calendarul departamentului. O poți schimba din Acțiuni, fără să muți ziua.</p>
                    <CollapsibleSection title="În curs și restanțe" tour="operator-pending" count={tasksInCurs.length} defaultOpen={true} color="bg-indigo-600">
                        {tasksInCurs.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Nimic în lucru.</div> : (<div className="grid items-start grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">{tasksInCurs.map((task, position) => renderTaskCard(task, position))}</div>)}
                    </CollapsibleSection>
                    <CollapsibleSection title="Completate azi" tour="operator-completed" count={tasksFinalizate.length} defaultOpen={false} color="bg-emerald-600">
                        {tasksFinalizate.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Nimic finalizat azi.</div> : (<div className="grid items-start grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">{tasksFinalizate.map(task => renderTaskCard(task))}</div>)}
                    </CollapsibleSection>
                </>
            )}
            
            {/* FIX EROARE TYPESCRIPT AICI: clientName si orderName in loc de folderName */}
            {selectedOrderForFiles && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4" onClick={() => setSelectedOrderForFiles(null)}>
                    <div role="dialog" aria-modal="true" aria-label="Fișierele lucrării" className="bg-white rounded-xl shadow-2xl w-full max-w-3xl h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}><EscapeInchide inchide={() => setSelectedOrderForFiles(null)}/>
                        <div className="border-b border-slate-200 bg-white p-4 text-slate-900 flex justify-between items-center rounded-t-xl"><h3 className="font-bold flex items-center gap-2">Fișiere: {selectedOrderForFiles.client}</h3><button aria-label="Închide fișierele lucrării" onClick={() => setSelectedOrderForFiles(null)} className="text-slate-500 hover:text-slate-900 text-xl">✕</button></div>
                        <div className="p-4 bg-slate-100 flex-1 overflow-auto">{selectedOrderForFiles._standaloneTaskId ? <div className="space-y-4">
                            <p className="text-sm font-semibold text-slate-700">{selectedOrderForFiles.titlu}</p>
                            {([['Fișiere producție', getDisplayPath(selectedOrderForFiles)], ['Fișiere print', getDisplayPathPrint(selectedOrderForFiles)]] as const).map(([label, path]) => <div key={label} className="rounded-lg border border-slate-200 bg-white p-3"><p className="mb-2 text-xs font-semibold text-slate-500">{label}</p>{path ? <><p className="mb-2 break-all font-mono text-xs">{path}</p><OpenExplorerButton value={path} label={`Explorer: ${label}`} /></> : <p className="text-xs text-slate-400">Nu este definită o cale.</p>}</div>)}
                        </div> : <FileManager comandaId={selectedOrderForFiles.id} initialManualPath={selectedOrderForFiles.manual_path || ''} initialManualPathPrint={selectedOrderForFiles.path_nas_print || ''} />}</div>
                    </div>
                </div>
            )}

            {showProblemModal && <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4"><div role="dialog" aria-modal="true" aria-label="Raportează o problemă" className="bg-white rounded-xl shadow-xl w-full max-w-md p-6"><EscapeInchide inchide={() => setShowProblemModal(null)}/><h3 className="text-lg font-semibold text-slate-900 mb-4">Raportează o problemă</h3><textarea className="w-full border border-slate-300 rounded-lg p-3 h-32" placeholder="Descrie..." value={problemText} onChange={e => setProblemText(e.target.value)} /><div className="flex gap-3 mt-4"><button onClick={() => setShowProblemModal(null)} className="flex-1 py-3 text-slate-500 bg-slate-100 rounded-lg">Anulează</button><button onClick={submitProblem} className="flex-1 py-3 bg-red-600 text-white rounded-lg shadow">Trimite</button></div></div></div>}

            {mentiuniModalTask && (
                <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4" onClick={() => setMentiuniModalTask(null)}>
                    <div role="dialog" aria-modal="true" aria-label="Mențiuni" className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}><EscapeInchide inchide={() => setMentiuniModalTask(null)}/>
                        <div className="p-4 border-b bg-slate-50 flex justify-between items-center rounded-t-xl">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><MessageSquare size={18} /> Mențiuni – {mentiuniModalTask.client}</h3>
                            <button type="button" onClick={() => setMentiuniModalTask(null)} className="text-slate-400 hover:text-slate-600 text-xl font-bold px-2">×</button>
                        </div>
                        <div className="p-4 flex-1 min-h-0 flex flex-col">
                            <p className="text-xs text-slate-500 mb-2">Detalii pentru operator. <span className="text-slate-400">Shift+Enter = rând nou.</span></p>
                            <textarea
                                className="shape-card w-full border border-slate-200 p-3 text-sm min-h-[140px] resize-y focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none"
                                placeholder="Scrie aici orice informații utile pentru operator..."
                                value={mentiuniText}
                                onChange={e => setMentiuniText(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) e.preventDefault(); }}
                            />
                        </div>
                        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2 rounded-b-xl">
                            <button type="button" onClick={() => setMentiuniModalTask(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-100">Anulare</button>
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        if (mentiuniModalTask._standaloneTaskId) {
                                            const record = await pb.collection('calendar_entries').getOne(mentiuniModalTask._standaloneTaskId) as unknown as StandaloneTaskRecord;
                                            const metadata = standaloneMetadata(record);
                                            await pb.collection('calendar_entries').update(record.id, { notes: JSON.stringify({ ...metadata, details: mentiuniText }) });
                                        } else {
                                            await pb.collection('comenzi').update(mentiuniModalTask.id, { mentiuni_operator: mentiuniText });
                                        }
                                        showToast('Mențiuni salvate.');
                                        fetchTasks();
                                        setMentiuniModalTask(null);
                                    } catch (err) {
                                        alert('Eroare la salvare: ' + (err instanceof Error ? err.message : String(err)));
                                    }
                                }}
                                className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700"
                            >
                                Salvează
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showCalendar && <WeeklyScheduleModal utilaj={selectedUtilaj} machineNames={machineNames} machineTags={machineTags} onClose={() => setShowCalendar(false)} t={t} />}

            {showExportPdfModal && (
                <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4" onClick={() => setShowExportPdfModal(false)}>
                    <div role="dialog" aria-modal="true" aria-label="Export PDF" className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in zoom-in duration-200" onClick={e => e.stopPropagation()}><EscapeInchide inchide={() => setShowExportPdfModal(false)}/>
                        <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2"><Download className="w-5 h-5" /> Export PDF</h3>
                        <p className="text-sm text-slate-600 mb-4">Pentru ce departamente doriți să exportați comenzile din data <strong>{currentDate.toLocaleDateString('ro-RO')}</strong>?</p>
                        <div className="space-y-2 max-h-60 overflow-y-auto mb-6">
                            {utilaje.map(u => (
                                <label key={u} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                                    <input type="checkbox" checked={exportPdfUtilaje.has(u)} onChange={() => setExportPdfUtilaje(prev => { const next = new Set(prev); if (next.has(u)) next.delete(u); else next.add(u); return next; })} className="w-4 h-4 rounded border-slate-300 text-indigo-600" />
                                    <span className="font-medium text-slate-800">{u}</span>
                                </label>
                            ))}
                        </div>
                        <div className="flex gap-3 justify-end">
                            <button type="button" onClick={() => setShowExportPdfModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 font-medium">Anulare</button>
                            <button type="button" onClick={async () => {
                                if (exportPdfUtilaje.size === 0) return;
                                try {
                                    const records = await pb.collection('comenzi').getFullList<OperatorTask>({ filter: 'in_productie = true && status != "livrat"', sort: 'prioritate,termen_limita', requestKey: null });
                                    const sections = utilaje.filter(u => exportPdfUtilaje.has(u)).map(u => {
                                        const { inCurs, finalizate } = getTasksForUtilajAndDate(records, u, currentDate);
                                        return { utilaj: u, tasks: [...inCurs, ...finalizate] };
                                    });
                                    await exportOperatorPdfMulti(sections, currentDate, getDisplayPath);
                                    setShowExportPdfModal(false);
                                } catch (e) { console.error(e); alert('Eroare la export.'); }
                            }} disabled={exportPdfUtilaje.size === 0} className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                                <Download className="w-4 h-4" /> Exportă PDF
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
