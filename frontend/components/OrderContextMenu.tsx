"use client";
import { laVedere, useListaMentiuni } from '@/hooks/useListaMentiuni';
import { useEscape } from '@/hooks/useEscape';
import OrderQuickTags from './OrderQuickTags';
import type { ListOrder, OrderOption, OrderTag } from '@/lib/orderListModel';
import type { Vehicle } from '@/lib/transportProgram';
import { WorkflowButtons } from '@/components/WorkflowControls';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { useAppFeature } from '@/context/AppFeaturesProvider';

import WorkflowIssueResolveButton from "@/components/WorkflowIssueResolveButton";
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import { sendFromRule, sendSmartNotification, sendStatusNotificationRules } from '@/lib/notifications';
import { usePermissions } from '@/hooks/usePermissions';
import { syncCalendarChecks } from '@/lib/calendarDelivery';
import { useActivity } from '@/hooks/useActivity';
import { BUTON_PRINCIPAL, MIC } from '@/components/calendar/stil';
import { useLanguage } from '@/context/LanguageContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Settings, ChevronLeft, Play, Square, PauseCircle, PlusCircle, ListTodo, Package, Truck, SlidersHorizontal, FileText, Send, Check, X } from 'lucide-react';
import FileManager from '@/app/comenzi/[id]/FileManager';
import { departamenteNeprogramate, getMachinesOnOrder, programeazaDepartament } from '@/lib/planificareRapida';
import { openWorkflowIssueForm } from '@/lib/workflowIssueLauncher';

// --- DATEPICKER ---
import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ro } from 'date-fns/locale';
import { toLocalDateStr } from '@/lib/calendarWeek';
registerLocale('ro', ro);

export type MenuSource = 'dashboard' | 'calendar' | 'calendar_machine' | 'orders';

const LED_KEYS = [ 
    { key: 'aprobare_grafica', labelKey: 'flux_grafica' }, 
    { key: 'proiectare', labelKey: 'flux_proiectare' }, 
    { key: 'dtp', labelKey: 'flux_dtp' }, 
    { key: 'aprovizionare', labelKey: 'flux_aprov' } 
] as const;

type MentionUser = { id: string; nume_complet?: string; name?: string; email?: string };
type DeliveryPreview = Pick<ListOrder, 'client' | 'titlu'>;
interface ContextMenuProps {
    orderId: string | null;
    x: number;
    y: number;
    onClose: () => void;
    onUpdate?: () => void;
    source?: MenuSource;
    isInSarcinileMele?: boolean;
    onToggleSarcinileMele?: () => void;
    onEditProduction?: (anchor: HTMLElement) => void;
    onOpenOperationDetails?: () => void;
}

const playDing = () => { try { const AudioContext = window.AudioContext || (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext; if (!AudioContext) return; const ctx = new AudioContext(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); osc.type = 'sine'; osc.frequency.setValueAtTime(1200, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.5); gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5); osc.start(); osc.stop(ctx.currentTime + 0.5); } catch {} };

/** O secțiune din meniu: mereu deschisă, ca orice acțiune să fie la un click. */
const MenuSection = ({ id, title, children, visible = true }: { id: string, title: string, children: React.ReactNode, visible?: boolean }) => visible ? <section data-menu-section={id} aria-label={title} className="break-inside-avoid border-b border-slate-200 px-3 py-2.5"><h3 className="mb-1.5 text-xs font-semibold text-slate-500">{title}</h3>{children}</section> : null;

