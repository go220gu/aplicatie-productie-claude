"use client";
import type { ListOrder, OrderOption, OrderTag } from '@/lib/orderListModel';
import type { Vehicle } from '@/lib/transportProgram';
import { WorkflowButtons } from '@/components/WorkflowControls';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { useAppFeature } from '@/context/AppFeaturesProvider';

import WorkflowIssueResolveButton from "@/components/WorkflowIssueResolveButton";
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import { sendFromRule, sendSmartNotification, sendStatusNotificationRules } from '@/lib/notifications';
import { usePermissions } from '@/hooks/usePermissions';
import { isOrderDelivered } from '@/lib/orderDelivery';
import { syncCalendarChecks } from '@/lib/calendarDelivery';
import { useActivity } from '@/hooks/useActivity';
import { useLanguage } from '@/context/LanguageContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Settings, ChevronLeft, User, Tractor, Play, Square, PauseCircle, PlusCircle, Copy, RefreshCw, Trash2, ListTodo, Package, Truck, SlidersHorizontal, FileText, ChevronDown } from 'lucide-react';
import FileManager from '@/app/comenzi/[id]/FileManager';
import { activateMachineOnOrder, getMachinesNotInGantt, getMachinesOnOrder } from '@/lib/ganttOrderActions';
import { openWorkflowIssueForm } from '@/lib/workflowIssueLauncher';

// --- DATEPICKER ---
import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ro } from 'date-fns/locale';
registerLocale('ro', ro);

export type MenuSource = 'dashboard' | 'gantt_order' | 'gantt_machine' | 'calendar' | 'calendar_machine' | 'orders';

const LED_KEYS = [ 
    { key: 'aprobare_grafica', labelKey: 'flux_grafica' }, 
    { key: 'proiectare', labelKey: 'flux_proiectare' }, 
    { key: 'dtp', labelKey: 'flux_dtp' }, 
    { key: 'aprovizionare', labelKey: 'flux_aprov' } 
] as const;

type MentionUser = { id: string; nume_complet?: string; name?: string; email?: string };
type DeliveryPreview = Pick<ListOrder, 'client' | 'titlu'>;
type MenuTarget = { orderId: string | null; machineKey?: string };
type ContextAction = (...args:
    | ['date', MenuTarget & { start: Date; end: Date }]
    | ['progress', MenuTarget & { progress: number }]
) => Promise<void>;

interface ContextMenuProps {
    orderId: string | null;
    machineKey?: string; 
    x: number;
    y: number;
    onClose: () => void;
    onUpdate?: () => void;
    onContextAction?: ContextAction;
    source?: MenuSource;
    inactiveMachines?: string[];
    onActivateMachine?: (machine: string) => void;
    onDeleteMachine?: (machineKey: string) => void;
    // --- NOI ---
    onSplitMachine?: (key: string) => void;
    onReworkMachine?: (key: string) => void;
    isInSarcinileMele?: boolean;
    onToggleSarcinileMele?: () => void;
    onEditProduction?: (anchor: HTMLElement) => void;
    onOpenOperationDetails?: () => void;
}

const playDing = () => { try { const AudioContext = window.AudioContext || (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext; if (!AudioContext) return; const ctx = new AudioContext(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); osc.type = 'sine'; osc.frequency.setValueAtTime(1200, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.5); gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5); osc.start(); osc.stop(ctx.currentTime + 0.5); } catch {} };

const MenuLayoutContext = createContext({ primary: ['planning', 'file_storage'], expanded: false });

const MenuSection = ({ id, title, children, defaultOpen = false, visible = true }: { id: string, title: string, children: React.ReactNode, defaultOpen?: boolean, visible?: boolean }) => { 
    const layout = useContext(MenuLayoutContext);
    const index = layout.primary.indexOf(id);
    const isPrimary = index >= 0;
    const [isOpen, setIsOpen] = useState(defaultOpen || id === 'planning' && isPrimary);
    if (!visible) return null;
    return ( 
        <div data-menu-section={id} hidden={!isPrimary && !layout.expanded} style={{ order: isPrimary ? index : 200, display: !isPrimary && !layout.expanded ? 'none' : undefined }} className="border-b border-slate-100 last:border-0"> 
            <button type="button" aria-expanded={isOpen} aria-controls={`context-section-${id}`} onClick={() => setIsOpen(!isOpen)} className="w-full flex justify-between items-center px-2.5 py-2 bg-slate-50/80 hover:bg-slate-100 text-xs font-bold text-slate-600 transition-colors rounded-t"> 
                {title} <span className="text-slate-400 font-mono text-[10px]">{isOpen ? '−' : '+'}</span> 
            </button> 
            {isOpen && <div id={`context-section-${id}`} className="px-2.5 py-1.5 bg-white animate-in slide-in-from-top-1 duration-150">{children}</div>} 
        </div> 
    ); 
};

