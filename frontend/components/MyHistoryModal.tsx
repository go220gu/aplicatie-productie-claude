import { EscapeInchide } from '@/hooks/useEscape';
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import { X, Clock } from 'lucide-react';

function readTaskMetadata(items: { id: string }[]) {
    const map: Record<string, { label?: string }> = {};
    for (const log of items) {
        const sessionId = log?.id;
        if (!sessionId) continue;
        try {
            const raw =
                window.localStorage.getItem(`work_session_custom_task_${sessionId}`) ??
                window.localStorage.getItem(`work_session_custom_task_label_${sessionId}`);
            if (!raw) continue;
            if (typeof raw === 'string' && raw.startsWith('{')) {
                const parsed = JSON.parse(raw);
                map[sessionId] = parsed;
            } else {
                map[sessionId] = { label: raw };
            }
        } catch {
            // ignore localStorage errors
        }
    }
    return map;
}

export default function MyHistoryModal({ onClose }: { onClose: () => void }) {
    const [logs, setLogs] = useState<import("pocketbase").RecordModel[]>([]);
    const [taskMetaBySessionId, setTaskMetaBySessionId] = useState<Record<string, { label?: string }>>({});

    useEffect(() => {
        pb.collection('work_sessions').getList(1, 50, {
            filter: `user="${pb.authStore.model?.id}" && end!=""`,
            sort: '-start',
            expand: 'comanda'
        }).then(res => {
            setLogs(res.items);
            setTaskMetaBySessionId(readTaskMetadata(res.items));
        });
    }, []);

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" aria-label="Istoricul meu" className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                <EscapeInchide inchide={onClose}/>
                <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2"><Clock size={18}/> Istoricul Meu</h3>
                    <button onClick={onClose}><X size={20} className="text-slate-400 hover:text-red-500"/></button>
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-0">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-100 text-xs uppercase text-slate-500 sticky top-0">
                            <tr>
                                <th className="p-3">Comandă</th>
                                <th className="p-3">Data</th>
                                <th className="p-3 text-right">Durată</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {logs.map(log => (
                                <tr key={log.id} className="hover:bg-slate-50">
                                    <td className="p-3">
                                        {(() => {
                                            const meta = taskMetaBySessionId?.[log.id];
                                            const comandaClient = log.expand?.comanda?.client;
                                            const comandaTitlu = log.expand?.comanda?.titlu;

                                            const primary = comandaClient || meta?.label || 'Necunoscut';
                                            const secondary = comandaTitlu || meta?.label || '';

                                            return (
                                                <>
                                                    <div className="font-bold text-slate-700">{primary}</div>
                                                    <div className="text-xs text-slate-500 truncate max-w-[150px]">{secondary}</div>
                                                </>
                                            );
                                        })()}
                                    </td>
                                    <td className="p-3 text-slate-500 text-xs">
                                        {new Date(log.start).toLocaleDateString('ro-RO')}
                                        <div className="text-[10px]">{new Date(log.start).toLocaleTimeString('ro-RO', {hour:'2-digit', minute:'2-digit'})}</div>
                                    </td>
                                    <td className="p-3 text-right font-mono font-bold text-blue-600">
                                        {formatDuration(log.duration)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {logs.length === 0 && <div className="p-6 text-center text-slate-400">Nicio activitate recentă.</div>}
                </div>
            </div>
        </div>
    );
}