export default function OrderContextMenu({ orderId, x, y, onClose, onUpdate, isInSarcinileMele, onToggleSarcinileMele, onEditProduction, onOpenOperationDetails }: ContextMenuProps) {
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
    // Înălțimea reală ține meniul întreg pe ecran, oriunde s-ar da click.
    const [inaltime, setInaltime] = useState(500);
    const masoara = useCallback((el: HTMLDivElement | null) => { if (!el) return; const o = new ResizeObserver(() => setInaltime(el.offsetHeight)); o.observe(el); return () => o.disconnect(); }, []);
    const [workflowPresets, setWorkflowPresets] = useState<{ id: string; nume: string; tags_utilaje?: string[]; tags_persoane?: string[] }[]>([]);
    const [presetsLoading, setPresetsLoading] = useState(true), [presetSaving, setPresetSaving] = useState(false);
    const [presetError, setPresetError] = useState(''), [presetNotice, setPresetNotice] = useState(''), [presetAttempt, setPresetAttempt] = useState(0);
    const presetLock = useRef(false);
    const [isSending, setIsSending] = useState(false);
    const [messageSent, setMessageSent] = useState(false);
    const [statusList, setStatusList] = useState<OrderOption[]>([]);
    const [priorityList, setPriorityList] = useState<OrderOption[]>([]);
    const [machineColors, setMachineColors] = useState<Record<string, string>>({});
    
    const [allTagsList, setAllTagsList] = useState<OrderTag[]>([]);
    const [deliveryHeatmap, setDeliveryHeatmap] = useState<Record<string, DeliveryPreview[]>>({});
    const [usersList, setUsersList] = useState<MentionUser[]>([]);
    const [showMentions, setShowMentions] = useState(false);
    const [mentionQuery, setMentionQuery] = useState("");
    const chatInputRef = useRef<HTMLInputElement>(null);
    const [mentionDropdownRect, setMentionDropdownRect] = useState<{ top: number; left: number; width: number } | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [visibleSections, setVisibleSections] = useState<Record<string, boolean>>({
        progress: false, 
        programare: true,
        file_storage: true,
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
    const [seProgrameaza, setSeProgrameaza] = useState<string | null>(null);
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
                } catch { warning = 'Configurația a fost salvată, dar sincronizarea departamentelor cu workflow-ul nu a reușit. Redeschide workflow-ul pentru verificare.'; }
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
                    pb.collection('users').getFullList<MentionUser>({ sort: 'nume_complet', fields: 'id,nume_complet,name' }).catch(() => [])
                ]); 
                setStatusList(s); setPriorityList(p); setUsersList(u || []);
                pb.collection('transport_vehicles').getFullList<Vehicle>({ sort: 'alias' }).then(setTransportVehicles).catch(() => setTransportVehicles([]));
                
                const colors: Record<string, string> = {}; 
                t.forEach(tag => { colors[tag.nume] = tag.culoare; });
                setMachineColors(colors);
                setAllTagsList(t);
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
            setOrderData(order);
            setLocalProgress(Number(order.progres_manual || 0));
        }).catch(() => {
            if (active) setOrderData(null);
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [orderId]);

    useEffect(() => {
        async function fetchDeliveries() {
            try {
                const records = await pb.collection('comenzi').getFullList<Pick<ListOrder, 'client' | 'titlu' | 'termen_limita'>>({ filter: 'termen_limita != "" && status != "livrat" && status != "anulata" && status != "cerere"', fields: 'termen_limita,client,titlu' });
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
    const handleDateChange = async (date: Date | null) => { if (isReadOnly || !orderData || !date) return; const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000)); const isoString = offsetDate.toISOString(); await pb.collection('comenzi').update(orderId!, { termen_limita: isoString }); setOrderData({ ...orderData, termen_limita: isoString }); setHasChanges(true); };
    const programeaza = async (machineName: string) => {
        if (isReadOnly || !orderId) return;
        setSeProgrameaza(machineName);
        try {
            const { addedToProduction } = await programeazaDepartament(orderId, machineName);
            const updated = await pb.collection('comenzi').getOne<ListOrder>(orderId, { requestKey: null });
            setOrderData(updated);
            setHasChanges(true);
            if (addedToProduction) playDing();
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Departamentul nu a putut fi programat.';
            alert(msg);
        } finally {
            setSeProgrameaza(null);
        }
    };
    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => { if(!isReadOnly) setLocalProgress(parseInt(e.target.value)); };
    const commitProgress = async () => { if (isReadOnly || !orderData) return; await pb.collection('comenzi').update(orderId!, { progres_manual: localProgress }); setOrderData(prev => prev ? { ...prev, progres_manual: localProgress } : prev); setHasChanges(true); };
    const handleQuickMessage = async () => {
        if (!msg.trim() || !orderData) return;
        setIsSending(true);
        const user = pb.authStore.model;
        const myName = user?.nume_complet || user?.name || 'Coleg';
        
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
                const full = (u.nume_complet || u.name || '').toLowerCase();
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
    const filteredMentionUsers = mentionQuery ? usersList.filter((u) => (u.nume_complet || u.name || '').toLowerCase().includes(mentionQuery)).slice(0, 6) : usersList.slice(0, 6);

    const listaMentiuni = useListaMentiuni(showMentions, filteredMentionUsers.map(u => u.nume_complet || u.name || ''), mentionQuery, insertMention, () => setShowMentions(false));
    useEscape(() => { if (showMentions && filteredMentionUsers.length) setShowMentions(false); else handleCloseWithRefresh(); }, mounted && !!orderId);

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
    const updateLogisticsType = async (type: string) => { if (isReadOnly || !orderData) return; const updates: Partial<ListOrder> = { montaj: false, livrare_curier: false }; if (type === 'montaj') updates.montaj = true; else if (type === 'curier') updates.livrare_curier = true; else if (type === 'ridicare') updates.info_livrare = 'RIDICARE'; else if (type === 'livrare' && orderData.info_livrare === 'RIDICARE') updates.info_livrare = ''; await pb.collection('comenzi').update(orderId!, updates); setOrderData({...orderData, ...updates}); setHasChanges(true); };
    const updateLogisticsDetails = async (text: string) => { if (isReadOnly || !orderData) return; const field = orderData.montaj ? 'info_montaj' : 'info_livrare'; await pb.collection('comenzi').update(orderId!, { [field]: text }); setOrderData({...orderData, [field]: text}); setHasChanges(true); };
    const currentLogisticsType = orderData?.montaj ? 'montaj' : orderData?.livrare_curier ? 'curier' : (orderData?.info_livrare === 'RIDICARE' ? 'ridicare' : 'livrare');
    const machinesOnOrder = orderData ? getMachinesOnOrder(orderData) : [];
    const neprogramate = orderData ? departamenteNeprogramate(orderData) : [];

    if (!mounted || !orderId) return null;
    let left = x; let top = y;

    if (typeof window !== 'undefined') {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        if (winW < 768) { left = (winW - 288) / 2; top = Math.max(50, y - 200); if (top + 400 > winH) top = winH - 450; } 
        else { left = Math.min(x, winW - 650); top = Math.min(y, winH - inaltime - 10); }
        if (left < 10) left = 10; if (top < 10) top = 10;
    }

    return createPortal(
        <><div onClick={handleCloseWithRefresh} onContextMenu={e => { e.preventDefault(); handleCloseWithRefresh(); }} style={{ zIndex: 99998 }} className="fixed inset-0 bg-black/10"/>
        <div ref={masoara} role="dialog" aria-label={english ? 'Order actions' : 'Acțiuni comandă'} style={{ position: 'fixed', top, left, zIndex: 99999 }} className="flex max-h-[85vh] w-72 max-w-[calc(100vw-20px)] flex-col overflow-visible rounded border border-slate-300 bg-white font-sans text-sm shadow-xl md:max-h-[calc(100vh-20px)] md:w-[640px]" onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
            <style jsx global>{` @media (max-width: 768px) { .react-datepicker-popper { position: fixed !important; top: 50% !important; left: 50% !important; transform: translate(-50%, -50%) !important; z-index: 100000 !important; } .day-mobile-small { margin: 0 !important; width: 1.7rem !important; line-height: 1.7rem !important; font-size: 0.9rem !important; } } .react-datepicker-popper { z-index: 100000 !important; } .react-datepicker__input-container input { width: 100%; background: transparent; font-weight: bold; cursor: pointer; outline: none; } .day-busy-red { color: #dc2626 !important; font-weight: 900 !important; background-color: #fee2e2 !important; border-radius: 50%; } .day-busy-yellow { color: #d97706 !important; font-weight: 900 !important; background-color: #fef3c7 !important; border-radius: 50%; } .day-busy-green { color: #16a34a !important; font-weight: 900 !important; background-color: #dcfce7 !important; border-radius: 50%; } .day-free { color: #1e293b !important; } .day-today { border: 2px solid #0d5f66 !important; font-weight: bold !important; background-color: transparent; } .day-today.day-free { background-color: transparent !important; } `}</style>
 
            
            <div className="overflow-y-auto custom-scrollbar flex-1">
                {loading ? <div className="p-4 text-center">...</div> : !orderData ? <div className="p-4 text-red-500">Err</div> : (
                    <>
                        <div className="sticky top-0 z-20 shrink-0 rounded-t border-b border-slate-900 bg-slate-50 px-3 py-2.5">
                            {showSettings ? (
                                <div className="flex items-center w-full">
                                    <button aria-label={english ? 'Back to actions' : 'Înapoi la acțiuni'} onClick={() => setShowSettings(false)} className="mr-2 text-slate-600 hover:text-slate-900"><ChevronLeft size={18}/></button>
                                    <span className="font-bold">{t('menu_config')}</span>
                                </div>
                            ) : (
                                <>
                                    <div className="mb-2 flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-base font-semibold text-slate-900">{orderData.client}</div>
                                            <div className="truncate text-[13px] text-slate-600">{[orderData.ibee_id, orderData.titlu].filter(Boolean).join(' · ')}</div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <button type="button" onClick={() => window.open(`/comenzi/${orderData.id}`, '_self')} className={BUTON_PRINCIPAL}>{t('open_order')}</button>
                                            <button type="button" onClick={() => setShowSettings(true)} className="rounded p-2 text-slate-500 hover:bg-white hover:text-slate-900" title={t('settings_title')} aria-label={t('settings_title')}><Settings size={16}/></button>
                                            <button type="button" aria-label={english ? 'Close order actions' : 'Închide acțiunile comenzii'} onClick={handleCloseWithRefresh} className="rounded p-2 text-slate-500 hover:bg-white hover:text-slate-900"><X size={18}/></button>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {isTimerActiveHere ? (
                                            <button onClick={stopActivity} className={`${MIC} !border-red-700 !bg-red-700 !text-white`}><Square size={12} fill="currentColor"/> Stop</button>
                                        ) : (
                                            <>
                                                <button onClick={() => orderId && startActivity(orderId)} className={MIC}><Play size={12} fill="currentColor"/> Start</button>
                                                {isTimerActiveElsewhere && (
                                                    <button onClick={stopActivity} className={MIC} title={t('stop_background_activity')}><PauseCircle size={12}/> {english ? 'Stop the other' : 'Oprește cealaltă'}</button>
                                                )}
                                            </>
                                        )}
                                        {issuesEnabled && <button type="button" onClick={() => { if (openWorkflowIssueForm(orderId)) handleCloseWithRefresh(); }} className={MIC}>{english ? 'Report a problem' : 'Semnalează problemă'}</button>}<WorkflowIssueResolveButton orderId={orderId} onResolved={onUpdate} className={MIC} />
                                        {onToggleSarcinileMele && (
                                            <button type="button" onClick={onToggleSarcinileMele} aria-pressed={!!isInSarcinileMele} className={MIC} title={isInSarcinileMele ? 'Scoate din Sarcinile mele' : 'Adaugă la Sarcinile mele'}><ListTodo size={13}/> Sarcinile mele</button>
                                        )}
                                        {orderId && (
                                            <Link href={`/comenzi/${orderId}/estimari?tab=aprovizionare`} onClick={(e) => e.stopPropagation()} className={MIC} title="Centralizator Aprovizionare"><Package size={13}/> Aprovizionare</Link>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        {showSettings ? (
                            <div className="p-3 space-y-2 bg-slate-50 min-h-[200px]">
                                <p className="text-xs text-slate-500 font-bold mb-2">{t('show_sections')}</p>
                                {Object.keys(visibleSections).map(key => (
                                    <label key={key} className="flex items-center justify-between p-2 bg-white rounded border border-slate-200 cursor-pointer">
                                        <span className="capitalize text-sm text-slate-700">{({
                                            progress: t('progress_section'),
                                            programare: t('programare_departament'),
                                            file_storage: t('file_storage_section'),
                                            tags: t('quick_tags'),
                                            planning: t('planning_info'),
                                            logistics: t('logistics'),
                                            flux: t('flux_status'),
                                            quick_task: t('quick_task'),
                                            chat: t('communication'),
                                            transport: 'Transport',
                                        } as Record<string, string>)[key] ?? key.replace('_', ' ')}</span>
                                        <div className={`w-10 h-5 rounded-full relative transition ${visibleSections[key] ? "bg-indigo-600" : 'bg-slate-300'}`}>
                                            <input type="checkbox" checked={visibleSections[key]} onChange={() => toggleSection(key)} className="opacity-0 w-full h-full absolute cursor-pointer"/>
                                            <div className={`w-3 h-3 bg-white rounded-full absolute top-1 transition-all ${visibleSections[key] ? 'left-6' : 'left-1'}`}/>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 px-3 py-2">
                                    <WorkflowButtons target={orderId}/>
                                    {permLevel === 'edit' && <select aria-label={english ? 'Choose workflow' : 'Alege workflow'} value="" disabled={presetsLoading || presetSaving || !workflowPresets.length} onChange={event => { void applyWorkflowPreset(event.target.value); }} className="ml-auto min-w-0 max-w-[60%] rounded border border-slate-200 bg-white px-2 py-1 text-[12px] font-semibold text-slate-600 disabled:opacity-50">
                                        <option value="">{presetSaving ? 'Se aplică…' : presetsLoading ? 'Se încarcă…' : english ? 'Choose workflow' : 'Alege workflow'}</option>
                                        {workflowPresets.map(preset => <option key={preset.id} value={preset.id}>{preset.nume}</option>)}
                                    </select>}
                                    {presetError && <p role="alert" className="w-full text-[11px] text-red-700">{presetError} {workflowPresets.length === 0 && <button type="button" onClick={() => setPresetAttempt(value => value + 1)} className="underline">Reîncearcă</button>}</p>}
                                    {presetNotice && <p role="status" className="w-full text-[11px] text-slate-600">{presetNotice}</p>}
                                </div>
                                {(onEditProduction || onOpenOperationDetails) && <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-3 py-2">
                                    {operationEditingEnabled && onEditProduction && !isReadOnly && <button type="button" onClick={event => { if (hasChanges) onUpdate?.(); onEditProduction(event.currentTarget); }} className={MIC}><SlidersHorizontal size={14}/>{english ? 'Progress · Done · Problem' : 'Progres · Gata · Problemă'}</button>}
                                    {onOpenOperationDetails && !isReadOnly && <button type="button" onClick={() => { if (hasChanges) onUpdate?.(); onOpenOperationDetails(); }} className={MIC}><FileText size={14}/>{english ? 'Operation details' : 'Detaliile operației'}</button>}
                                </div>}
                                <div className="md:columns-2 md:gap-0 md:[column-rule:1px_solid_theme(colors.slate.200)]">
                                    <MenuSection id="planning" title={"" + t('planning_info')} visible={visibleSections.planning}>
                                    <div className="space-y-2">
                                            <div className="flex justify-between items-center"><span className="text-[13px] text-slate-700">{t('status')}</span><select disabled={isReadOnly} value={orderData.status} onChange={(e) => updateField('status', e.target.value)} className="h-8 w-40 rounded border border-slate-300 bg-white px-2 text-[13px] disabled:opacity-50">{statusList.map(s => <option key={s.id} value={s.slug}>{s.nume}</option>)}</select></div>
                                            <div className="flex justify-between items-center"><span className="text-[13px] text-slate-700">{t('priority')}</span><select disabled={isReadOnly} value={orderData.prioritate} onChange={(e) => updateField('prioritate', e.target.value)} className="h-8 w-40 rounded border border-slate-300 bg-white px-2 text-[13px] disabled:opacity-50">{priorityList.map(p => <option key={p.id} value={p.slug}>{p.nume}</option>)}</select></div>
                                            <div className="flex justify-between items-center">
                                                <span className="text-[13px] text-slate-700">{t('termen_label')}</span>
                                                <div className="flex gap-1 w-40">
                                                    <div className="flex-1 relative">
                                                        <DatePicker selected={orderData.termen_limita ? new Date(orderData.termen_limita) : null} onChange={handleDateChange} disabled={isReadOnly} locale="ro" dateFormat="dd/MM/yyyy" className="border rounded text-xs p-1 w-full bg-white outline-none disabled:opacity-50 text-center" popperPlacement="right-start" dayClassName={getDayClassName} renderDayContents={renderDayContents} popperContainer={({ children }) => createPortal(children, document.body)} />
                                                    </div>
                                                    <select value={orderData.tip_deadline || 'fix'} onChange={(e) => updateField('tip_deadline', e.target.value)} disabled={isReadOnly} className="w-16 border rounded text-[11px] bg-white outline-none"> <option value="fix">FIX</option> <option value="estimat">EST</option> <option value="in_transe">{t('transe')}</option> <option value="tbd">TBD</option> </select>
                                                </div>
                                            </div>
                                    </div>
                                </MenuSection>
                                    <MenuSection id="flux" title={"" + t('flux_status')} visible={visibleSections.flux}>
                                            <div className="grid grid-cols-4 gap-2 text-center">
                                                {LED_KEYS.map((led) => ( <div key={led.key} onClick={() => cycleLed(led.key)} className={`flex flex-col items-center p-1 rounded ${isReadOnly ? 'opacity-70 cursor-default' : 'cursor-pointer hover:bg-slate-100'}`}> <div className={`w-4 h-4 rounded-full border mb-1 ${getLedColor(orderData.status_flux?.[led.key])}`}></div> <span className="text-[11px] font-bold text-slate-600">{t(led.labelKey)}</span> </div> ))}
                                            </div>
                                    </MenuSection>
                                    <MenuSection id="logistics" title={"" + t('logistics')} visible={visibleSections.logistics}>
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
                                    {!isReadOnly && <MenuSection id="programare" title={`${t('programare_departament')}`} visible={visibleSections.programare}>
                                        {neprogramate.length === 0 ? (
                                            <p className="text-[11px] text-slate-400 leading-snug">
                                                {machinesOnOrder.length === 0
                                                    ? t('programare_fara_departamente')
                                                    : t('programare_completa')}
                                            </p>
                                        ) : (
                                            <div className="flex flex-wrap gap-1">
                                                {neprogramate.map((m) => (
                                                    <button
                                                        key={m}
                                                        type="button"
                                                        disabled={seProgrameaza === m}
                                                        onClick={() => programeaza(m)}
                                                        className="px-2 py-1 rounded text-white text-[11px] font-bold shadow-sm flex items-center gap-1 hover:opacity-80 disabled:opacity-60"
                                                        style={{ backgroundColor: machineColors[m] || '#94a3b8' }}
                                                    >
                                                        + {seProgrameaza === m ? '...' : m}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </MenuSection>}
                                    <MenuSection id="progress" title={t('progress_section')} visible={visibleSections.progress}>
                                            <div className="p-1">
                                                <div className="flex justify-between mb-1"><span className="font-bold text-indigo-800 text-xs">{t('progress_order')}</span><span className="font-bold text-indigo-900">{localProgress}%</span></div>
                                                <input type="range" min="0" max="100" step="5" value={localProgress} disabled={isReadOnly} onChange={handleSliderChange} onMouseUp={commitProgress} onTouchEnd={commitProgress} className={`w-full h-2 bg-indigo-200 rounded-lg accent-indigo-600 ${isReadOnly ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`} />
                                            </div>
                                    </MenuSection>
                                    <MenuSection id="quick_task" title={"" + t('quick_task')} visible={visibleSections.quick_task}>
                                    <div className="flex gap-1 items-center">
                                        <input type="text" className="flex-1 border p-1 rounded text-xs outline-none focus:border-indigo-400" placeholder={t('task_placeholder')} value={taskText} onChange={e => setTaskText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !isSavingTask && handleAddTask()} disabled={isSavingTask} />
                                        <button onClick={handleAddTask} disabled={isSavingTask} className="px-2 rounded text-xs bg-indigo-600 text-white font-bold transition-all duration-300 w-8 h-7 flex justify-center items-center hover:bg-indigo-700"> {isSavingTask ? '...' : <PlusCircle size={14}/>} </button>
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-1">{t('quick_task_hint')}</p>
                                </MenuSection>
                                    <MenuSection id="chat" title={"" + t('communication')} visible={visibleSections.chat}>
                                    <div className="flex gap-1 relative">
                                            <input ref={chatInputRef} type="text" className="flex-1 border border-slate-200 p-1.5 rounded-md text-xs outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200" placeholder={t('quick_message_placeholder')} value={msg} onChange={e => handleMsgChange(e.target.value)} onKeyDown={e => { if (!listaMentiuni.tasta(e) && e.key === 'Enter' && !isSending && !messageSent) void handleQuickMessage(); }} disabled={isSending || messageSent} />
                                            <button onClick={handleQuickMessage} disabled={isSending || messageSent} className={`px-2 rounded-md text-xs text-white font-bold transition w-8 flex justify-center items-center shrink-0 ${messageSent ? 'bg-green-500' : 'bg-indigo-600 hover:bg-indigo-700'}`}> {messageSent ? <Check size={14}/> : <Send size={14}/>} </button>
                                            {showMentions && filteredMentionUsers.length > 0 && mentionDropdownRect && typeof document !== 'undefined' && createPortal(
                                                <div role="listbox" aria-label={english ? 'Colleagues' : 'Colegi'} className="fixed z-[100000] bg-white border border-slate-200 rounded-md shadow-xl max-h-32 overflow-y-auto min-w-[160px]" style={{ left: mentionDropdownRect.left, top: mentionDropdownRect.top, width: Math.max(mentionDropdownRect.width, 160) }} onClick={e => e.stopPropagation()}>
                                                    {filteredMentionUsers.map((u, i) => (
                                                        <button key={u.id} ref={laVedere(i === listaMentiuni.activ)} type="button" role="option" aria-selected={i === listaMentiuni.activ} onClick={() => insertMention(u.nume_complet || u.name || '')} className="w-full aria-selected:bg-indigo-50 text-left px-2 py-1.5 text-xs hover:bg-indigo-50 flex items-center gap-1.5">
                                                            <span className="font-medium text-slate-700">{u.nume_complet || u.name || ''}</span>
                                                        </button>
                                                    ))}
                                                </div>,
                                                document.body
                                            )}
                                    </div>
                                </MenuSection>
                                    {!isReadOnly && <MenuSection id="tags" title={"" + t('quick_tags')} visible={visibleSections.tags}>
                                            <OrderQuickTags key={orderData.id} order={orderData} tags={allTagsList}
                                                save={async (field, name) => {
                                                    const target = orderData.id;
                                                    if (!target || target !== orderId || isReadOnly) throw Error('Invalid order');
                                                    const orders = pb.collection('comenzi');
                                                    const latest = await orders.getOne<ListOrder>(target, { fields: field, requestKey: null });
                                                    const existing = latest[field] || [];
                                                    const duplicate = existing.some(tag => tag.trim().toLocaleLowerCase('ro') === name.toLocaleLowerCase('ro'));
                                                    const updated = duplicate ? existing : [...existing, name];
                                                    if (!duplicate) await orders.update(target, { [field]: updated });
                                                    setOrderData(previous => previous?.id === target ? { ...previous, [field]: updated } : previous);
                                                    setHasChanges(true);
                                                }} />
                                            <div className="flex flex-wrap gap-1">
                                                {orderData.tags_utilaje?.map((t:string) => <span key={t} className="bg-slate-100 text-slate-800 text-[11px] px-1 rounded">{t}</span>)}
                                                {orderData.tags_persoane?.map((t:string) => <span key={t} className="bg-indigo-100 text-indigo-800 text-[11px] px-1 rounded">{t}</span>)}
                                            </div>
                                    </MenuSection>}
                                    <MenuSection id="transport" title={"Transport"} visible={visibleSections.transport}>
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
                                                    await pb.collection('transport_program_entries').create({ comanda_id: orderId, vehicle_id: transportVehicleId, data: toLocalDateStr(transportDate) }, { requestKey: null });
                                                    onClose();
                                                    router.push(`/logistica?data=${toLocalDateStr(transportDate)}`);
                                                } catch (e) {
                                                    console.error(e); alert('Comanda nu a putut fi programată. Încearcă din Logistică.');
                                                } finally { setTransportSaving(false); }
                                            }} className="w-full bg-indigo-600 text-white py-1.5 rounded text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1">
                                                <Truck size={12} /> {transportSaving ? '...' : 'Programează'}
                                            </button>
                                        </div>
                                    </MenuSection>
                                    <MenuSection id="file_storage" title={`${t('file_storage_section')}`} visible={visibleSections.file_storage}>
                                        <FileManager
                                            comandaId={orderId}
                                            initialManualPath={orderData?.manual_path || ''}
                                            initialManualPathPrint={orderData?.path_nas_print || ''}
                                            compact
                                            disabled={isReadOnly}
                                        />
                                    </MenuSection>
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
            
        </div></>,
        document.body
    );
}