export default function OrderContextMenu({ orderId, machineKey, x, y, onClose, onUpdate, onContextAction, source = 'dashboard', inactiveMachines = [], onActivateMachine, onDeleteMachine, onSplitMachine, onReworkMachine, isInSarcinileMele, onToggleSarcinileMele, onEditProduction, onOpenOperationDetails }: ContextMenuProps) {
    const { t, locale } = useLanguage();
    const issuesEnabled=useAppFeature('workflowIssues'), operationEditingEnabled=useAppFeature('calendarOperationEditing');
    const workflowMachinesEnabled = useAppFeature('operationDependencies');
    const english = locale === 'en';
    const { can } = usePermissions();
    const { currentSession, startActivity, stopActivity } = useActivity();
    const isTimerActiveHere = currentSession?.comanda === orderId;
    const isTimerActiveElsewhere = currentSession && currentSession.comanda !== orderId;

    const permLevel = can('meniu_contextual'); 
    const isReadOnly = permLevel === 'view';

    const [orderData, setOrderData] = useState<ListOrder | null>(null);
    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState("");
    
    const [taskText, setTaskText] = useState("");
    const [isSavingTask, setIsSavingTask] = useState(false);

    const [localProgress, setLocalProgress] = useState<number>(0);
    const [mounted, setMounted] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [workflowPresets, setWorkflowPresets] = useState<{ id: string; nume: string; tags_utilaje?: string[]; tags_persoane?: string[] }[]>([]);
    const [presetsLoading, setPresetsLoading] = useState(true), [presetSaving, setPresetSaving] = useState(false);
    const [presetError, setPresetError] = useState(''), [presetNotice, setPresetNotice] = useState(''), [presetAttempt, setPresetAttempt] = useState(0);
    const presetLock = useRef(false);
    const [isSending, setIsSending] = useState(false);
    const [messageSent, setMessageSent] = useState(false);
    const [statusList, setStatusList] = useState<OrderOption[]>([]);
    const [priorityList, setPriorityList] = useState<OrderOption[]>([]);
    const [machineColors, setMachineColors] = useState<Record<string, string>>({});
    
    const [tagCategories, setTagCategories] = useState<Record<string, 'utilaj' | 'persoana'>>({});
    const [quickTag, setQuickTag] = useState("");
    const [tagInputType, setTagInputType] = useState<'persoana' | 'utilaj'>('persoana'); 
    const [allTagsList, setAllTagsList] = useState<string[]>([]);
    const [deliveryHeatmap, setDeliveryHeatmap] = useState<Record<string, DeliveryPreview[]>>({});
    const [usersList, setUsersList] = useState<MentionUser[]>([]);
    const [showMentions, setShowMentions] = useState(false);
    const [mentionQuery, setMentionQuery] = useState("");
    const chatInputRef = useRef<HTMLInputElement>(null);
    const [mentionDropdownRect, setMentionDropdownRect] = useState<{ top: number; left: number; width: number } | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [moreActions, setMoreActions] = useState(false);
    const [visibleSections, setVisibleSections] = useState<Record<string, boolean>>({
        progress: false, 
        time: true,
        available_machines: true,
        gantt_quick_machine: true,
        file_storage: true,
        gantt_actions: true,
        tags: true,
        planning: true,
        logistics: true,
        flux: true,
        quick_task: true,
        chat: true,
        transport: true
    });
    const [transportVehicles, setTransportVehicles] = useState<Vehicle[]>([]);
    const [transportVehicleId, setTransportVehicleId] = useState<string>('');
    const [transportDate, setTransportDate] = useState<Date | null>(null);
    const [transportSaving, setTransportSaving] = useState(false);
    const [activatingGanttMachine, setActivatingGanttMachine] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        if (permLevel !== 'edit') { setPresetsLoading(false); return; }
        let alive = true;
        setPresetsLoading(true); setPresetError('');
        pb.collection('configuratii_productie').getFullList<(typeof workflowPresets)[number]>({ sort: 'nume', requestKey: null })
            .then(rows => { if (alive) setWorkflowPresets(rows); })
            .catch(() => { if (alive) setPresetError('Workflow-urile nu au putut fi încărcate.'); })
            .finally(() => { if (alive) setPresetsLoading(false); });
        return () => { alive = false; };
    }, [presetAttempt, permLevel]);

    const applyWorkflowPreset = async (presetId: string) => {
        const preset = workflowPresets.find(item => item.id === presetId);
        if (!preset || !orderId || permLevel !== 'edit' || presetLock.current) return;
        const target = orderId;
        presetLock.current = true; setPresetSaving(true); setPresetError(''); setPresetNotice('');
        try {
            const current = await pb.collection('comenzi').getOne<ListOrder>(target, { requestKey: null });
            const merge = (existing: unknown, added: unknown) => [...new Set([...(Array.isArray(existing) ? existing : []), ...(Array.isArray(added) ? added : [])].filter((value): value is string => typeof value === 'string'))];
            const saved = await pb.collection('comenzi').update<ListOrder>(target, {
                tags_utilaje: merge(current.tags_utilaje, preset.tags_utilaje),
                tags_persoane: merge(current.tags_persoane, preset.tags_persoane),
            }, { requestKey: null });
            let tags = saved.tags_utilaje, warning = '';
            if (workflowMachinesEnabled) {
                try {
                    const synced = await workflowRequest<{ tags: string[]; warning?: string }>({ action: 'syncMachines', target, previousTags: current.tags_utilaje || [] });
                    tags = synced.tags; warning = synced.warning || ''; signalWorkflow();
                } catch { warning = 'Configurația a fost salvată, dar sincronizarea utilajelor cu workflow-ul nu a reușit. Redeschide workflow-ul pentru verificare.'; }
            }
            setOrderData((previous) => previous?.id === target ? { ...previous, ...saved, tags_utilaje: tags } : previous);
            setHasChanges(true); setPresetNotice(warning || 'Workflow aplicat și salvat.'); onUpdate?.();
        } catch { setPresetError('Configurația nu a putut fi aplicată. Reîncearcă.'); }
        finally { presetLock.current = false; setPresetSaving(false); }
    };
    
    useEffect(() => { 
        setMounted(true); 
        const savedPrefs = localStorage.getItem('vertex_menu_prefs');
        if (savedPrefs) {
            try {
                const prefs = JSON.parse(savedPrefs);
                setVisibleSections(previous => ({ ...previous, ...prefs }));
            } catch { /* Keep defaults for invalid preferences. */ }
        }

        const loadDefs = async () => { 
            try { 
                const [s, p, t, u] = await Promise.all([ 
                    pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine' }),
                    pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine' }),
                    pb.collection('global_tags').getFullList<OrderTag>(),
                    pb.collection('users').getFullList<MentionUser>({ sort: 'nume_complet', fields: 'id,nume_complet,email,name' }).catch(() => [])
                ]); 
                setStatusList(s); setPriorityList(p); setUsersList(u || []);
                pb.collection('transport_vehicles').getFullList<Vehicle>({ sort: 'alias' }).then(setTransportVehicles).catch(() => setTransportVehicles([]));
                
                const colors: Record<string, string> = {}; 
                const cats: Record<string, 'utilaj'|'persoana'> = {};
                t.forEach((tag) => {
                    colors[tag.nume] = tag.culoare;
                    if (tag.tip === 'utilaj' || tag.category === 'utilaj') cats[tag.nume] = 'utilaj';
                    else cats[tag.nume] = 'persoana';
                });
                setMachineColors(colors); 
                setTagCategories(cats);
                setAllTagsList(t.map((tag) => tag.nume));
            } catch {} 
        }; 
        loadDefs(); 
        document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = 'auto'; }; 
    }, []);
    
    useEffect(() => {
        if (!orderId) return;
        let active = true;
        setLoading(true);
        pb.collection('comenzi').getOne<ListOrder>(orderId, { requestKey: null }).then(order => {
            if (!active) return;
            const plan = machineKey ? order.planificare_resurse?.[machineKey] : undefined;
            setOrderData(order);
            setLocalProgress(Number((plan ? plan.progress : order.progres_manual) || 0));
        }).catch(() => {
            if (active) setOrderData(null);
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [orderId, machineKey]);

    useEffect(() => {
        async function fetchDeliveries() {
            try {
                const records = await pb.collection('comenzi').getFullList<Pick<ListOrder, 'client' | 'titlu' | 'termen_limita'>>({ filter: 'termen_limita != "" && status != "livrat" && status != "anulata"', fields: 'termen_limita,client,titlu' });
                const map: Record<string, DeliveryPreview[]> = {};
                records.forEach(rec => { 
                    const dateKey = new Date(rec.termen_limita).toISOString().split('T')[0]; 
                    if(!map[dateKey]) map[dateKey] = [];
                    map[dateKey].push({ client: rec.client, titlu: rec.titlu });
                });
                setDeliveryHeatmap(map);
            } catch {}
        }
        fetchDeliveries();
    }, []);

    const toggleSection = (key: string) => {
        const newState = { ...visibleSections, [key]: !visibleSections[key] };
        setVisibleSections(newState);
        localStorage.setItem('vertex_menu_prefs', JSON.stringify(newState));
    };

    const getDayClassName = (date: Date) => {
        const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
        const dateKey = offsetDate.toISOString().split('T')[0];
        const count = deliveryHeatmap[dateKey]?.length || 0;
        let baseClass = "";
        if (new Date().toDateString() === date.toDateString()) { baseClass += "day-today "; }
        if (window.innerWidth < 768) baseClass += "day-mobile-small "; 
        if (count >= 3) return `${baseClass} day-busy-red`;
        if (count === 2) return `${baseClass} day-busy-yellow`;
        if (count === 1) return `${baseClass} day-busy-green`;
        return `${baseClass} day-free`;
    };

    const renderDayContents = (day: number, date: Date) => {
        const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
        const dateKey = offsetDate.toISOString().split('T')[0];
        const orders = deliveryHeatmap[dateKey];
        if (orders && orders.length > 0) {
            const tooltipText = orders.map(o => `• ${o.client}`).join('\n');
            return <div title={tooltipText}>{day}</div>;
        }
        return <div>{day}</div>;
    };

    const handleCloseWithRefresh = () => { if (hasChanges && onUpdate) onUpdate(); onClose(); };
    const handleDateChange = async (date: Date | null) => { if (isReadOnly || !orderData || !date) return; const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000)); const isoString = offsetDate.toISOString(); if (onContextAction) { await onContextAction('date', { start: new Date(orderData.data_start), end: offsetDate, orderId, machineKey }); } else { await pb.collection('comenzi').update(orderId!, { termen_limita: isoString }); } setOrderData({ ...orderData, termen_limita: isoString }); setHasChanges(true); };
    const handleActivate = (m: string) => { if (onActivateMachine && !isReadOnly) { onActivateMachine(m); setHasChanges(true); } };
    const handleQuickGanttMachine = async (machineName: string) => {
        if (isReadOnly || !orderId) return;
        setActivatingGanttMachine(machineName);
        try {
            if (onActivateMachine) {
                onActivateMachine(machineName);
                setHasChanges(true);
            } else {
                const { addedToProduction } = await activateMachineOnOrder(orderId, machineName);
                const updated = await pb.collection('comenzi').getOne<ListOrder>(orderId, { requestKey: null });
                setOrderData(updated);
                setHasChanges(true);
                if (addedToProduction) playDing();
            }
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Nu s-a putut adăuga utilajul în Gantt.';
            alert(msg);
        } finally {
            setActivatingGanttMachine(null);
        }
    };
    const handleDeleteCurrentMachine = () => { if (onDeleteMachine && machineKey && !isReadOnly) { if(confirm(t('confirm_remove_machine'))) { onDeleteMachine(machineKey); onClose(); } } };
    const shiftTime = (days: number) => { if (isReadOnly || !orderData || !onContextAction) return; let start, end; if (machineKey) { const machine = orderData.planificare_resurse?.[machineKey]; if (!machine) return; start = new Date(machine.start); end = new Date(machine.end); } else { start = new Date(orderData.data_start); end = new Date(orderData.termen_limita); } const deltaMs = days * 24 * 60 * 60 * 1000; start.setTime(start.getTime() + deltaMs); end.setTime(end.getTime() + deltaMs); onContextAction('date', { start, end, orderId, machineKey }); setHasChanges(true); if(!machineKey) { setOrderData({...orderData, data_start: start.toISOString(), termen_limita: end.toISOString()}); } };
    const extendTime = (days: number) => { if (isReadOnly || !orderData || !onContextAction) return; let start, end; if (machineKey) { const machine = orderData.planificare_resurse?.[machineKey]; if (!machine) return; start = new Date(machine.start); end = new Date(machine.end); } else { start = new Date(orderData.data_start); end = new Date(orderData.termen_limita); } const deltaMs = days * 24 * 60 * 60 * 1000; end.setTime(end.getTime() + deltaMs); onContextAction('date', { start, end, orderId, machineKey }); setHasChanges(true); if(!machineKey) { setOrderData({...orderData, termen_limita: end.toISOString()}); } };
    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => { if(!isReadOnly) setLocalProgress(parseInt(e.target.value)); };
    const commitProgress = async () => { if (isReadOnly || !orderData) return; if (onContextAction) await onContextAction('progress', { progress: localProgress, orderId, machineKey }); else if(!machineKey) await pb.collection('comenzi').update(orderId!, { progres_manual: localProgress }); setOrderData(prev => prev ? { ...prev, progres_manual: localProgress } : prev); setHasChanges(true); };
    const handleQuickMessage = async () => {
        if (!msg.trim() || !orderData) return;
        setIsSending(true);
        const user = pb.authStore.model;
        const myName = user?.nume_complet || user?.name || user?.email || 'Coleg';
        
        // Verificăm dacă mesajul conține @mention (whisper = privat)
        const mentionedUserIds = new Set<string>();
        const allTags = await pb.collection('global_tags').getFullList<Pick<OrderTag, 'nume' | 'user_associated'>>({ fields: 'nume,user_associated' }).catch(() => []);
        for (const tag of allTags) {
            if (msg.includes(`@${tag.nume}`) && tag.user_associated && tag.user_associated !== user?.id) {
                mentionedUserIds.add(tag.user_associated);
            }
        }
        // Fallback: match @Nume din mesaj și rezolvă după usersList (autocomplete-ul folosește useri, nu tag-uri)
        const mentionParts = msg.match(/@[^\s@]+(?:\s+[^\s@]+)*/g) || [];
        for (const part of mentionParts) {
            const namePart = part.slice(1).trim().toLowerCase();
            if (!namePart) continue;
            const found = usersList.find((u) => {
                const full = (u.nume_complet || u.name || u.email || '').toLowerCase();
                return full && (full === namePart || full.includes(namePart) || namePart.includes(full));
            });
            if (found && found.id !== user?.id) mentionedUserIds.add(found.id);
        }
        const isWhisper = mentionedUserIds.size > 0;
        
        await pb.collection('comentarii').create({ comanda_id: orderId, user_id: user?.id, text: msg });
        
        // Dacă e whisper (@mention), trimite DOAR la menționați, NU la toată echipa
        if (isWhisper) {
            await sendSmartNotification('comanda_mention', { titlu: orderData.titlu, client: orderData.client, nume_utilizator: myName, mesaj: msg.slice(0, 100) }, Array.from(mentionedUserIds), `/comenzi/${orderId}`);
        } else {
            // Mesaj normal → toată echipa
            await sendFromRule('chat_mesaj_rapid', { titlu: orderData.titlu, mesaj: msg }, { comandaId: orderId!, link: `/comenzi/${orderId}` });
        }
        
        playDing(); setMessageSent(true); setMsg(""); setShowMentions(false); setIsSending(false); setTimeout(() => { handleCloseWithRefresh(); }, 800);
    };
    const insertMention = (name: string) => { const newVal = msg.replace(/@[^@]*$/, `@${name} `); setMsg(newVal); setShowMentions(false); setMentionDropdownRect(null); };
    const handleMsgChange = (val: string) => { setMsg(val); const m = val.match(/@([^@]*)$/); if (m) { setShowMentions(true); setMentionQuery(m[1].trim().toLowerCase()); } else { setShowMentions(false); setMentionDropdownRect(null); } };
    const filteredMentionUsers = mentionQuery ? usersList.filter((u) => (u.nume_complet || u.name || u.email || '').toLowerCase().includes(mentionQuery)).slice(0, 6) : usersList.slice(0, 6);

    useEffect(() => {
        if (showMentions && filteredMentionUsers.length > 0 && chatInputRef.current) {
            const id = requestAnimationFrame(() => {
                const rect = chatInputRef.current?.getBoundingClientRect();
                if (rect) setMentionDropdownRect({ left: rect.left, top: rect.bottom + 4, width: rect.width });
            });
            return () => cancelAnimationFrame(id);
        } else {
            setMentionDropdownRect(null);
        }
    }, [showMentions, filteredMentionUsers.length, mentionQuery]);
    
    const handleAddTask = async () => {
        if (!taskText.trim() || !orderId) return;
        setIsSavingTask(true);
        const user = pb.authStore.model;
        let cleanText = taskText;
        let deadline = null;
        const now = new Date();
        if (taskText.startsWith('/azi')) { deadline = new Date(); cleanText = taskText.replace('/azi', '').trim(); } 
        else if (taskText.startsWith('/maine')) { deadline = new Date(); deadline.setDate(now.getDate() + 1); cleanText = taskText.replace('/maine', '').trim(); } 
        else if (taskText.startsWith('/poimaine')) { deadline = new Date(); deadline.setDate(now.getDate() + 2); cleanText = taskText.replace('/poimaine', '').trim(); } 
        else if (taskText.startsWith('/saptamana asta')) { const day = now.getDay(); const diff = now.getDate() - day + (day === 0 ? 0 : 7); deadline = new Date(now.setDate(diff)); cleanText = taskText.replace('/saptamana asta', '').trim(); }
        if (deadline) deadline.setHours(23, 59, 0, 0);
        try { await pb.collection('personal_tasks').create({ user: user?.id, comanda: orderId, text: cleanText, done: false, progress: 0, deadline: deadline ? deadline.toISOString() : null }); setTaskText(""); playDing(); setHasChanges(true); } catch (e) { console.error(e); } finally { setIsSavingTask(false); }
    };

    const updateField = async (f: 'status' | 'prioritate' | 'tip_deadline', v: string) => {
        if(isReadOnly) return; 
        const updates: Partial<ListOrder> = { [f]: v };
        if (f === 'status' && (isOrderDelivered(v, statusList) || v === 'livrat_partial')) { updates.in_productie = false; }
        const prevStatus = orderData?.status;
        await pb.collection('comenzi').update(orderId!, updates); 
        setOrderData(prev => prev ? { ...prev, ...updates } : prev);
        setHasChanges(true);
        if (f === 'status' && prevStatus !== v) {
            await syncCalendarChecks(pb, orderId!, v, statusList);
            const statusNume = statusList.find((s) => s.slug === v)?.nume || v;
            try {
                await sendFromRule('comanda_status', { titlu: orderData?.titlu, client: orderData?.client, status: statusNume }, { comandaId: orderId!, link: `/comenzi/${orderId}` });
            } catch (err) { console.error('[ContextMenu] sendFromRule comanda_status', err); }
            try {
                await sendStatusNotificationRules(orderId!, v, { titlu: orderData?.titlu, client: orderData?.client, status: statusNume });
            } catch (err) { console.error('[ContextMenu] sendStatusNotificationRules', err); }
        }
    };
    const cycleLed = async (key: string) => { if(isReadOnly || !orderData) return; const states = ['nepornit', 'in_curs', 'terminat', 'oprit']; const nextVal = states[(states.indexOf(orderData.status_flux?.[key] || 'nepornit') + 1) % states.length]; const newFlux = { ...orderData.status_flux, [key]: nextVal }; setOrderData(prev => prev ? { ...prev, status_flux: newFlux } : prev); await pb.collection('comenzi').update(orderId!, { status_flux: newFlux }); setHasChanges(true); };
    const getLedColor = (val: string) => { switch(val) { case 'terminat': return 'bg-green-500 border-green-600'; case 'in_curs': return 'bg-yellow-400 border-yellow-500'; case 'oprit': return 'bg-red-500 border-red-600'; default: return 'bg-slate-200 border-slate-300'; } };
    const handleAddTag = async (tagToAdd: string) => { if(!tagToAdd || !orderData) return; const targetField = tagInputType === 'utilaj' ? 'tags_utilaje' : 'tags_persoane'; const currentTags = orderData[targetField] || []; if(!currentTags.includes(tagToAdd)) { const newTags = [...currentTags, tagToAdd]; await pb.collection('comenzi').update(orderId!, { [targetField]: newTags }); setOrderData({...orderData, [targetField]: newTags}); setHasChanges(true); } setQuickTag(""); };
    const toggleTagType = () => { setTagInputType(prev => prev === 'persoana' ? 'utilaj' : 'persoana'); };
    const toggleGantt = async () => { if (!orderData) return; if (!orderData.in_productie) { if (orderData.tip_deadline === 'tbd' || (!orderData.termen_limita && orderData.tip_deadline !== 'in_transe')) { alert("⛔ " + t('cannot_plan_tbd')); return; } } const newVal = !orderData.in_productie; await pb.collection('comenzi').update(orderId!, { in_productie: newVal }); setOrderData({...orderData, in_productie: newVal}); setHasChanges(true); };
    const updateLogisticsType = async (type: string) => { if (isReadOnly || !orderData) return; const updates: Partial<ListOrder> = { montaj: false, livrare_curier: false }; if (type === 'montaj') updates.montaj = true; else if (type === 'curier') updates.livrare_curier = true; else if (type === 'ridicare') updates.info_livrare = 'RIDICARE'; else if (type === 'livrare' && orderData.info_livrare === 'RIDICARE') updates.info_livrare = ''; await pb.collection('comenzi').update(orderId!, updates); setOrderData({...orderData, ...updates}); setHasChanges(true); };
    const updateLogisticsDetails = async (text: string) => { if (isReadOnly || !orderData) return; const field = orderData.montaj ? 'info_montaj' : 'info_livrare'; await pb.collection('comenzi').update(orderId!, { [field]: text }); setOrderData({...orderData, [field]: text}); setHasChanges(true); };
    const currentLogisticsType = orderData?.montaj ? 'montaj' : orderData?.livrare_curier ? 'curier' : (orderData?.info_livrare === 'RIDICARE' ? 'ridicare' : 'livrare');
    const filteredTags = quickTag ? allTagsList.filter(t => t.toLowerCase().includes(quickTag.toLowerCase())).slice(0, 5) : [];
    const machinesOnOrder = orderData ? getMachinesOnOrder(orderData) : [];
    const machinesNotInGantt = orderData ? getMachinesNotInGantt(orderData) : [];

    if (!mounted || !orderId) return null;
    let left = x; let top = y;
    const isMachine = !!machineKey;
    const primarySections = isMachine ? ['progress', 'time', 'planning'] : source === 'calendar_machine' ? ['file_storage'] : ['planning', 'file_storage', 'progress'];
    const showMoveControls = (source === 'gantt_order' || source === 'gantt_machine') && !isReadOnly;

    if (typeof window !== 'undefined') {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        if (winW < 768) { left = (winW - 288) / 2; top = Math.max(50, y - 200); if (top + 400 > winH) top = winH - 450; } 
        else { if (x + 300 > winW) left = x - 300; if (y + 500 > winH) top = y - 500; }
        if (left < 10) left = 10; if (top < 10) top = 10;
    }

    return createPortal(
        <div role="dialog" aria-label={english ? 'Order actions' : 'Acțiuni comandă'} style={{ position: 'fixed', top, left, zIndex: 99999 }} className="w-72 max-w-[calc(100vw-20px)] bg-white rounded-xl shadow-xl border border-slate-200 text-sm flex flex-col overflow-visible animate-in fade-in zoom-in-95 duration-100 font-sans max-h-[85vh]" onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
            <style jsx global>{` @media (max-width: 768px) { .react-datepicker-popper { position: fixed !important; top: 50% !important; left: 50% !important; transform: translate(-50%, -50%) !important; z-index: 100000 !important; } .day-mobile-small { margin: 0 !important; width: 1.7rem !important; line-height: 1.7rem !important; font-size: 0.9rem !important; } } .react-datepicker-popper { z-index: 100000 !important; } .react-datepicker__input-container input { width: 100%; background: transparent; font-weight: bold; cursor: pointer; outline: none; } .day-busy-red { color: #dc2626 !important; font-weight: 900 !important; background-color: #fee2e2 !important; border-radius: 50%; } .day-busy-yellow { color: #d97706 !important; font-weight: 900 !important; background-color: #fef3c7 !important; border-radius: 50%; } .day-busy-green { color: #16a34a !important; font-weight: 900 !important; background-color: #dcfce7 !important; border-radius: 50%; } .day-free { color: #1e293b !important; } .day-today { border: 2px solid #2563eb !important; font-weight: bold !important; background-color: transparent; } .day-today.day-free { background-color: transparent !important; } `}</style>
            <div onClick={handleCloseWithRefresh} className="fixed inset-0 -z-10 bg-black/20 backdrop-blur-[1px]" /> 
            
            <div className="overflow-y-auto custom-scrollbar flex-1">
                {loading ? <div className="p-4 text-center">...</div> : !orderData ? <div className="p-4 text-red-500">Err</div> : (
                    <>
                        <div className="bg-slate-800 text-white px-3 py-2 shrink-0 sticky top-0 z-20 rounded-t-xl">
                            {showSettings ? (
                                <div className="flex items-center w-full">
                                    <button aria-label={english ? 'Back to actions' : 'Înapoi la acțiuni'} onClick={() => setShowSettings(false)} className="mr-2 text-slate-300 hover:text-white"><ChevronLeft size={18}/></button>
                                    <span className="font-bold">{t('menu_config')}</span>
                                </div>
                            ) : (
                                <>
                                    <div className="flex justify-between items-start gap-2 mb-1.5">
                                        <div className="flex flex-col overflow-hidden flex-1 min-w-0">
                                            <span className="font-bold truncate text-sm">{isMachine ? `🚜 ${machineKey}` : orderData.client}</span>
                                            {!isMachine && <span className="text-[10px] text-slate-300 truncate">{orderData.titlu}</span>}
                                            {orderData.ibee_id && <span className="text-[9px] font-mono text-yellow-400">#{orderData.ibee_id}</span>}
                                        </div>
                                        <div className="flex items-center gap-0.5 shrink-0">
                                            <button onClick={() => setShowSettings(true)} className="text-slate-400 hover:text-white p-1" title={t('settings_title')}><Settings size={12}/></button>
                                            <button aria-label={english ? 'Close order actions' : 'Închide acțiunile comenzii'} onClick={handleCloseWithRefresh} className="text-slate-400 hover:text-white font-bold px-1.5 text-base leading-none">✕</button>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 pt-1 border-t border-slate-600/50 flex-wrap">
                                        {isTimerActiveHere ? (
                                            <button onClick={stopActivity} className="bg-red-500 hover:bg-red-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5 animate-pulse"><Square size={10} fill="currentColor"/> STOP</button>
                                        ) : (
                                            <>
                                                <button onClick={() => orderId && startActivity(orderId)} className="bg-green-600 hover:bg-green-700 text-white px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5"><Play size={10} fill="currentColor"/> START</button>
                                                {isTimerActiveElsewhere && (
                                                    <button onClick={stopActivity} className="bg-orange-500 hover:bg-orange-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5" title={t('stop_background_activity')}><PauseCircle size={10}/> ALT</button>
                                                )}
                                            </>
                                        )}
                                        {issuesEnabled && <button type="button" onClick={() => { if (openWorkflowIssueForm(orderId)) handleCloseWithRefresh(); }} className="rounded border border-rose-300/40 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-100 hover:bg-rose-500/30">{english ? 'Report a problem' : 'Semnalează problemă'}</button>}<WorkflowIssueResolveButton orderId={orderId} onResolved={onUpdate} className="rounded border border-emerald-300/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/30" />
                                        {!isMachine && onToggleSarcinileMele && (
                                            <button onClick={onToggleSarcinileMele} className={`px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5 border ${isInSarcinileMele ? 'bg-blue-600 text-white border-blue-500' : 'bg-slate-600/80 text-slate-200 border-slate-500 hover:bg-slate-500'}`} title={isInSarcinileMele ? 'Scoate din Sarcinile mele' : 'Adaugă la Sarcinile mele'}><ListTodo size={10}/> Sarcinile mele</button>
                                        )}
                                        {!isMachine && orderId && (
                                            <Link href={`/comenzi/${orderId}/estimari?tab=aprovizionare`} onClick={(e) => e.stopPropagation()} className="w-7 h-7 flex items-center justify-center rounded border border-slate-500 bg-slate-600/80 text-slate-200 hover:bg-amber-600 hover:text-white hover:border-amber-500 transition shrink-0" title="Centralizator Aprovizionare"><Package size={14}/></Link>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        {showSettings ? (
                            <div className="p-3 space-y-2 bg-slate-50 min-h-[200px]">
                                <p className="text-xs text-slate-500 font-bold uppercase mb-2">{t('show_sections')}</p>
                                {Object.keys(visibleSections).map(key => (
                                    <label key={key} className="flex items-center justify-between p-2 bg-white rounded border border-slate-200 cursor-pointer">
                                        <span className="capitalize text-sm text-slate-700">{({
                                            progress: t('progress_section'),
                                            time: t('time_change'),
                                            available_machines: t('machines_available'),
                                            gantt_quick_machine: t('gantt_quick_machine'),
                                            file_storage: t('file_storage_section'),
                                            gantt_actions: t('gantt_actions'),
                                            tags: t('quick_tags'),
                                            planning: t('planning_info'),
                                            logistics: t('logistics'),
                                            flux: t('flux_status'),
                                            quick_task: t('quick_task'),
                                            chat: t('communication'),
                                            transport: 'Transport',
                                        } as Record<string, string>)[key] ?? key.replace('_', ' ')}</span>
                                        <div className={`w-10 h-5 rounded-full relative transition ${visibleSections[key] ? 'bg-green-500' : 'bg-slate-300'}`}>
                                            <input type="checkbox" checked={visibleSections[key]} onChange={() => toggleSection(key)} className="opacity-0 w-full h-full absolute cursor-pointer"/>
                                            <div className={`w-3 h-3 bg-white rounded-full absolute top-1 transition-all ${visibleSections[key] ? 'left-6' : 'left-1'}`}/>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        ) : (
                            <MenuLayoutContext.Provider value={{ primary: primarySections, expanded: moreActions }}>
                            <div className="flex flex-col">
                                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-2 py-1.5">
                                    <WorkflowButtons target={orderId}/>
                                    {permLevel === 'edit' && <select aria-label={english ? 'Choose workflow' : 'Alege workflow'} value="" disabled={presetsLoading || presetSaving || !workflowPresets.length} onChange={event => { void applyWorkflowPreset(event.target.value); }} className="ml-auto min-w-0 max-w-[60%] rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-50">
                                        <option value="">{presetSaving ? 'Se aplică…' : presetsLoading ? 'Se încarcă…' : english ? 'Choose workflow' : 'Alege workflow'}</option>
                                        {workflowPresets.map(preset => <option key={preset.id} value={preset.id}>{preset.nume}</option>)}
                                    </select>}
                                    {presetError && <p role="alert" className="w-full text-[10px] text-red-700">{presetError} {workflowPresets.length === 0 && <button type="button" onClick={() => setPresetAttempt(value => value + 1)} className="underline">Reîncearcă</button>}</p>}
                                    {presetNotice && <p role="status" className="w-full text-[10px] text-slate-600">{presetNotice}</p>}
                                </div>
                                {(onEditProduction || onOpenOperationDetails) && <div className="order-first space-y-1 border-b border-slate-100 p-2">
                                    {operationEditingEnabled && onEditProduction && !isReadOnly && <button type="button" onClick={event => { if (hasChanges) onUpdate?.(); onEditProduction(event.currentTarget); }} className="flex w-full items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-2 text-left text-xs font-semibold text-indigo-700 hover:bg-indigo-100"><SlidersHorizontal size={14}/>{english ? 'Progress · Done · Problem' : 'Progres · Gata · Problemă'}</button>}
                                    {onOpenOperationDetails && !isReadOnly && <button type="button" onClick={() => { if (hasChanges) onUpdate?.(); onOpenOperationDetails(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-600 hover:bg-slate-100"><FileText size={14}/>{english ? 'Operation details' : 'Detaliile operației'}</button>}
                                </div>}
                                <button type="button" aria-expanded={moreActions} onClick={() => setMoreActions(value => !value)} style={{ order: 100 }} className="flex w-full items-center justify-between gap-2 border-y border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
                                    {moreActions ? (english ? 'Fewer actions' : 'Mai puține acțiuni') : (english ? 'More actions' : 'Mai multe acțiuni')}
                                    <ChevronDown size={14} className={`transition-transform ${moreActions ? 'rotate-180' : ''}`}/>
                                </button>
                                {visibleSections.progress && (
                                    <MenuSection id="progress" title={t('progress_section')} defaultOpen={false} visible={visibleSections.progress}>
                                            <div className="p-1">
                                                <div className="flex justify-between mb-1"><span className="font-bold text-blue-800 text-xs uppercase">{isMachine ? t('progress_machine') : t('progress_order')}</span><span className="font-bold text-blue-900">{localProgress}%</span></div>
                                                <input type="range" min="0" max="100" step="5" value={localProgress} disabled={isReadOnly} onChange={handleSliderChange} onMouseUp={commitProgress} onTouchEnd={commitProgress} className={`w-full h-2 bg-blue-200 rounded-lg accent-blue-600 ${isReadOnly ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`} />
                                            </div>
                                    </MenuSection>
                                )}

                                {/* SECTIUNE GANTT */}
                                {isMachine && !isReadOnly && (
                                    <MenuSection id="gantt_actions" title={"🔧 " + t('gantt_actions')} defaultOpen={true} visible={visibleSections.gantt_actions}>
                                        <div className="grid grid-cols-2 gap-2">
                                            {onSplitMachine && (
                                                <button onClick={() => { onSplitMachine(machineKey!); onClose(); }} className="flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-1.5 rounded text-xs font-bold hover:bg-blue-100 border border-blue-100 justify-center">
                                                    <Copy size={12}/> {t('split_pause')}
                                                </button>
                                            )}
                                            {onReworkMachine && (
                                                <button onClick={() => { onReworkMachine(machineKey!); onClose(); }} className="flex items-center gap-1 bg-purple-50 text-purple-700 px-2 py-1.5 rounded text-xs font-bold hover:bg-purple-100 border border-purple-100 justify-center">
                                                    <RefreshCw size={12}/> {t('rework')}
                                                </button>
                                            )}
                                        </div>
                                        <button onClick={handleDeleteCurrentMachine} className="w-full mt-2 flex items-center justify-center gap-1 bg-red-50 text-red-600 px-2 py-1.5 rounded text-xs font-bold hover:bg-red-100 border border-red-100">
                                            <Trash2 size={12}/> {t('remove_from_planning')}
                                        </button>
                                    </MenuSection>
                                )}

                                {showMoveControls && visibleSections.time && (
                                    <MenuSection id="time" title={"📅 " + t('time_change')} defaultOpen={false} visible={visibleSections.time}>
                                            <div className="grid grid-cols-2 gap-2 mb-2"><button onClick={() => shiftTime(-1)} className="bg-white border hover:bg-slate-100 rounded py-1 text-xs font-bold text-slate-700">« {t('day_back')}</button><button onClick={() => shiftTime(1)} className="bg-white border hover:bg-slate-100 rounded py-1 text-xs font-bold text-slate-700">{t('day_forward')} »</button></div>
                                            <div className="grid grid-cols-2 gap-2"><button onClick={() => extendTime(-1)} className="bg-white border hover:bg-red-50 rounded py-1 text-xs font-bold text-red-600 border-red-100">{t('shorten')}</button><button onClick={() => extendTime(1)} className="bg-white border hover:bg-green-50 rounded py-1 text-xs font-bold text-green-600 border-green-100">{t('extend')}</button></div>
                                    </MenuSection>
                                )}

                                {!isMachine && inactiveMachines.length > 0 && !isReadOnly && onActivateMachine && (
                                    <MenuSection id="available_machines" title={`🚜 ${t('machines_available')} (${inactiveMachines.length})`} defaultOpen={false} visible={visibleSections.available_machines}>
                                            <div className="flex flex-wrap gap-1">
                                                {inactiveMachines.map(m => ( <button key={m} onClick={() => handleActivate(m)} className="px-2 py-1 rounded text-white text-[10px] font-bold shadow-sm flex items-center gap-1 hover:opacity-80" style={{ backgroundColor: machineColors[m] || '#94a3b8' }}> + {m} </button> ))}
                                            </div>
                                    </MenuSection>
                                )}

                                {!isMachine && !isReadOnly && (
                                    <MenuSection id="gantt_quick_machine" title={`📅 ${t('gantt_quick_machine')}`} defaultOpen={false} visible={visibleSections.gantt_quick_machine}>
                                        {machinesNotInGantt.length === 0 ? (
                                            <p className="text-[10px] text-slate-400 leading-snug">
                                                {machinesOnOrder.length === 0
                                                    ? t('gantt_quick_machine_none')
                                                    : t('gantt_quick_machine_all_in')}
                                            </p>
                                        ) : (
                                            <div className="flex flex-wrap gap-1">
                                                {machinesNotInGantt.map((m) => (
                                                    <button
                                                        key={m}
                                                        type="button"
                                                        disabled={activatingGanttMachine === m}
                                                        onClick={() => handleQuickGanttMachine(m)}
                                                        className="px-2 py-1 rounded text-white text-[10px] font-bold shadow-sm flex items-center gap-1 hover:opacity-80 disabled:opacity-60"
                                                        style={{ backgroundColor: machineColors[m] || '#94a3b8' }}
                                                    >
                                                        + {activatingGanttMachine === m ? '...' : m}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        {!orderData?.in_productie && machinesNotInGantt.length > 0 && (
                                            <p className="text-[9px] text-amber-600 mt-1.5">{t('gantt_quick_machine_hint')}</p>
                                        )}
                                    </MenuSection>
                                )}

                                {!isMachine && visibleSections.file_storage && (
                                    <MenuSection id="file_storage" title={`📂 ${t('file_storage_section')}`} defaultOpen={false} visible={visibleSections.file_storage}>
                                        <FileManager
                                            comandaId={orderId}
                                            initialManualPath={orderData?.manual_path || ''}
                                            initialManualPathPrint={orderData?.path_nas_print || ''}
                                            compact
                                            disabled={isReadOnly}
                                        />
                                    </MenuSection>
                                )}

                                {!isMachine && !isReadOnly && (
                                    <MenuSection id="tags" title={"🏷️ " + t('quick_tags')} defaultOpen={false} visible={visibleSections.tags}>
                                            <div className="flex gap-1 mb-2 relative">
                                                <input className="flex-1 border p-1 rounded text-xs" placeholder={t('tag_placeholder')} value={quickTag} onChange={e => setQuickTag(e.target.value)} />
                                                <button onClick={toggleTagType} className={`px-2 rounded border font-bold flex items-center justify-center transition-colors ${tagInputType === 'persoana' ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-amber-100 text-amber-700 border-amber-200'}`} title={tagInputType === 'persoana' ? t('add_as_person') : t('add_as_machine')}> {tagInputType === 'persoana' ? <User size={14}/> : <Tractor size={14}/>} </button>
                                                <button onClick={() => handleAddTag(quickTag)} className="bg-blue-600 text-white px-3 rounded font-bold">+</button>
                                                {quickTag && filteredTags.length > 0 && (
                                                    <div className="absolute top-full left-0 w-full bg-white border shadow-lg rounded z-50 max-h-32 overflow-y-auto">
                                                        {filteredTags.map(t => ( <div key={t} className="p-1 hover:bg-blue-50 cursor-pointer text-xs flex justify-between" onClick={() => handleAddTag(t)}> <span>{t}</span> <span className="text-[9px] text-slate-400 uppercase">{tagCategories[t] || 'pers'}</span> </div> ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {orderData.tags_utilaje?.map((t:string) => <span key={t} className="bg-amber-100 text-amber-800 text-[9px] px-1 rounded">{t}</span>)}
                                                {orderData.tags_persoane?.map((t:string) => <span key={t} className="bg-indigo-100 text-indigo-800 text-[9px] px-1 rounded">{t}</span>)}
                                            </div>
                                    </MenuSection>
                                )}

                                <MenuSection id="planning" title={"📝 " + t('planning_info')} defaultOpen={false} visible={visibleSections.planning}>
                                    <div className="space-y-2">
                                            <div className="flex justify-between items-center"><span className="text-xs font-bold text-slate-500">{t('status')}:</span><select disabled={isReadOnly} value={orderData.status} onChange={(e) => updateField('status', e.target.value)} className="border rounded text-xs p-1 w-32 bg-white outline-none disabled:opacity-50">{statusList.map(s => <option key={s.id} value={s.slug}>{s.nume}</option>)}</select></div>
                                            <div className="flex justify-between items-center"><span className="text-xs font-bold text-slate-500">{t('priority')}:</span><select disabled={isReadOnly} value={orderData.prioritate} onChange={(e) => updateField('prioritate', e.target.value)} className="border rounded text-xs p-1 w-32 bg-white outline-none disabled:opacity-50">{priorityList.map(p => <option key={p.id} value={p.slug}>{p.nume}</option>)}</select></div>
                                            <div className="flex justify-between items-center">
                                                <span className="text-xs font-bold text-slate-500">{t('termen_label')}</span>
                                                <div className="flex gap-1 w-40">
                                                    <div className="flex-1 relative">
                                                        <DatePicker selected={orderData.termen_limita ? new Date(orderData.termen_limita) : null} onChange={handleDateChange} disabled={isReadOnly} locale="ro" dateFormat="dd/MM/yyyy" className="border rounded text-xs p-1 w-full bg-white outline-none disabled:opacity-50 text-center" popperPlacement="right-start" dayClassName={getDayClassName} renderDayContents={renderDayContents} popperContainer={({ children }) => createPortal(children, document.body)} />
                                                    </div>
                                                    <select value={orderData.tip_deadline || 'fix'} onChange={(e) => updateField('tip_deadline', e.target.value)} disabled={isReadOnly} className="w-16 border rounded text-[10px] bg-white outline-none"> <option value="fix">FIX</option> <option value="estimat">EST</option> <option value="in_transe">{t('transe')}</option> <option value="tbd">TBD</option> </select>
                                                </div>
                                            </div>
                                    </div>
                                </MenuSection>

                                {!isMachine && (
                                    <>
                                    <MenuSection id="logistics" title={"🚚 " + t('logistics')} defaultOpen={false} visible={visibleSections.logistics}>
                                            <div className="space-y-2">
                                                <select disabled={isReadOnly} value={currentLogisticsType} onChange={(e) => updateLogisticsType(e.target.value)} className="w-full border rounded text-xs p-1 bg-white outline-none font-bold">
                                                    <option value="livrare">{t('delivery_client')}</option>
                                                    <option value="curier">{t('delivery_courier')}</option>
                                                    <option value="ridicare">{t('pickup_sede_label')}</option>
                                                    <option value="montaj">{t('assembly_option')}</option>
                                                </select>
                                                {currentLogisticsType !== 'ridicare' && (
                                                    <textarea disabled={isReadOnly} rows={2} placeholder={t('details_placeholder')} value={currentLogisticsType === 'montaj' ? orderData.info_montaj : orderData.info_livrare || ''} onChange={(e) => updateLogisticsDetails(e.target.value)} className="w-full border rounded p-1 text-xs bg-slate-50 outline-none resize-none" />
                                                )}
                                            </div>
                                    </MenuSection>
                                    {!isMachine && (
                                    <MenuSection id="transport" title={"🚚 Transport"} defaultOpen={false} visible={visibleSections.transport}>
                                        <div className="space-y-2">
                                            <select value={transportVehicleId} onChange={(e) => setTransportVehicleId(e.target.value)} className="w-full border rounded text-xs p-1.5 bg-white outline-none font-medium">
                                                <option value="">— Mașină —</option>
                                                {transportVehicles.map((v) => <option key={v.id} value={v.id}>{v.alias || v.nume || v.id}</option>)}
                                            </select>
                                            <DatePicker selected={transportDate} onChange={(d: Date | null) => setTransportDate(d)} locale="ro" dateFormat="dd/MM/yyyy" placeholderText="Data livrare" className="border rounded text-xs p-1.5 w-full bg-white outline-none text-center" popperPlacement="right-start" popperContainer={({ children }) => createPortal(children, document.body)} />
                                            <button type="button" disabled={!transportVehicleId || !transportDate || transportSaving} onClick={async () => {
                                                if (!orderId || !transportVehicleId || !transportDate) return;
                                                setTransportSaving(true);
                                                try {
                                                    await pb.collection('transport_program_entries').create({ comanda_id: orderId, vehicle_id: transportVehicleId, data: transportDate.toISOString().split('T')[0] });
                                                    onClose();
                                                    router.push(`/transport?tab=program&comanda=${orderId}`);
                                                } catch (e) {
                                                    console.warn('Transport program (collection poate lipsi):', e);
                                                    router.push(`/transport?tab=program&comanda=${orderId}&vehicle=${transportVehicleId}&data=${transportDate.toISOString().split('T')[0]}`);
                                                    onClose();
                                                } finally { setTransportSaving(false); }
                                            }} className="w-full bg-teal-600 text-white py-1.5 rounded text-xs font-bold hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1">
                                                <Truck size={12} /> {transportSaving ? '...' : 'Programează'}
                                            </button>
                                        </div>
                                    </MenuSection>
                                    )}
                                    <MenuSection id="flux" title={"🚦 " + t('flux_status')} defaultOpen={false} visible={visibleSections.flux}>
                                            <div className="grid grid-cols-4 gap-2 text-center">
                                                {LED_KEYS.map((led) => ( <div key={led.key} onClick={() => cycleLed(led.key)} className={`flex flex-col items-center p-1 rounded ${isReadOnly ? 'opacity-70 cursor-default' : 'cursor-pointer hover:bg-slate-100'}`}> <div className={`w-4 h-4 rounded-full border mb-1 ${getLedColor(orderData.status_flux?.[led.key])}`}></div> <span className="text-[9px] font-bold text-slate-600">{t(led.labelKey)}</span> </div> ))}
                                            </div>
                                    </MenuSection>
                                    </>
                                )}

                                <MenuSection id="quick_task" title={"⚡ " + t('quick_task')} defaultOpen={false} visible={visibleSections.quick_task}>
                                    <div className="flex gap-1 items-center">
                                        <input type="text" className="flex-1 border p-1 rounded text-xs outline-none focus:border-blue-400" placeholder={t('task_placeholder')} value={taskText} onChange={e => setTaskText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !isSavingTask && handleAddTask()} disabled={isSavingTask} />
                                        <button onClick={handleAddTask} disabled={isSavingTask} className="px-2 rounded text-xs bg-green-500 text-white font-bold transition-all duration-300 w-8 h-7 flex justify-center items-center hover:bg-green-600"> {isSavingTask ? '...' : <PlusCircle size={14}/>} </button>
                                    </div>
                                    <p className="text-[9px] text-slate-400 mt-1">{t('quick_task_hint')}</p>
                                </MenuSection>

                                <MenuSection id="chat" title={"💬 " + t('communication')} defaultOpen={false} visible={visibleSections.chat}>
                                    <div className="flex gap-1 relative">
                                            <input ref={chatInputRef} type="text" className="flex-1 border border-slate-200 p-1.5 rounded-md text-xs outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-200" placeholder={t('quick_message_placeholder')} value={msg} onChange={e => handleMsgChange(e.target.value)} onKeyDown={e => e.key === 'Enter' && !isSending && !messageSent && handleQuickMessage()} disabled={isSending || messageSent} />
                                            <button onClick={handleQuickMessage} disabled={isSending || messageSent} className={`px-2 rounded-md text-xs text-white font-bold transition w-8 flex justify-center items-center shrink-0 ${messageSent ? 'bg-green-500' : 'bg-blue-600 hover:bg-blue-700'}`}> {messageSent ? '✓' : '➤'} </button>
                                            {showMentions && filteredMentionUsers.length > 0 && mentionDropdownRect && typeof document !== 'undefined' && createPortal(
                                                <div className="fixed z-[100000] bg-white border border-slate-200 rounded-md shadow-xl max-h-32 overflow-y-auto min-w-[160px]" style={{ left: mentionDropdownRect.left, top: mentionDropdownRect.top, width: Math.max(mentionDropdownRect.width, 160) }} onClick={e => e.stopPropagation()}>
                                                    {filteredMentionUsers.map((u) => (
                                                        <button key={u.id} type="button" onClick={() => insertMention(u.nume_complet || u.name || u.email || '')} className="w-full text-left px-2 py-1.5 text-xs hover:bg-blue-50 flex items-center gap-1.5">
                                                            <span className="font-medium text-slate-700">{u.nume_complet || u.name || u.email || ''}</span>
                                                        </button>
                                                    ))}
                                                </div>,
                                                document.body
                                            )}
                                    </div>
                                </MenuSection>
                            </div>
                            </MenuLayoutContext.Provider>
                        )}
                    </>
                )}
            </div>
            
            {orderData && !showSettings && (
                <div className="bg-slate-50 px-3 py-2 flex justify-between items-center shrink-0 gap-2 border-t border-slate-200 rounded-b-xl">
                      <button onClick={() => window.open(`/comenzi/${orderData.id}`, '_self')} className="text-blue-600 text-xs font-bold hover:underline">↗ {t('open_order')}</button>
                      {!isMachine && !isReadOnly && (source !== 'calendar_machine' || moreActions) && (
                          <button onClick={toggleGantt} className={`flex-1 text-xs font-bold px-2 py-1 rounded border text-center ${orderData.in_productie ? 'bg-red-50 text-red-600 border-red-200' : 'bg-green-50 text-green-600 border-green-200'}`}>
                              {orderData.in_productie ? '⛔ ' + t('stop_gantt') : '📅 ' + t('start_gantt')}
                          </button>
                      )}
                </div>
            )}
        </div>,
        document.body
    );
}
