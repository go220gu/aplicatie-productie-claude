"use client";
import React, { useState, useEffect, useRef } from 'react';
import pb, { safeUnsubscribe } from '@/lib/pocketbase';
import { CheckSquare, Square, Clock, Plus, Trash2 } from 'lucide-react';

type PersonalTask = { id: string; done: boolean; text: string; deadline?: string };

export default function PersonalTasks({ comandaId, onTasksChange }: { comandaId: string; onTasksChange?: () => void }) {
    const [tasks, setTasks] = useState<PersonalTask[]>([]);
    const [newTask, setNewTask] = useState("");
    const [loading, setLoading] = useState(true);
    const scrollRef = useRef<HTMLDivElement>(null);

    const notifyChange = React.useEffectEvent(() => onTasksChange?.());

    useEffect(() => {
        let active = true;
        let scrollTimer: ReturnType<typeof setTimeout> | undefined;
        const loadTasks = () => {
            const userId = pb.authStore.model?.id;
            pb.collection('personal_tasks').getFullList<PersonalTask>({
                filter: `comanda="${comandaId}" && user="${userId}"`,
                sort: 'created'
            }).then(res => {
                if (!active) return;
                setTasks(res);
                setLoading(false);
                notifyChange();
                clearTimeout(scrollTimer);
                scrollTimer = setTimeout(() => {
                    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
                }, 100);
            }).catch(() => { if (active) setLoading(false); });
        };
        loadTasks();
        pb.collection('personal_tasks').subscribe('*', (e) => {
            if (active && e.record.comanda === comandaId) loadTasks();
        }).catch(() => {});
        return () => {
            active = false;
            clearTimeout(scrollTimer);
            safeUnsubscribe('personal_tasks', '*');
        };
    }, [comandaId]);

    const parseCommand = (text: string) => {
        let cleanText = text;
        let deadline = null;
        const now = new Date();

        if (text.startsWith('/azi')) {
            deadline = new Date();
            cleanText = text.replace('/azi', '').trim();
        } else if (text.startsWith('/maine')) {
            deadline = new Date();
            deadline.setDate(now.getDate() + 1);
            cleanText = text.replace('/maine', '').trim();
        } else if (text.startsWith('/poimaine')) {
            deadline = new Date();
            deadline.setDate(now.getDate() + 2);
            cleanText = text.replace('/poimaine', '').trim();
        } else if (text.startsWith('/saptamana asta')) {
            const day = now.getDay();
            const diff = now.getDate() - day + (day === 0 ? 0 : 7); // Duminica viitoare
            deadline = new Date(now.setDate(diff));
            cleanText = text.replace('/saptamana asta', '').trim();
        }

        if (deadline) deadline.setHours(23, 59, 0, 0); // End of day
        return { text: cleanText, deadline };
    };

    const addTask = async () => {
        if (!newTask.trim()) return;
        const userId = pb.authStore.model?.id;
        if (!userId) return;

        const { text, deadline } = parseCommand(newTask);

        try {
            await pb.collection('personal_tasks').create({
                user: userId,
                comanda: comandaId,
                text: text,
                done: false,
                progress: 0,
                deadline: deadline ? deadline.toISOString() : null
            });
            setNewTask("");
            onTasksChange?.();
        } catch (e) { console.error(e); }
    };

    const toggleTask = async (task: PersonalTask) => {
        await pb.collection('personal_tasks').update(task.id, { done: !task.done });
    };

    const deleteTask = async (id: string) => {
        if (confirm("Stergi acest task?")) {
            await pb.collection('personal_tasks').delete(id);
            onTasksChange?.();
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            addTask();
        }
    };

    const renderDeadline = (dateStr: string) => {
        if (!dateStr) return null;
        const date = new Date(dateStr);
        const today = new Date();
        const isLate = date < today;
        return (
            <span className={`text-[11px] flex items-center gap-1 px-1 rounded ${isLate && !tasks.find(t=>t.deadline===dateStr)?.done ? 'text-red-600 bg-red-50' : 'text-indigo-500 bg-indigo-50'}`}>
                <Clock size={10} /> {date.toLocaleDateString('ro-RO', {day:'numeric', month:'short'})}
            </span>
        );
    };

    return (
        <div className="flex flex-col h-full bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-50 p-2 border-b text-xs font-bold text-slate-600 flex justify-between">
                <span>TASKS PERSONALE</span>
                <span className="text-[11px] text-slate-400 bg-white px-1 rounded border">/azi, /maine...</span>
            </div>
            
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[80px] max-h-[120px]">
                {loading ? <div className="text-center text-xs text-slate-300">...</div> : tasks.length === 0 ? <div className="text-center text-xs text-slate-300 italic mt-4">Niciun task. Scrie jos...</div> : (
                    tasks.map(t => (
                        <div key={t.id} className={`flex items-start gap-2 text-xs group ${t.done ? 'opacity-50' : ''}`}>
                            <button onClick={() => toggleTask(t)} className={`mt-0.5 ${t.done ? 'text-green-500' : 'text-slate-300 hover:text-indigo-500'}`}>
                                {t.done ? <CheckSquare size={14}/> : <Square size={14}/>}
                            </button>
                            <div className="flex-1 break-words">
                                <span className={t.done ? 'line-through text-slate-400' : 'text-slate-700'}>{t.text}</span>
                                {t.deadline && <div className="mt-0.5">{renderDeadline(t.deadline)}</div>}
                            </div>
                            <button onClick={() => deleteTask(t.id)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition"><Trash2 size={12}/></button>
                        </div>
                    ))
                )}
            </div>

            <div className="p-2 border-t bg-slate-50 relative">
                <textarea 
                    value={newTask}
                    onChange={e => setNewTask(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Scrie task... (Shift+Enter pt rând nou)"
                    className="w-full text-xs p-1.5 border rounded outline-none focus:border-indigo-400 resize-none h-8 focus:h-16 transition-all"
                />
                <button onClick={addTask} className="absolute right-3 bottom-3 text-indigo-500 hover:text-indigo-700 bg-white rounded-full p-0.5 shadow-sm"><Plus size={14}/></button>
            </div>
        </div>
    );
}
