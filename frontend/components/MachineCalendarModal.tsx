import { EscapeInchide } from '@/hooks/useEscape';
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import { X, ChevronLeft, ChevronRight, Calendar as CalIcon } from 'lucide-react';

type Machine = { id: string; nume: string };
type ScheduledOrder = {
    id: string; titlu: string; client: string; prioritate: string;
    planificare_resurse?: Record<string, { start: string; end: string }>;
};
type MachineEvent = { id: string; titlu: string; client: string; start: Date; end: Date; color: string };

export default function MachineCalendarModal({ onClose }: { onClose: () => void }) {
    const [machines, setMachines] = useState<Machine[]>([]);
    const [selectedMachine, setSelectedMachine] = useState<string>("");
    const [events, setEvents] = useState<MachineEvent[]>([]);
    const [weekStart, setWeekStart] = useState(() => {
        const d = new Date();
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        return new Date(d.setDate(diff));
    });

    useEffect(() => {
        pb.collection('global_tags').getFullList<Machine>({ filter: 'tip="utilaj"' }).then(res => {
            setMachines(res);
            if(res.length > 0) setSelectedMachine(res[0].nume); // Default primul utilaj
        });
    }, []);

    useEffect(() => {
        if (!selectedMachine) return;
        let active = true;
        pb.collection('comenzi').getFullList<ScheduledOrder>({
                filter: 'in_productie=true && status!="livrat"',
                fields: 'id,titlu,client,planificare_resurse,prioritate'
        }).then(records => {
            const mappedEvents: MachineEvent[] = [];
            records.forEach(order => {
                if(!order.planificare_resurse) return;
                Object.entries(order.planificare_resurse).forEach(([key, plan]) => {
                    // Verificăm dacă cheia conține numele utilajului (ex: "CNC 1_operatiune")
                    if(key.includes(selectedMachine)) {
                        mappedEvents.push({
                            id: order.id + key,
                            titlu: order.titlu,
                            client: order.client,
                            start: new Date(plan.start),
                            end: new Date(plan.end),
                            color: order.prioritate === 'urgent' ? 'bg-red-100 border-red-300 text-red-800' : 'bg-blue-100 border-blue-300 text-blue-800'
                        });
                    }
                });
            });
            if (active) setEvents(mappedEvents);
        }).catch(error => { if (active) console.error(error); });
        return () => { active = false; };
    }, [selectedMachine, weekStart]);

    const days = [];
    const tempDate = new Date(weekStart);
    for (let i = 0; i < 7; i++) {
        days.push(new Date(tempDate));
        tempDate.setDate(tempDate.getDate() + 1);
    }

    const changeWeek = (dir: number) => {
        const newDate = new Date(weekStart);
        newDate.setDate(newDate.getDate() + (dir * 7));
        setWeekStart(newDate);
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" aria-label="Calendarul departamentului" className="bg-white rounded-xl shadow-2xl w-full max-w-6xl h-[80vh] flex flex-col overflow-hidden">
                <EscapeInchide inchide={onClose}/>
                <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                    <div className="flex items-center gap-4">
                        <div className="bg-white border p-1 rounded-md shadow-sm">
                            <CalIcon className="text-slate-500" />
                        </div>
                        <select 
                            value={selectedMachine} 
                            onChange={e => setSelectedMachine(e.target.value)}
                            className="text-lg font-bold bg-transparent outline-none border-b-2 border-blue-500 pb-1"
                        >
                            {machines.map(m => <option key={m.id} value={m.nume}>{m.nume}</option>)}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => changeWeek(-1)} className="p-2 hover:bg-slate-200 rounded"><ChevronLeft /></button>
                        <span className="font-bold text-slate-700 w-32 text-center">
                            {weekStart.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}
                        </span>
                        <button onClick={() => changeWeek(1)} className="p-2 hover:bg-slate-200 rounded"><ChevronRight /></button>
                        <button onClick={onClose} className="ml-4 text-slate-400 hover:text-red-500"><X /></button>
                    </div>
                </div>

                <div className="flex-1 overflow-auto p-4 bg-slate-100">
                    <div className="grid grid-cols-7 gap-2 min-w-[1000px] h-full">
                        {days.map((day, idx) => {
                            const isToday = day.toDateString() === new Date().toDateString();
                            const dayEvents = events.filter(ev => 
                                (ev.start <= day && ev.end >= day) || 
                                (ev.start.toDateString() === day.toDateString())
                            );

                            return (
                                <div key={idx} className={`flex flex-col bg-white rounded-lg border ${isToday ? 'border-blue-500 shadow-md ring-1 ring-blue-100' : 'border-slate-200'}`}>
                                    <div className={`p-2 text-center border-b font-bold text-sm ${isToday ? 'bg-blue-50 text-blue-700' : 'bg-slate-50 text-slate-500'}`}>
                                        {day.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric' })}
                                    </div>
                                    <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                                        {dayEvents.map(ev => (
                                            <div key={ev.id} className={`p-2 rounded text-xs border shadow-sm ${ev.color}`}>
                                                <div className="font-bold truncate">{ev.client}</div>
                                                <div className="truncate opacity-80">{ev.titlu}</div>
                                            </div>
                                        ))}
                                        {dayEvents.length === 0 && <div className="text-center text-xs text-slate-300 mt-10">- Liber -</div>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
