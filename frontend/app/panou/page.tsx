"use client";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from "next/link";
import { useRouter } from 'next/navigation';
import pb, { safeUnsubscribe } from "@/lib/pocketbase";
import Sidebar from "@/components/Sidebar";
import OrderContextMenu from "@/components/OrderContextMenu";
import { Plus, Filter, Briefcase, User, Clock, GripHorizontal, Users, History, Calendar, Trash2, ChevronDown, ChevronUp, ChevronLeft, Package, MoreVertical, Truck, Globe, AlertTriangle, Store, MapPin, Hammer, Layers, Settings, Highlighter, ListTodo, CheckSquare, Square, Eye } from 'lucide-react';

import MachineCalendarModal from "@/components/MachineCalendarModal";
import PersonalTasks from "@/components/PersonalTasks";
import MyHistoryModal from "@/components/MyHistoryModal";
import BoxGeneratorModal from "@/components/BoxGeneratorModal";
import DashboardAttention from "@/components/DashboardAttention";
import DashboardTools from "@/components/DashboardTools";
import LabelGeneratorModal from "@/components/LabelGeneratorModal";
import ViewConfigModal from "@/components/ViewConfigModal";
import ActiveOnStrip from "@/components/ActiveOnStrip";
import PageSkeleton from "@/components/ui/PageSkeleton";
import { applyRules, normalizeRules } from '@/lib/viewHelpers';
import { useLanguage } from "@/context/LanguageContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import ColleagueTasksPreviewModal from "@/components/ColleagueTasksPreviewModal";

// --- DND KIT ---
import { type DragEndEvent, DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, UniqueIdentifier } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// --- FRAMER MOTION ---
import { motion, PanInfo, AnimatePresence } from 'framer-motion';

// --- IMPORT PERSISTENTA ---
import { usePersistentState } from "@/hooks/usePersistentState";

// --- SOUND ENGINE ---
import { dropIndices, type ListOrder, type OrderOption, type OrderTag, type SalesAgent } from '@/lib/orderListModel';
import type { OrderListView } from '@/lib/orderArchive';
import type { RecordModel } from 'pocketbase';

type DashboardView = OrderListView;
type MobileTasksProps = {
    tasks: ListOrder[];
    router: ReturnType<typeof useRouter>;
    getStatusColor: (slug: string) => string;
    getStatusName: (slug: string) => string;
    onContextMenu: (event: React.MouseEvent, id: string) => void;
    tagColorMap: Record<string, string>;
    t: ReturnType<typeof useLanguage>['t'];
    taskHighlights: Record<string, string>;
    toggleTaskHighlight: (id: string, event: React.MouseEvent) => void;
    orderIdsWithPersonalTasks: Set<string>;
    expandedPersonalTaskId: string | null;
    setExpandedPersonalTaskId: React.Dispatch<React.SetStateAction<string | null>>;
    onTasksChange: () => Promise<void>;
    doneOrderIds: Set<string>;
    onToggleDone: (id: string, event: React.MouseEvent) => void;
    showAprovButton: boolean;
};

const useClickSound = () => {
    const audioCtxRef = useRef<AudioContext | null>(null);

    const playClick = () => {
        try {
            if (!audioCtxRef.current) {
                const AudioContext = window.AudioContext || (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext;
                if (AudioContext) {
                    audioCtxRef.current = new AudioContext();
                }
            }
            const ctx = audioCtxRef.current;
            if (!ctx) return;
            if (ctx.state === 'suspended') ctx.resume();

            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.type = 'sine'; 
            osc.frequency.setValueAtTime(400, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.05);
            gain.gain.setValueAtTime(0.15, ctx.currentTime); 
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);

            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.05);
        } catch (e) { console.error("Audio error", e); }
    };
    return playClick;
};

// --- LOGISTICS HELPER (needs t injected where used) ---
const getLogisticsInfo = (task: ListOrder, t?: (k: string) => string) => {
    const T = t || ((k: string) => k);
    if (task.livrare_curier) return { icon: <Truck size={18}/>, text: T('courier'), color: 'text-orange-600', bg: 'bg-orange-50' };
    const info = (task.info_livrare || '').toLowerCase();
    if (info.includes('ridicare') || info.includes('sediu')) return { icon: <Store size={18}/>, text: T('pickup'), color: 'text-blue-600', bg: 'bg-blue-50' };
    if (info.includes('montaj')) return { icon: <Hammer size={18}/>, text: T('assembly'), color: 'text-purple-600', bg: 'bg-purple-50' };
    return { icon: <MapPin size={18}/>, text: T('delivery'), color: 'text-slate-600', bg: 'bg-slate-50' };
};

// --- HELPER AGENT AVATAR ---
const AgentAvatar = ({ name, size = "md" }: { name?: string, size?: "sm" | "md" }) => {
    const safeName = name || "-";
    const initials = safeName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    const dims = size === "sm" ? "w-5 h-5 text-[9px]" : "w-6 h-6 text-[10px]";
    return <div className={`${dims} rounded-full bg-slate-100 border border-slate-200 text-slate-500 font-bold flex items-center justify-center select-none shrink-0`} title={safeName}>{initials}</div>;
};

// --- DEADLINE HELPER ---

const renderDeadlineInfo = (task: ListOrder) => {
    const type = task.tip_deadline || 'fix';
    
    if (type === 'tbd') {
        return (
            <div className="flex items-center gap-1">
                <span className="text-slate-400 font-bold text-[9px] flex items-center gap-1"><Clock size={10}/> TBD</span>
            </div>
        );
    }
    
    if (type === 'in_transe') {
        const transeCount = task.transe_livrare && Array.isArray(task.transe_livrare) ? task.transe_livrare.length : 0;
        const dateStr = task.termen_limita;
        const text = dateStr ? new Date(dateStr).toLocaleDateString('ro-RO', {day:'2-digit', month:'2-digit'}) : '-';
        const isLate = dateStr && new Date(dateStr) < new Date();
        
        return (
            <div className="flex items-center gap-1">
                <span className={`text-sm font-mono font-bold leading-none ${isLate ? 'text-red-600' : 'text-slate-700'}`}>{text}</span>
                <span className="text-[8px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                    <Layers size={10} /> {transeCount}
                </span>
            </div>
        );
    }

    const dateStr = task.termen_limita;
    const text = dateStr ? new Date(dateStr).toLocaleDateString('ro-RO', {day:'2-digit', month:'2-digit'}) : '-';
    const isLate = dateStr && new Date(dateStr) < new Date();
    
    return (
        <div className="flex items-center gap-1">
            <span className={`text-sm font-mono font-bold leading-none ${isLate ? 'text-red-600' : 'text-slate-700'}`}>{text}</span>
            <span className="text-[8px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">{type === 'estimat' ? 'EST' : 'FIX'}</span>
        </div>
    );
};

// --- COMPONENTA MOBILE ROLODEX ---
const MobileTaskRolodex = ({ tasks, router, getStatusColor, getStatusName, onContextMenu, tagColorMap, t, taskHighlights, toggleTaskHighlight, orderIdsWithPersonalTasks, expandedPersonalTaskId, setExpandedPersonalTaskId, onTasksChange, doneOrderIds, onToggleDone, showAprovButton }: MobileTasksProps) => {
    const [activeIndex, setActiveIndex] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('rolodexIndex');
            return saved ? parseInt(saved) : 0;
        }
        return 0;
    });

    const containerRef = useRef<HTMLDivElement>(null);
    const playSound = useClickSound();
    
    useEffect(() => {
        if (typeof window !== 'undefined') sessionStorage.setItem('rolodexIndex', activeIndex.toString());
    }, [activeIndex]);

    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => { if (entry.isIntersecting && entry.intersectionRatio > 0.4) entry.target.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
            { threshold: 0.4 }
        );
        if (containerRef.current) observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);

    if (!tasks || tasks.length === 0) return <div className="text-center p-8 text-slate-400">{t ? t('no_active_tasks') : 'Nu sunt sarcini active.'}</div>;

    const onDragEndBar = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        const moveY = info.offset.y;
        if (Math.abs(moveY) > 10) { 
            playSound(); 
            if (moveY > 0) setActiveIndex((prev) => (prev - 1 + tasks.length) % tasks.length);
            else setActiveIndex((prev) => (prev + 1) % tasks.length);
        }
    };

    const VISIBLE_COUNT = 4; 
    const cardsToRender = [];
    for (let i = 0; i < VISIBLE_COUNT; i++) {
        const index = (activeIndex + i) % tasks.length;
        const task = tasks[index];
        cardsToRender.push({ task, relIndex: i, keyId: `${task?.id ?? index}-${i}` });
    }
    const reversedCards = [...cardsToRender].reverse();

    return (
        <div ref={containerRef} className="relative w-full h-[600px] flex gap-2 px-1 my-2 overflow-hidden touch-none">
            <div className="flex-1 relative h-full mt-4 perspective-1000">
                <AnimatePresence initial={false} mode="popLayout">
                    {reversedCards.map(({ task, relIndex, keyId }) => {
                        const isActive = relIndex === 0;
                        let variants = {};
                        if (isActive) {
                            variants = { y: 0, scale: 1, opacity: 1, zIndex: 0, filter: 'brightness(100%)' };
                        } else {
                            const stackTop = 400; const offsetStep = 45; 
                            variants = {
                                y: stackTop + ((relIndex - 1) * offsetStep),
                                scale: 1 - (relIndex * 0.05),
                                opacity: relIndex === VISIBLE_COUNT - 1 ? 0 : 1,
                                zIndex: relIndex * 10,
                                filter: `brightness(${100 - (relIndex * 10)}%)`
                            };
                        }

                        const statusColor = getStatusColor(task.status);
                        const isUrgent = task.prioritate === 'urgent';
                        const agentName = task.expand?.agent_vanzari_ref?.nume;
                        const logistics = getLogisticsInfo(task, t);
                        const LogisticsIcon = logistics.icon;

                        return (
                            <motion.div
                                key={keyId} layoutId={keyId}
                                style={{ position: 'absolute', width: '100%', height: '450px', originY: 1 }}
                                initial={{ opacity: 0, y: 600 }}
                                animate={variants}
                                exit={{ opacity: 0, scale: 0.5, y: 600 }}
                                transition={{ type: "spring", stiffness: 260, damping: 25 }}
                                className="w-full"
                            >
                                <div className="relative mx-4 z-0">
                                    <div className="h-10 px-3 flex items-center justify-between rounded-t-lg shadow-sm border-t border-x border-white/30" style={{ backgroundColor: statusColor }}>
                                        <div className="flex items-center gap-2 overflow-hidden">
                                            <span className="text-white/90 font-mono text-xs font-bold shrink-0">#{task.ibee_id || task.numar || '---'}</span>
                                            <span className="text-white font-bold text-[10px] truncate max-w-[120px] opacity-90">{task.client}</span>
                                        </div>
                                        {isActive && (
                                            <div className="flex items-center gap-1 bg-black/20 px-1.5 py-0.5 rounded text-white text-[9px] font-bold shrink-0 ml-1">
                                                <User size={8} /><span>{agentName ? agentName.split(' ')[0].substring(0,6) : '-'}</span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="h-2 w-full opacity-80" style={{ backgroundColor: statusColor }}></div>
                                </div>

                                <div onClick={() => isActive && router.push(`/comenzi/${task.id}`)} style={{ backgroundColor: taskHighlights?.[task.id] && taskHighlights[task.id] !== 'transparent' ? taskHighlights[task.id] : undefined }} className={`relative w-full h-full rounded-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.15)] border border-slate-200 overflow-hidden flex flex-col z-10 -mt-1 ${!taskHighlights?.[task.id] || taskHighlights[task.id] === 'transparent' ? 'bg-white' : ''}`}>
                                    <div className="p-4 pb-2">
                                        <div className="flex justify-between items-start mb-1">
                                            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">{getStatusName(task.status)}</span>
                                            <div className="flex items-center gap-0.5 -mr-2 -mt-2">
                                                <div className="flex flex-col items-center gap-0.5">
                                                    {isActive && onToggleDone && (
                                                        <button onClick={(e) => { e.stopPropagation(); onToggleDone(task.id, e); }} className={`p-2 rounded-full transition ${doneOrderIds?.has(task.id) ? 'text-green-600' : 'text-slate-300'}`} title={doneOrderIds?.has(task.id) ? 'Marchează ca neterminat' : 'Marchează ca terminat'}>{doneOrderIds?.has(task.id) ? <CheckSquare size={18} /> : <Square size={18} />}</button>
                                                    )}
                                                    {isActive && toggleTaskHighlight && (
                                                        <button onClick={(e) => { e.stopPropagation(); toggleTaskHighlight(task.id, e); }} className="p-2 text-slate-300 hover:text-yellow-500 active:bg-slate-100 rounded-full transition" title={t?.('highlight_title') || 'Evidențiere'}><Highlighter size={18} /></button>
                                                    )}
                                                </div>
                                                {isActive && orderIdsWithPersonalTasks?.has(task.id) && setExpandedPersonalTaskId && (
                                                    <button onClick={(e) => { e.stopPropagation(); setExpandedPersonalTaskId((prev: string | null) => prev === task.id ? null : task.id); }} className="p-2 text-blue-600 active:bg-slate-100 rounded-full transition" title="Tasks personale"><ListTodo size={18} /></button>
                                                )}
                                                <button onClick={(e) => { e.stopPropagation(); onContextMenu(e, task.id); }} className="p-2 text-slate-300 hover:text-slate-600 active:bg-slate-100 rounded-full transition"><MoreVertical size={20} /></button>
                                            </div>
                                        </div>
                                        <h3 className="text-lg font-bold text-slate-800 leading-tight mb-2 line-clamp-2 min-h-[3rem]">{task.titlu}</h3>
                                        <div className="flex items-start gap-2 mb-3">
                                            <Briefcase size={14} className="text-slate-400 mt-0.5 shrink-0"/>
                                            <span className="text-xs text-slate-600 font-bold leading-snug line-clamp-2">{task.client}</span>
                                        </div>
                                        {isUrgent && <div className="inline-flex items-center gap-1 bg-red-50 text-red-600 px-2 py-1 rounded border border-red-100 text-[10px] font-bold animate-pulse"><AlertTriangle size={10}/> PRIORITATE MAXIMĂ</div>}
                                    </div>

                                    {isActive && (
                                        <div className="flex-1 px-4 py-2 space-y-3 overflow-y-auto bg-slate-50/50 border-t border-slate-100">
                                            {task.tags_utilaje?.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5">{task.tags_utilaje.map((t: string) => (<span key={t} className="text-[10px] px-2 py-1 rounded text-white font-bold shadow-sm" style={{backgroundColor: tagColorMap?.[t] || '#64748b'}}>{t}</span>))}</div>
                                            )}
                                            {task.tags_persoane?.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5">{task.tags_persoane.map((t: string) => {const color = tagColorMap?.[t] || '#6366f1'; return <span key={t} className="text-[10px] px-2 py-1 rounded border font-bold flex items-center gap-1 bg-white" style={{borderColor: color, color: color}}><User size={10}/> {t}</span>})}</div>
                                            )}
                                            {showAprovButton && (
                                                <Link href={`/comenzi/${task.id}/estimari?tab=aprovizionare`} onClick={(e) => e.stopPropagation()} className="block mb-2" title="Centralizator Aprovizionare">
                                                    <button type="button" className="p-2 rounded-lg bg-orange-100 text-orange-700 border border-orange-200"><Package size={16}/></button>
                                                </Link>
                                            )}
                                            <div className="grid grid-cols-2 gap-2 pt-1">
                                                <div className="bg-white border border-slate-200 rounded-lg p-2 flex flex-col justify-center">
                                                    <span className="text-[9px] text-slate-400 font-bold uppercase">Deadline</span>
                                                    {renderDeadlineInfo(task)}
                                                </div>
                                                <div className="bg-white border border-slate-200 rounded-lg p-2 flex items-center justify-between px-3">
                                                    <div className={`flex flex-col items-center ${logistics.color}`}>{LogisticsIcon}<span className="text-[8px] font-bold uppercase mt-0.5">{logistics.text}</span></div>
                                                    <div className="h-6 w-[1px] bg-slate-100"></div>
                                                    <div className="flex flex-col items-center">
                                                        {isUrgent ? (<AlertTriangle size={18} className="text-red-500"/>) : (<div className="w-3 h-3 rounded-full bg-emerald-400 shadow-sm border border-emerald-500 mb-1"></div>)}
                                                        <span className="text-[8px] text-slate-400 font-bold uppercase">{isUrgent ? 'URGENT' : 'NORMAL'}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>

            <div className="w-10 h-[500px] mt-4 flex flex-col items-center justify-center z-50">
                <motion.div 
                    className="w-full h-full bg-slate-100 rounded-full border border-slate-200 relative overflow-hidden flex flex-col items-center justify-center cursor-pointer shadow-inner touch-none active:bg-slate-200 transition-colors"
                    drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0} onDragEnd={onDragEndBar} whileTap={{ scale: 0.98 }}
                >
                    <div className="flex flex-col gap-4 w-full items-center opacity-40">
                        {[...Array(20)].map((_, i) => (<div key={i} className="w-4 h-0.5 rounded-full bg-slate-400"></div>))}
                    </div>
                </motion.div>
                <div className="mt-2 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-full border border-slate-200 shadow-sm">{activeIndex + 1}/{tasks.length}</div>
            </div>
            <AnimatePresence>
            {expandedPersonalTaskId && tasks.some((ta) => ta.id === expandedPersonalTaskId) && (
                <motion.div
                    key="mobile-tasks-panel"
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'tween', duration: 0.25 }}
                    className="absolute inset-0 z-50 flex flex-col bg-white shadow-2xl rounded-l-2xl overflow-hidden"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="flex items-center gap-2 p-3 border-b border-slate-200 bg-slate-50 shrink-0">
                        <button type="button" onClick={() => setExpandedPersonalTaskId(null)} className="p-2 -ml-1 rounded-full hover:bg-slate-200 active:bg-slate-300 transition flex items-center gap-1 text-slate-700 font-bold">
                            <ChevronLeft size={24} />
                            <span className="text-sm">Înapoi</span>
                        </button>
                        <span className="text-sm font-bold text-slate-600">Tasks personale</span>
                    </div>
                    <div className="flex-1 min-h-0 overflow-auto">
                        <PersonalTasks comandaId={expandedPersonalTaskId} onTasksChange={onTasksChange} />
                    </div>
                </motion.div>
            )}
            </AnimatePresence>
        </div>
    );
};

// --- WIDGET COLEGI ---
type Colleague = { id: string; name?: string; email?: string };
type ActiveOrders = Record<string, { client: string; titlu: string } | undefined>;

const ColleaguesWidget = ({ onOpenHistory }: { onOpenHistory: () => void }) => {
    const [colleagues, setColleagues] = useState<Colleague[]>([]);
    const [allUsers, setAllUsers] = useState<Colleague[]>([]);
    const [isAdding, setIsAdding] = useState(false);
    const [activities, setActivities] = useState<ActiveOrders>({});
    const [tasksPreview, setTasksPreview] = useState<{ id: string; name?: string } | null>(null);
    
    // PERSISTENTA
    const [isCollapsed, setIsCollapsed] = usePersistentState('dashboard_colleagues_collapsed', true);

    const loadColleagues = () => {
        const userId = pb.authStore.model?.id;
        if (!userId) return;
        pb.collection('users').getOne<{ expand?: { pinned_colleagues?: Colleague[] } }>(userId, { expand: 'pinned_colleagues' })
            .then(user => setColleagues(user.expand?.pinned_colleagues || [])).catch(console.error);
    };

    useEffect(() => {
        let active = true;
        const fetchActivities = () => {
            pb.collection('work_sessions').getFullList<{ user: string; expand?: { comanda?: ActiveOrders[string] } }>({ filter: 'end=""', expand: 'comanda' })
                .then(sessions => {
                    if (!active) return;
                    const map: ActiveOrders = {};
                    sessions.forEach(session => { map[session.user] = session.expand?.comanda; });
                    setActivities(map);
                }).catch(console.error);
        };
        loadColleagues();
        pb.collection('users').getFullList<Colleague>().then(setAllUsers).catch(console.error);
        const interval = setInterval(fetchActivities, 30000);
        fetchActivities();
        return () => { active = false; clearInterval(interval); };
    }, []);

    const addColleague = async (id: string) => {
        const userId = pb.authStore.model?.id;
        if (!userId) return;
        const currentIds = colleagues.map(c => c.id);
        if(currentIds.includes(id)) return;
        await pb.collection('users').update(userId, { pinned_colleagues: [...currentIds, id] });
        setIsAdding(false);
        loadColleagues();
    };

    const removeColleague = async (id: string) => {
        const userId = pb.authStore.model?.id;
        if (!userId) return;
        const newIds = colleagues.filter(c => c.id !== id).map(c => c.id);
        await pb.collection('users').update(userId, { pinned_colleagues: newIds });
        setColleagues(prev => prev.filter(c => c.id !== id));
    };

    if (isCollapsed) {
        return (
            <div onClick={() => setIsCollapsed(false)} className="bg-slate-800 rounded-2xl shadow-lg mb-4 p-4 flex justify-between items-center cursor-pointer select-none border border-slate-700/80 transition-all duration-200 hover:shadow-xl">
                <div className="flex items-center gap-3"><Users size={16} className="text-white"/><h2 className="font-bold text-white text-sm uppercase tracking-wider">Colegii Mei</h2>{colleagues.length > 0 && <span className="text-xs text-slate-300 bg-slate-600 px-2 py-0.5 rounded-full">{colleagues.length}</span>}</div><ChevronDown size={16} className="text-white"/>
            </div>
        );
    }

    return (
        <>
        <div className="bg-white rounded-2xl shadow-card border border-slate-200/80 mb-6 overflow-hidden transition-shadow duration-200 hover:shadow-card-hover">
            <div onClick={() => setIsCollapsed(true)} className="w-full p-4 flex justify-between items-center bg-slate-50 hover:bg-slate-100 border-b border-slate-200 transition cursor-pointer select-none">
                <div className="flex items-center gap-2"><h2 className="font-bold text-slate-700 uppercase text-sm tracking-wider flex items-center gap-2"><Users size={18} className="text-blue-500"/> Colegii Mei</h2></div>
                <div className="flex items-center gap-3"><div className="flex gap-2" onClick={(e) => e.stopPropagation()}><button onClick={onOpenHistory} className="text-xs font-bold text-slate-500 bg-white border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 flex items-center gap-1 shadow-sm"><History size={14}/> Istoric</button><button onClick={() => { setIsAdding(!isAdding); }} className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-100 px-3 py-1.5 rounded hover:bg-blue-100 flex items-center gap-1 shadow-sm"><Plus size={14}/> Adaugă</button></div><ChevronUp size={20} className="text-slate-500"/></div>
            </div>
            <div className="p-6 border-t border-slate-200">
                {isAdding && (<div className="mb-4 p-3 bg-slate-50 rounded border border-slate-200"><p className="text-xs text-slate-400 mb-2 uppercase font-bold">Selectează un coleg:</p><div className="flex flex-wrap gap-2">{allUsers.filter(u => u.id !== pb.authStore.model?.id && !colleagues.find(c => c.id === u.id)).map(u => (<button key={u.id} onClick={() => addColleague(u.id)} className="bg-white border px-2 py-1 rounded text-sm hover:border-blue-500 hover:text-blue-600 shadow-sm">{u.name || u.id}</button>))}</div></div>)}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{colleagues.length === 0 ? <p className="text-sm text-slate-400 italic col-span-3">Nu ai adăugat colegi încă.</p> : colleagues.map(col => { const activity = activities[col.id]; return (<div key={col.id} className="flex items-center justify-between p-3 border rounded-lg bg-slate-50/50 group"><div className="flex items-center gap-3 overflow-hidden"><div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs border border-indigo-200">{col.name ? col.name.substring(0,2).toUpperCase() : '??'}</div><div className="flex-1 min-w-0"><div className="font-bold text-sm text-slate-700 truncate cursor-pointer hover:underline" onClick={() => setTasksPreview({ id: col.id, name: col.name })}>{col.name}</div><div className="text-xs truncate flex items-center gap-1">{activity ? (<span className="text-green-600 font-bold flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>{activity.client} - {activity.titlu}</span>) : (<span className="text-slate-400">N/A</span>)}</div></div></div><button onClick={() => removeColleague(col.id)} className="text-slate-300 hover:text-red-400 opacity-0 group-hover:opacity-100 transition"><Trash2 size={14}/></button></div>)})}</div>
            </div>
        </div>
        {tasksPreview && (
            <ColleagueTasksPreviewModal
              userId={tasksPreview.id}
              userName={tasksPreview.name}
              onClose={() => setTasksPreview(null)}
            />
        )}
        </>
    );
};

// SortableItem (CU HANDLE MUTAT IN DREAPTA JOS)
const SortableItem = ({ id, children, className, disabled = false }: { id: UniqueIdentifier, children: React.ReactNode, className?: string, disabled?: boolean }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
    const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 999 : 'auto', opacity: isDragging ? 0.5 : 1, position: 'relative' as const };
    
    return (
        <div ref={setNodeRef} style={style} className={className}>
            <div className="relative h-full touch-auto"> 
                {/* Handle drag centrat jos, ca să nu acopere simbolul agent */}
                <div {...attributes} {...listeners} className="absolute bottom-2 left-1/2 -translate-x-1/2 z-50 p-2 bg-slate-100/90 rounded-full border border-slate-200 cursor-grab active:cursor-grabbing hover:bg-blue-50 text-slate-400 hover:text-blue-600 touch-none shadow-sm transition-colors opacity-60 hover:opacity-100">
                    <GripHorizontal size={14} />
                </div>
                {children}
            </div>
        </div>
    );
};

// --- MAIN DASHBOARD ---
export default function Dashboard() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const { user: authUser, isAdmin } = useAuth();
  const [currentUser, setCurrentUser] = useState<RecordModel | null>(null);
  const showAprovButton = isAdmin || (authUser?.roluri && Array.isArray(authUser.roluri) && authUser.roluri.includes('aprovizionare'));
  const [loading, setLoading] = useState(true);
  
  const [activeOrders, setActiveOrders] = useState<ListOrder[]>([]);
  // CONFIGURARE CARD
  const [statusDefs, setStatusDefs] = useState<OrderOption[]>([]);
  const [prioritiesList, setPrioritiesList] = useState<OrderOption[]>([]);
  const [agentiList, setAgentiList] = useState<SalesAgent[]>([]);
  const [allTags, setAllTags] = useState<OrderTag[]>([]);
  
  // VIEWS (Unificat cu Lista Comenzi)
  const [userViews, setUserViews] = useState<DashboardView[]>([]);
  const [hiddenCardIds, setHiddenCardIds] = useState<string[]>([]);
  
  // CONFIGURARE CARD
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingView, setEditingView] = useState<DashboardView | null>(null);

  const [myTasks, setMyTasks] = useState<ListOrder[]>([]);
  const [myTagName, setMyTagName] = useState<string | null>(null);
  const [extraTrackedTags, setExtraTrackedTags] = useState<string[]>([]);
  const [isAddingTrackedTag, setIsAddingTrackedTag] = useState(false);
  const [newTrackedTagInput, setNewTrackedTagInput] = useState("");
  const [taskCustomOrder, setTaskCustomOrder] = useState<string[]>([]);
  type TaskSortMode = 'status' | 'deadline' | 'client' | 'custom' | 'created' | 'ibee_id' | 'agent' | 'prioritate';
  const taskSortLabels: Record<TaskSortMode, string> = { custom: 'Manual (drag)', created: 'Data creării', deadline: 'Deadline', ibee_id: 'IBEE', client: 'Client', agent: 'Agent', prioritate: 'Prioritate', status: 'Status' };
  const [taskSortDirection, setTaskSortDirection] = useState<'asc' | 'desc'>('asc');
  const [taskSortMode, setTaskSortMode] = useState<TaskSortMode>('deadline');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  
  // PERSISTENTA SITUATIE GLOBALA
  const [isCardsCollapsed, setIsCardsCollapsed] = usePersistentState('dashboard_global_stats_collapsed', true);
  
  // --- FILTRU STATUSURI SARCINI MELE ---
  const [hiddenTaskStatuses, setHiddenTaskStatuses] = usePersistentState('dashboard_my_tasks_hidden_statuses', [] as string[]);
  const [showStatusFilter, setShowStatusFilter] = useState(false);
  
  const [mounted, setMounted] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ id: string, x: number, y: number } | null>(null);
  const sortDropdownRef = useRef<HTMLDivElement>(null);

  const [showCalendar, setShowCalendar] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showBoxGenerator, setShowBoxGenerator] = useState(false);
  const [showLabelGenerator, setShowLabelGenerator] = useState(false);

  const [taskHighlights, setTaskHighlights] = useState<Record<string, string>>({});
  const [orderIdsWithPersonalTasks, setOrderIdsWithPersonalTasks] = useState<Set<string>>(new Set());
  const [expandedPersonalTaskId, setExpandedPersonalTaskId] = useState<string | null>(null);
  const [doneOrderIds, setDoneOrderIds] = useState<Set<string>>(new Set());
  const [tasksSectionTab, setTasksSectionTab] = useState<'active' | 'done'>('active');
  const [pinnedOrderIds, setPinnedOrderIds] = useState<Set<string>>(new Set());
  const TASK_HIGHLIGHT_COLORS = ['transparent', '#dcfce7', '#fef9c3', '#fee2e2'];
  const saveDashboardHighlights = async (highlights: Record<string, string>) => {
    if (!currentUser) return;
    const tableConfig = (currentUser.table_config && typeof currentUser.table_config === 'object') ? currentUser.table_config : {};
    const final = { ...tableConfig, dashboard_highlights: highlights };
    setCurrentUser((prev) => prev ? { ...prev, table_config: final } : prev);
    try { await pb.collection('users').update(currentUser.id, { table_config: final }); } catch {}
  };
  const toggleTaskHighlight = (taskId: string, e?: React.MouseEvent) => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const current = taskHighlights[taskId] || 'transparent';
    let nextIndex = TASK_HIGHLIGHT_COLORS.indexOf(current) + 1;
    if (nextIndex >= TASK_HIGHLIGHT_COLORS.length) nextIndex = 0;
    const newColor = TASK_HIGHLIGHT_COLORS[nextIndex];
    const next = { ...taskHighlights };
    if (newColor === 'transparent') delete next[taskId]; else next[taskId] = newColor;
    setTaskHighlights(next);
    saveDashboardHighlights(next);
  };

  const saveDoneOrderIds = async (ids: Set<string>) => {
    if (!currentUser) return;
    const tableConfig = (currentUser.table_config && typeof currentUser.table_config === 'object') ? currentUser.table_config : {};
    const final = { ...tableConfig, done_order_ids: Array.from(ids) };
    setCurrentUser((prev) => prev ? { ...prev, table_config: final } : prev);
    try { await pb.collection('users').update(currentUser.id, { table_config: final }); } catch {}
  };
  const toggleTaskDone = (taskId: string, e?: React.MouseEvent) => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    setDoneOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId);
      saveDoneOrderIds(next);
      return next;
    });
  };

  const savePinnedOrderIds = async (ids: Set<string>) => {
    if (!currentUser) return;
    const tableConfig = (currentUser.table_config && typeof currentUser.table_config === 'object') ? currentUser.table_config : {};
    const final = { ...tableConfig, pinned_order_ids: Array.from(ids) };
    setCurrentUser((prev) => prev ? { ...prev, table_config: final } : prev);
    try { await pb.collection('users').update(currentUser.id, { table_config: final }); } catch {}
  };
  const togglePinnedOrder = (orderId: string) => {
    setPinnedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId); else next.add(orderId);
      savePinnedOrderIds(next);
      return next;
    });
  };

  const tagColorMap = useMemo(() => {
      const map: Record<string, string> = {};
      allTags.forEach(tag => { if (tag.nume) map[tag.nume] = tag.culoare; });
      return map;
  }, [allTags]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const handleContextMenu = (e: React.MouseEvent, orderId: string) => {
      e.preventDefault();
      setContextMenu({ id: orderId, x: e.clientX, y: e.clientY });
  };

  const refreshDashboard = React.useEffectEvent((background = false) => initDashboard(background));
  useEffect(() => {
    const closeSortDropdown = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) setShowSortDropdown(false);
    };
    if (showSortDropdown) { document.addEventListener('click', closeSortDropdown); return () => document.removeEventListener('click', closeSortDropdown); }
  }, [showSortDropdown]);

  useEffect(() => {
    setMounted(true);
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    refreshDashboard();
    let active = true, unsubscribe: (() => void) | undefined;
    pb.collection('comenzi').subscribe('*', () => { if (active) void refreshDashboard(true); }).then(stop => { if (active) unsubscribe = stop; else void Promise.resolve(stop()).catch(() => {}); }).catch(() => {});
    return () => { active = false; clearInterval(timer); void Promise.resolve(unsubscribe?.()).catch(() => {}); };
  }, []);

  async function initDashboard(isBackground = false) {
      try {
        if (!isBackground) setLoading(true);
        const user = pb.authStore.model;
        setCurrentUser(user);
        
        const [sList, pList, aList, orders, tags] = await Promise.all([
            pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine' }),
            pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine' }),
            pb.collection('agenti_vanzari').getFullList<SalesAgent>({ sort: 'nume' }),
            pb.collection('comenzi').getFullList<ListOrder>({
                filter: 'status != "anulata" && status != "cerere" && id !~ "mtj%"', 
                sort: '-created',
                expand: 'agent_vanzari_ref,tags_utilaje,tags_persoane',
                fields: 'created,status,tags_utilaje,tags_persoane,id,client,titlu,prioritate,termen_limita,ibee_id,numar,status_flux,in_productie,info_montaj,info_livrare,livrare_curier,tip_deadline,transe_livrare,este_ferma,expand.agent_vanzari_ref.nume,expand.agent_vanzari_ref.user_account' 
            }),
            pb.collection('global_tags').getFullList<OrderTag>({ sort: 'nume' })
        ]);
        setStatusDefs(sList); setPrioritiesList(pList); setAgentiList(aList); setActiveOrders(Array.from(new Map((orders || []).map((o) => [o.id, o])).values())); setAllTags(tags);

        if (user?.id) {
            try {
                const pt = await pb.collection('personal_tasks').getFullList<{ comanda: string }>({ filter: `user="${user.id}"`, fields: 'comanda' });
                setOrderIdsWithPersonalTasks(new Set(pt.map((x) => x.comanda).filter(Boolean)));
            } catch { setOrderIdsWithPersonalTasks(new Set()); }
        }
        // SYNC CU SAVED VIEWS
        const storageKey = `dashboard_hidden_cards_${user?.id}`;
        const savedHiddenStr = localStorage.getItem(storageKey);
        if(savedHiddenStr) setHiddenCardIds(JSON.parse(savedHiddenStr));

        if (user?.table_config?.dashboard_highlights && typeof user.table_config.dashboard_highlights === 'object') {
            setTaskHighlights(user.table_config.dashboard_highlights);
        }
        if (user?.table_config?.done_order_ids && Array.isArray(user.table_config.done_order_ids)) {
            setDoneOrderIds(new Set(user.table_config.done_order_ids));
        } else {
            setDoneOrderIds(new Set());
        }
        if (user?.table_config?.pinned_order_ids && Array.isArray(user.table_config.pinned_order_ids)) {
            setPinnedOrderIds(new Set(user.table_config.pinned_order_ids));
        } else {
            setPinnedOrderIds(new Set());
        }
        if (user && user.saved_views && Array.isArray(user.saved_views) && user.saved_views.length > 0) {
            const normalized = user.saved_views.map((v: DashboardView) => ({ ...v, rules: normalizeRules(v.rules) }));
            setUserViews(normalized);
        } else {
            // Default views if none exist
            const defaults = [
                { id: 'toate', name: 'Toate', static: true, rules: { status_not: ['anulata'] } }, 
                { id: 'cotatii', name: 'Cotații', static: true, rules: { status_is: ['cotatie'] } },
                { id: 'anulate', name: 'Anulate', static: true, rules: { status_is: ['anulata'] } }
            ];
            setUserViews(defaults);
        }
        
        const taskOrderKey = `dashboard_task_order_${user?.id}`;
        const savedTaskOrder = localStorage.getItem(taskOrderKey);
        if(savedTaskOrder) setTaskCustomOrder(JSON.parse(savedTaskOrder));

        const taskSortKey = `dashboard_task_sort_${user?.id}`;
        const savedSort = localStorage.getItem(taskSortKey);
        if (savedSort && ['status','deadline','client','custom','created','ibee_id','agent','prioritate'].includes(savedSort)) setTaskSortMode(savedSort as TaskSortMode);
        setTaskSortDirection(localStorage.getItem(`${taskSortKey}_direction`) === 'desc' ? 'desc' : 'asc');

        const trackedKey = `dashboard_tracked_tags_${user?.id}`;
        const savedTracked = localStorage.getItem(trackedKey);
        if (savedTracked) setExtraTrackedTags(JSON.parse(savedTracked));
        
        if (user) { try { const mapRecord = await pb.collection('global_tags').getFirstListItem(`user_associated="${user.id}"`); if (mapRecord) setMyTagName(mapRecord.nume); } catch {} }
      } catch (e) { console.error(e); } finally { setLoading(false); }
  }

  useEffect(() => {
    const uid = currentUser?.id;
    if (!uid) return;
    const refetch = async () => {
      try {
        const pt = await pb.collection('personal_tasks').getFullList<{ comanda: string }>({ filter: `user="${uid}"`, fields: 'comanda' });
        setOrderIdsWithPersonalTasks(new Set(pt.map((x) => x.comanda).filter(Boolean)));
      } catch { setOrderIdsWithPersonalTasks(new Set()); }
    };
    pb.collection('personal_tasks').subscribe('*', () => { if (pb.authStore.model?.id === uid) refetch(); }).catch(() => {});
    return () => { safeUnsubscribe('personal_tasks', '*'); };
  }, [currentUser?.id]);

  // --- CALCULARE CARDURI (VIEWS) ---
  const calculatedViews = useMemo(() => {
      return userViews.map(view => {
          const count = activeOrders.filter(o => applyRules(o, view.rules, currentUser)).length;
          return { ...view, count, uniqueId: view.id }; 
      });
  }, [userViews, activeOrders, currentUser]);

  // --- CALCULARE SARCINI MELE (CU FILTRU + SORTARE + PINATE) ---
  useEffect(() => {
      if (activeOrders.length === 0) return;
      const tagsToSearch: string[] = [];
      if (myTagName) tagsToSearch.push(myTagName);
      tagsToSearch.push(...extraTrackedTags);
      
      let filtered: ListOrder[];
      if (tagsToSearch.length === 0) {
          filtered = activeOrders.filter(o => pinnedOrderIds.has(o.id));
      } else {
          filtered = activeOrders.filter(o => {
              const hasTag = tagsToSearch.some(t => (o.tags_persoane && o.tags_persoane.includes(t)) || (o.tags_utilaje && o.tags_utilaje.includes(t)));
              if (!hasTag && !pinnedOrderIds.has(o.id)) return false;
              if (hasTag && Array.isArray(hiddenTaskStatuses) && hiddenTaskStatuses.includes(o.status) && !pinnedOrderIds.has(o.id)) return false;
              if (hasTag) return true;
              if (pinnedOrderIds.has(o.id)) return true;
              return false;
          });
      }

      if (taskSortMode === 'custom' && taskCustomOrder.length > 0) {
          const orderMap = new Map(taskCustomOrder.map((id, index) => [id, index]));
          filtered.sort((a, b) => {
              const idxA = orderMap.has(a.id) ? orderMap.get(a.id)! : 9999999;
              const idxB = orderMap.has(b.id) ? orderMap.get(b.id)! : 9999999;
              if (idxA !== 9999999 || idxB !== 9999999) return idxA - idxB;
              const dateA = new Date(a.termen_limita || '2099-01-01').getTime();
              const dateB = new Date(b.termen_limita || '2099-01-01').getTime();
              return dateA - dateB;
          });
      } else if (taskSortMode === 'status') {
          const statusOrder = new Map(statusDefs.map((s, i) => [s.slug, i]));
          filtered.sort((a, b) => {
              const ordA = statusOrder.has(a.status) ? statusOrder.get(a.status)! : 9999;
              const ordB = statusOrder.has(b.status) ? statusOrder.get(b.status)! : 9999;
              if (ordA !== ordB) return ordA - ordB;
              const dateA = new Date(a.termen_limita || '2099-01-01').getTime();
              const dateB = new Date(b.termen_limita || '2099-01-01').getTime();
              return dateA - dateB;
          });
      } else if (taskSortMode === 'client') {
          filtered.sort((a, b) => {
              const nameA = (a.client || '').toLowerCase();
              const nameB = (b.client || '').toLowerCase();
              const cmp = nameA.localeCompare(nameB);
              if (cmp !== 0) return cmp;
              const dateA = new Date(a.termen_limita || '2099-01-01').getTime();
              const dateB = new Date(b.termen_limita || '2099-01-01').getTime();
              return dateA - dateB;
          });
      } else if (['created', 'ibee_id', 'agent', 'prioritate'].includes(taskSortMode)) {
          filtered.sort((a, b) => {
              const value = (item: typeof a) => taskSortMode === 'agent' ? item.expand?.agent_vanzari_ref?.nume || '' : taskSortMode === 'ibee_id' ? Number.parseInt(item.ibee_id) || 0 : (taskSortMode === 'created' ? item.created : item.prioritate) || '';
              const left = value(a), right = value(b);
              return left < right ? -1 : left > right ? 1 : 0;
          });
      } else {
          // deadline (implicit)
          filtered.sort((a, b) => {
              if (a.prioritate === 'urgent' && b.prioritate !== 'urgent') return -1;
              if (a.prioritate !== 'urgent' && b.prioritate === 'urgent') return 1;
              const dateA = new Date(a.termen_limita || '2099-01-01').getTime();
              const dateB = new Date(b.termen_limita || '2099-01-01').getTime();
              return dateA - dateB;
          });
      }
      if (taskSortDirection === 'desc' && taskSortMode !== 'custom') filtered.reverse();
      // Elimină duplicate după id (evită eroarea React "Encountered two children with the same key")
      const seenIds = new Set<string>();
      filtered = filtered.filter(o => { if (seenIds.has(o.id)) return false; seenIds.add(o.id); return true; });
      setMyTasks(filtered);
  }, [myTagName, extraTrackedTags, activeOrders, taskCustomOrder, taskSortMode, taskSortDirection, hiddenTaskStatuses, statusDefs, pinnedOrderIds]);

  // --- ACTIONS ---
  const saveTaskOrder = (newOrder: string[]) => { if(!currentUser) return; setTaskCustomOrder(newOrder); localStorage.setItem(`dashboard_task_order_${currentUser.id}`, JSON.stringify(newOrder)); };
  
  const handleDragEndTasks = ({ active, over }: DragEndEvent) => {
      const displayedList = tasksSectionTab === 'active' ? activeTasks : doneTasks;
      const indices = dropIndices(displayedList, active.id, over?.id);
      if (indices) {
          setTaskSortMode('custom');
          setTaskSortDirection('asc');
          if (currentUser) localStorage.setItem(`dashboard_task_sort_${currentUser.id}`, 'custom');
          const reorderedDisplayed = arrayMove(displayedList, indices.from, indices.to);
          const otherList = tasksSectionTab === 'active' ? doneTasks : activeTasks;
          const newFullOrder = tasksSectionTab === 'active' ? [...reorderedDisplayed.map(t => t.id), ...otherList.map(t => t.id)] : [...otherList.map(t => t.id), ...reorderedDisplayed.map(t => t.id)];
          saveTaskOrder(newFullOrder); 
      } 
  };

  const setTaskSortModeAndPersist = (mode: TaskSortMode) => {
      const direction = mode !== 'custom' && mode === taskSortMode && taskSortDirection === 'asc' ? 'desc' : 'asc';
      setTaskSortMode(mode); setTaskSortDirection(direction);
      setShowSortDropdown(false);
      if (currentUser) {
          localStorage.setItem(`dashboard_task_sort_${currentUser.id}`, mode);
          localStorage.setItem(`dashboard_task_sort_${currentUser.id}_direction`, direction);
      }
  };

  const toggleStatusFilter = (slug: string) => {
      const currentList = Array.isArray(hiddenTaskStatuses) ? hiddenTaskStatuses : [];
      const newHidden = currentList.includes(slug)
          ? currentList.filter(s => s !== slug)
          : [...currentList, slug];
      setHiddenTaskStatuses(newHidden);
  };

  // Deduplicare strictă după id (evită "Encountered two children with the same key")
  const activeTasks = useMemo(() => {
    const list = myTasks.filter(t => t?.id && !doneOrderIds.has(t.id));
    return Array.from(new Map(list.map(t => [String(t.id), t])).values());
  }, [myTasks, doneOrderIds]);
  const doneTasks = useMemo(() => {
    const list = myTasks.filter(t => t?.id && doneOrderIds.has(t.id));
    return Array.from(new Map(list.map(t => [String(t.id), t])).values());
  }, [myTasks, doneOrderIds]);

  const addTrackedTag = (tag: string) => { if (!currentUser || !tag || extraTrackedTags.includes(tag) || tag === myTagName) return; const newList = [...extraTrackedTags, tag]; setExtraTrackedTags(newList); localStorage.setItem(`dashboard_tracked_tags_${currentUser.id}`, JSON.stringify(newList)); setIsAddingTrackedTag(false); setNewTrackedTagInput(""); };

  const getStatusName = (slug: string) => { const s = statusDefs.find(sd => sd.slug === slug); return s ? s.nume : slug; };
  const getStatusColor = (slug: string) => { const s = statusDefs.find(sd => sd.slug === slug); return s ? s.culoare : '#94a3b8'; };
  const filteredTagsForTasks = allTags.filter(t => t.nume && t.nume.toLowerCase().includes(newTrackedTagInput.toLowerCase())).map(t => t.nume);
  const dateOptions: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  const timeString = currentTime ? currentTime.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '--:--';
  const dateString = currentTime ? currentTime.toLocaleDateString('ro-RO', dateOptions) : '...';

  // --- CARD ACTIONS ---
  const handleCardClick = (viewId: string) => {
      router.push(`/comenzi?viewId=${viewId}`);
  };

  const openNewCardModal = () => {
      setEditingView({ id: `view_${Date.now()}`, name: "Filtru Nou", rules: normalizeRules({}) });
      setShowConfigModal(true);
  };

  const openEditCardModal = (e: React.MouseEvent, view: DashboardView) => {
      e.stopPropagation();
      setEditingView({ ...view, rules: normalizeRules(view.rules) });
      setShowConfigModal(true);
  };

  const saveView = async () => {
      if (!editingView?.name) return alert("Numele este obligatoriu!");
      const newViews = [...userViews];
      const existingIdx = newViews.findIndex(v => v.id === editingView.id);
      
      if (existingIdx >= 0) newViews[existingIdx] = editingView;
      else newViews.push(editingView);
      
      setUserViews(newViews);
      setShowConfigModal(false);
      
      if (currentUser) {
          try { await pb.collection('users').update(currentUser.id, { saved_views: newViews }); } catch {}
      }
  };

  const deleteView = async () => {
      if (!editingView) return;
      if(!confirm("Ștergi acest card?")) return;
      const newViews = userViews.filter(v => v.id !== editingView.id);
      setUserViews(newViews);
      setShowConfigModal(false);
      if (currentUser) {
          try { await pb.collection('users').update(currentUser.id, { saved_views: newViews }); } catch {}
      }
  };

  const toggleCardVisibility = (e: React.MouseEvent, id: string) => { 
      e.stopPropagation(); 
      let newHidden = [...hiddenCardIds]; 
      if (newHidden.includes(id)) newHidden = newHidden.filter(h => h !== id); else newHidden.push(id); 
      setHiddenCardIds(newHidden); 
      if (currentUser) localStorage.setItem(`dashboard_hidden_cards_${currentUser.id}`, JSON.stringify(newHidden));
  };
  
  const unhideAllCards = (e: React.MouseEvent) => {
      e.stopPropagation(); setHiddenCardIds([]); 
      if (currentUser) localStorage.setItem(`dashboard_hidden_cards_${currentUser.id}`, JSON.stringify([]));
  };
  
  const handleDragEndCards = ({ active, over }: DragEndEvent) => {
      const indices = dropIndices(userViews, active.id, over?.id);
      if (indices) {
          const newViews = arrayMove(userViews, indices.from, indices.to);
          setUserViews(newViews); 
          if (currentUser) { pb.collection('users').update(currentUser.id, { saved_views: newViews }).catch(console.error); }
      } 
  };

  const dashboardPerm = can('dashboard');
  useEffect(() => {
    if (permLoading || !mounted) return;
    if (dashboardPerm === 'none') router.replace(homePage);
  }, [permLoading, mounted, homePage, dashboardPerm, router]);

  if (!mounted) return null;
  if (!permLoading && dashboardPerm === 'none') return null;

  return (
    <div className="flex h-screen bg-slate-50 w-full overflow-hidden">
      <Sidebar />
      <main id="app-scroll-container" className="flex-1 w-full overflow-y-auto overflow-x-hidden h-full transition-all duration-300">
        
        <header className="ui-page-header ui-dashboard-header flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-slate-200 pb-6 mb-6 p-4 md:p-8 pt-16 md:pt-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1"><span>{dateString}</span><span className="text-slate-300">|</span><span>⌚ {timeString}</span></div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">{t('hello')}, {currentUser?.name || t('colleague')}</h1>
            <ActiveOnStrip />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
                <DashboardTools onBoxes={() => setShowBoxGenerator(true)} onLabels={() => setShowLabelGenerator(true)} english={locale === 'en'} />
                <button onClick={() => setShowCalendar(true)} className="flex-1 bg-white text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg hover:bg-slate-50 font-semibold text-sm flex items-center justify-center gap-1.5 transition-all duration-200">
                    <Calendar size={16} /> {t('calendar')}
                </button>
                <Link href="/comenzi/noua" className="flex-1">
                    <button className="bg-blue-600 text-white px-4 py-2.5 rounded-xl shadow-md hover:shadow-lg hover:bg-blue-700 font-semibold text-sm flex items-center justify-center gap-1.5 w-full transition-all duration-200">
                        <span>+</span> {t('new_short')}
                    </button>
                </Link>
          </div>
        </header>

        <div className="px-4 md:px-8 pb-8">
            {loading ? <PageSkeleton /> : (
                <>
                    <DashboardAttention canReadOrders={!permLoading && can('lista_comenzi') !== 'none'} canReadProblems={!permLoading && can('calendar') !== 'none'} canReadSupplies={!permLoading && can('aprovizionare') !== 'none'} canOpenOrder={!permLoading && can('fise_comanda') !== 'none'} canOpenOperator={!permLoading && can('mod_operator') !== 'none'} statuses={statusDefs} english={locale === 'en'} />
                    <ColleaguesWidget onOpenHistory={() => setShowHistory(true)} />

                    <section className="mb-10">
                        {isCardsCollapsed ? (
                            <div className="bg-slate-800 rounded-2xl shadow-lg p-4 flex justify-between items-center cursor-pointer select-none border border-slate-700/80 mb-4 transition-all duration-200 hover:shadow-xl" onClick={() => setIsCardsCollapsed(false)}>
                                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2"><Globe size={16}/> {t('global_situation')}</h3>
                                <ChevronDown size={16} className="text-white"/>
                            </div>
                        ) : (
                            <>
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2 cursor-pointer hover:text-slate-700 transition" onClick={() => setIsCardsCollapsed(true)}><Globe size={16}/> {t('global_situation')} <span className="text-[10px]">▲</span></h3>
                                    <div className="flex gap-2">
                                        {hiddenCardIds.length > 0 && (<button onClick={unhideAllCards} className="text-xs text-blue-600 hover:underline font-semibold">{t('show_all')} ({hiddenCardIds.length} {t('hidden')})</button>)}
                                        <button onClick={openNewCardModal} className="text-xs bg-white border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1 shadow-sm transition">+ {t('new_card')}</button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 animate-in fade-in slide-in-from-top-2">
                                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndCards}>
                                        <SortableContext items={calculatedViews.map(c => c.id)} strategy={rectSortingStrategy}>
                                            {calculatedViews.filter(c => !hiddenCardIds.includes(c.id)).map((card) => {
                                                return (
                                                    <SortableItem key={card.id} id={card.id} className="h-full">
                                                        <div onClick={() => handleCardClick(card.id)} className="bg-white p-4 rounded-2xl shadow-card border border-slate-200/80 hover:shadow-card-hover transition-all duration-200 cursor-pointer group relative overflow-hidden select-none h-full pl-6">
                                                            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-blue-500 rounded-l-xl"></div>
                                                            <button onMouseDown={(e) => e.stopPropagation()} onClick={(e) => toggleCardVisibility(e, card.id)} className="absolute top-2 right-6 text-slate-300 hover:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity z-10 p-1" title={t('hide')}><Eye size={16} aria-hidden="true"/></button>
                                                            <button onClick={(e) => openEditCardModal(e, card)} className="absolute top-2 right-1 text-slate-300 hover:text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity z-10 p-1" title={t('configure')}><Settings size={14}/></button>
                                                            <div className="ml-2">
                                                                <h4 className="text-slate-500 text-xs font-bold uppercase mb-1 flex items-center gap-2 truncate pr-6">{card.name || card.id}</h4>
                                                                <div className="flex items-end justify-between"><span className="text-3xl font-bold text-slate-800">{card.count}</span><span className="text-[10px] text-slate-400 mb-1">{t('orders_count')}</span></div>
                                                            </div>
                                                        </div>
                                                    </SortableItem>
                                                );
                                            })}
                                        </SortableContext>
                                    </DndContext>
                                </div>
                            </>
                        )}
                    </section>
                    
                    <hr className="border-slate-200 mb-10" />
                    
                    <section>
                        <div className="flex flex-wrap items-center justify-between mb-6 gap-4 bg-slate-800 p-4 rounded-2xl border border-slate-700/80 shadow-lg">
                            <div className="flex items-center gap-3 flex-wrap">
                                <div className="flex items-center gap-1 rounded-lg bg-slate-700/80 p-0.5">
                                    <button type="button" onClick={() => setTasksSectionTab('active')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${tasksSectionTab === 'active' ? 'bg-slate-600 text-white' : 'text-slate-300 hover:text-white'}`}>Sarcinile mele {activeTasks.length > 0 && <span className="ml-1 opacity-80">({activeTasks.length})</span>}</button>
                                    <button type="button" onClick={() => setTasksSectionTab('done')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${tasksSectionTab === 'done' ? 'bg-green-600 text-white' : 'text-slate-300 hover:text-white'}`}>Done {doneTasks.length > 0 && <span className="ml-1 opacity-80">({doneTasks.length})</span>}</button>
                                </div>
                                <div className="flex flex-wrap gap-2 items-center">
                                    {myTagName ? (<span className="text-[10px] bg-indigo-500 text-white px-2 py-0.5 rounded border border-indigo-400 font-bold flex items-center gap-1">{myTagName}</span>) : (<span className="text-[10px] bg-red-500 text-white px-2 py-0.5 rounded">Fără Tag</span>)}
                                </div>
                                <div className="relative" ref={sortDropdownRef}>
                                    <button type="button" onClick={(e) => { e.stopPropagation(); setShowSortDropdown(!showSortDropdown); setShowStatusFilter(false); }} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-600/80 text-slate-200 hover:bg-slate-500 text-xs font-semibold transition" title="Sortează">
                                        Sortează: {taskSortLabels[taskSortMode]} {taskSortMode !== 'custom' && (taskSortDirection === 'asc' ? '↑' : '↓')}
                                        <ChevronDown size={12} className={showSortDropdown ? 'rotate-180' : ''} />
                                    </button>
                                    {showSortDropdown && (
                                        <div className="absolute top-full left-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 min-w-[160px] py-1 animate-in fade-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
                                            {(['custom', 'created', 'deadline', 'ibee_id', 'client', 'agent', 'prioritate', 'status'] as const).map((mode) => (
                                                <button key={mode} onClick={() => setTaskSortModeAndPersist(mode)} className={`w-full text-left px-3 py-2 text-xs font-medium transition ${taskSortMode === mode ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                    {taskSortLabels[mode]} {mode === taskSortMode && mode !== 'custom' && (taskSortDirection === 'asc' ? '↑' : '↓')}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-3 justify-end flex-1 min-w-0">
                                <div className="relative">
                                    <button onClick={() => setShowStatusFilter(!showStatusFilter)} className={`w-6 h-6 flex items-center justify-center rounded transition font-bold text-sm ${hiddenTaskStatuses.length > 0 ? 'bg-amber-500 text-white' : 'bg-slate-600 text-slate-300 hover:bg-slate-500'}`} title="Filtrează Statusuri"><Filter size={14}/></button>
                                    {showStatusFilter && (
                                        <div className="absolute top-8 right-0 bg-white border shadow-xl rounded p-2 z-50 w-48 animate-in fade-in zoom-in duration-100">
                                            <div className="text-[10px] font-bold text-slate-400 uppercase mb-2 pb-1 border-b">Ascunde Statusuri:</div>
                                            <div className="max-h-48 overflow-y-auto space-y-1">
                                                {statusDefs.map(s => (
                                                    <label key={s.id} className="flex items-center justify-between gap-2 p-1 hover:bg-slate-50 rounded cursor-pointer text-xs">
                                                        <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full" style={{backgroundColor: s.culoare}}></div><span className={Array.isArray(hiddenTaskStatuses) && hiddenTaskStatuses.includes(s.slug) ? "text-slate-400 line-through" : "text-slate-700"}>{s.nume}</span></div>
                                                        <input type="checkbox" checked={Array.isArray(hiddenTaskStatuses) && hiddenTaskStatuses.includes(s.slug)} onChange={() => toggleStatusFilter(s.slug)} className="accent-slate-500" />
                                                    </label>
                                                ))}
                                            </div>
                                            <button onClick={() => setShowStatusFilter(false)} className="w-full text-center text-[10px] text-blue-500 font-bold mt-2 pt-1 border-t hover:underline">{t('done')}</button>
                                        </div>
                                    )}
                                </div>
                                <div className="relative">{!isAddingTrackedTag ? (<button onClick={() => setIsAddingTrackedTag(true)} className="w-6 h-6 flex items-center justify-center rounded bg-slate-600 text-slate-300 hover:bg-blue-500 hover:text-white transition font-bold text-sm" title="+">+</button>) : (<div className="absolute top-0 right-0 bg-white border shadow-xl rounded p-2 z-50 flex flex-col w-48 animate-in fade-in zoom-in duration-100"><input autoFocus type="text" className="text-xs border p-1 rounded mb-1 w-full outline-none focus:border-blue-500" placeholder={t('tag_placeholder')} value={newTrackedTagInput} onChange={e => setNewTrackedTagInput(e.target.value)} />{newTrackedTagInput && (<div className="max-h-32 overflow-y-auto mb-1 border-b border-slate-100">{filteredTagsForTasks.slice(0, 5).map(tag => (<div key={tag} className="text-xs p-1 hover:bg-blue-50 cursor-pointer" onClick={() => addTrackedTag(tag)}>{tag}</div>))}{filteredTagsForTasks.length === 0 && <div className="text-[10px] text-slate-400 p-1">{t('no_tag_found')}</div>}</div>)}<button onClick={() => setIsAddingTrackedTag(false)} className="text-[10px] text-slate-500 hover:bg-slate-100 p-1 rounded text-center w-full">{t('close')}</button></div>)}</div>
                            </div>
                        </div>

                        {!myTagName && extraTrackedTags.length === 0 && pinnedOrderIds.size === 0 ? (<div className="bg-blue-50 border border-blue-100 rounded-lg p-6 text-center text-blue-800"><p>Nu ai un Tag asociat și nu urmărești niciun alt tag. Poți adăuga comenzi din Lista comenzi (meniu contextual → Sarcinile mele).</p></div>) : (tasksSectionTab === 'active' ? activeTasks : doneTasks).length === 0 ? (<div className="bg-green-50 border border-green-100 rounded-lg p-8 text-center text-green-800">{tasksSectionTab === 'done' ? '✓ Nicio comandă marcată ca terminată. Bifează comenzile din „Sarcinile mele” când le termini.' : 'Ești liber! Nu sunt comenzi active pentru tag-urile selectate.'}</div>) : (
                            <>
                                {/* DESKTOP GRID */}
                                <div className="hidden md:grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndTasks}>
                                        <SortableContext items={(tasksSectionTab === 'active' ? activeTasks : doneTasks).map(t => t.id)} strategy={rectSortingStrategy}>
                                            {(tasksSectionTab === 'active' ? activeTasks : doneTasks).map((task, taskIndex) => {

                                                const agentNume = task.expand?.agent_vanzari_ref?.nume || '-';
                                                const hasMyTag = myTagName && task.tags_persoane?.includes(myTagName);
                                                const isWatchedOnly = !hasMyTag;
                                                const hasPersonalTasks = orderIdsWithPersonalTasks.has(task.id);
                                                const isExpanded = expandedPersonalTaskId === task.id;
                                                const isDone = doneOrderIds.has(task.id);
                                                return (
                                                    <SortableItem key={`${task.id}-${taskIndex}`} id={task.id} className="h-full">
                                                        <div className="flex flex-col gap-2">
                                                        <div onContextMenu={(e) => handleContextMenu(e, task.id)} onClick={() => router.push(`/comenzi/${task.id}`)} style={{ backgroundColor: taskHighlights[task.id] && taskHighlights[task.id] !== 'transparent' ? taskHighlights[task.id] : undefined }} className={`rounded-2xl shadow-card border border-slate-200/80 hover:shadow-card-hover transition-all duration-200 cursor-pointer flex flex-col justify-between min-h-0 group relative overflow-hidden pl-7 ${!taskHighlights[task.id] || taskHighlights[task.id] === 'transparent' ? 'bg-white' : ''} ${isWatchedOnly ? 'border-yellow-400' : ''}`}>
                                                            <div className="absolute top-1.5 left-1 z-10 flex flex-col gap-0.5">
                                                                <button type="button" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => toggleTaskDone(task.id, e)} className={`p-1 rounded transition ${isDone ? 'text-green-600' : 'text-slate-300 opacity-0 group-hover:opacity-70 hover:text-green-500'}`} title={isDone ? 'Marchează ca neterminat' : 'Marchează ca terminat'}>{isDone ? <CheckSquare size={14} className="text-green-600" /> : <Square size={14} />}</button>
                                                                <button type="button" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => toggleTaskHighlight(task.id, e)} className="p-1 rounded text-slate-300 hover:text-yellow-500 opacity-0 group-hover:opacity-100 transition-opacity" title={t('highlight_title')}><Highlighter size={12}/></button>
                                                            </div>
                                                            <button type="button" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setExpandedPersonalTaskId(prev => prev === task.id ? null : task.id); }} className={`absolute top-1.5 left-1/2 -translate-x-1/2 z-10 p-1 rounded transition-opacity ${hasPersonalTasks ? 'text-blue-600 opacity-90 hover:opacity-100' : 'text-slate-200 opacity-0 group-hover:opacity-60'}`} title="Tasks personale"><ListTodo size={14}/></button>
                                                            <div className={`p-3 flex-1 min-h-0 ${isWatchedOnly ? 'bg-yellow-50/20' : ''}`}>
                                                                <div className="flex justify-between items-start gap-1 mb-1.5">
                                                                    <div className="flex gap-1 flex-wrap min-w-0">
                                                                        {task.ibee_id && (<span className="text-[9px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">#{task.ibee_id}</span>)}
                                                                        {task.prioritate === 'urgent' && (<span className="text-[9px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-bold uppercase border border-red-200">Urgent</span>)}
                                                                    </div>
                                                                    <div className="flex flex-col items-end shrink-0">
                                                                        {task.in_productie && (<span className="text-[8px] bg-emerald-100 text-emerald-700 px-1 py-0.5 rounded font-bold uppercase mb-0.5 border border-emerald-200">Planificat</span>)}
                                                                        <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded text-white" style={{ backgroundColor: getStatusColor(task.status) }}>{getStatusName(task.status)}</span>
                                                                    </div>
                                                                </div>
                                                                <h4 className="font-bold text-slate-800 text-sm leading-tight mb-0.5 group-hover:text-blue-600 transition-colors line-clamp-2">{task.titlu}</h4>
                                                                <p className="text-[11px] text-slate-500 font-medium mb-2 flex items-center gap-1"><Briefcase size={10}/> {task.client}</p>
                                                            </div>
                                                            <div className={`px-3 py-2 border-t flex justify-between items-center gap-2 text-[11px] ${isWatchedOnly ? 'border-yellow-200' : 'border-slate-100'}`}>
                                                                <div className="flex items-center gap-1 min-w-0" title="Deadline"><Clock size={12} className="text-slate-400 shrink-0"/><span className="truncate">{renderDeadlineInfo(task)}</span></div>
                                                                <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                                                                    {showAprovButton && (
                                                                        <Link href={`/comenzi/${task.id}/estimari?tab=aprovizionare`} onClick={(e) => e.stopPropagation()} className="shrink-0" title="Centralizator Aprovizionare">
                                                                            <button type="button" className="p-1 rounded bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200 transition"><Package size={14}/></button>
                                                                        </Link>
                                                                    )}
                                                                    <span className="text-[9px] uppercase font-bold text-slate-400">Agent:</span><AgentAvatar name={agentNume} />
                                                                </div>
                                                            </div>
                                                        </div>
                                                        {isExpanded && (
                                                            <div className="mt-0 rounded-2xl border border-slate-200/80 bg-white shadow-md overflow-hidden transition-shadow duration-200" onClick={e => e.stopPropagation()}>
                                                                <PersonalTasks comandaId={task.id} onTasksChange={async () => { const u = pb.authStore.model; if (!u?.id) return; try { const pt = await pb.collection('personal_tasks').getFullList<{ comanda: string }>({ filter: `user="${u.id}"`, fields: 'comanda' }); setOrderIdsWithPersonalTasks(new Set(pt.map((x) => x.comanda).filter(Boolean))); } catch {} }} />
                                                            </div>
                                                        )}
                                                        </div>
                                                    </SortableItem>
                                                );
                                            })}
                                        </SortableContext>
                                    </DndContext>
                                </div>
                                <div className="block md:hidden" suppressHydrationWarning>
                                    <MobileTaskRolodex tasks={tasksSectionTab === 'active' ? activeTasks : doneTasks} router={router} getStatusColor={getStatusColor} getStatusName={getStatusName} onContextMenu={handleContextMenu} tagColorMap={tagColorMap} t={t} taskHighlights={taskHighlights} toggleTaskHighlight={toggleTaskHighlight} orderIdsWithPersonalTasks={orderIdsWithPersonalTasks} expandedPersonalTaskId={expandedPersonalTaskId} setExpandedPersonalTaskId={setExpandedPersonalTaskId} onTasksChange={async () => { const u = pb.authStore.model; if (!u?.id) return; try { const pt = await pb.collection('personal_tasks').getFullList<{ comanda: string }>({ filter: `user="${u.id}"`, fields: 'comanda' }); setOrderIdsWithPersonalTasks(new Set(pt.map((x) => x.comanda).filter(Boolean))); } catch {} }} doneOrderIds={doneOrderIds} onToggleDone={toggleTaskDone} showAprovButton={showAprovButton} />
                                </div>
                            </>
                        )}
                    </section>
                </>
            )}

            {showConfigModal && editingView && (
                <ViewConfigModal 
                    editingView={editingView} 
                    setEditingView={setEditingView} 
                    onClose={() => setShowConfigModal(false)} 
                    onSave={saveView} 
                    onDelete={deleteView}
                    statusesList={statusDefs}
                    prioritiesList={prioritiesList}
                    agentiList={agentiList}
                    globalTags={allTags}
                />
            )}

            {contextMenu && (
                <OrderContextMenu 
                    orderId={contextMenu.id} 
                    x={contextMenu.x} 
                    y={contextMenu.y} 
                    onClose={() => setContextMenu(null)} 
                    onUpdate={async () => { const container = document.getElementById('app-scroll-container'); const savedScroll = container ? container.scrollTop : 0; await initDashboard(true); if (container) requestAnimationFrame(() => { container.scrollTop = savedScroll; }); }} 
                    isInSarcinileMele={pinnedOrderIds.has(contextMenu.id)}
                    onToggleSarcinileMele={() => { togglePinnedOrder(contextMenu.id); setContextMenu(null); }}
                />
            )}
            
            {showCalendar && <MachineCalendarModal onClose={() => setShowCalendar(false)} />}
            {showHistory && <MyHistoryModal onClose={() => setShowHistory(false)} />}
            {showBoxGenerator && <BoxGeneratorModal onClose={() => setShowBoxGenerator(false)} />}
            {showLabelGenerator && <LabelGeneratorModal onClose={() => setShowLabelGenerator(false)} />} 
        </div>

      </main>
    </div>
  );
}
