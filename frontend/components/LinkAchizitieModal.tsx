"use client";
import { useEscape } from '@/hooks/useEscape';
import React, { useState } from 'react';
import { Plus, ExternalLink, X } from 'lucide-react';

type Props = {
    open: boolean;
    title: string;
    links: string[];
    onClose: () => void;
    onSave: (links: string[]) => void;
};

const ensureHttp = (url: string) => {
    const t = url.trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) return t;
    return 'https://' + t;
};

export default function LinkAchizitieModal(props: Props) {
    if (!props.open) return null;
    return <LinkEditor key={JSON.stringify(props.links)} {...props} />;
}

function LinkEditor({ title, links, onClose, onSave }: Props) {
    const [localLinks, setLocalLinks] = useState<string[]>(() => links?.length ? [...links] : ['']);

    useEscape(onClose);
    const addLink = () => setLocalLinks((prev) => [...prev, '']);
    const setLinkAt = (index: number, value: string) => {
        setLocalLinks((prev) => {
            const next = [...prev];
            next[index] = value;
            return next;
        });
    };
    const removeLink = (index: number) => {
        setLocalLinks((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSave = () => {
        const trimmed = localLinks.map((s) => s.trim()).filter(Boolean);
        onSave(trimmed);
        onClose();
    };


    return (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
            <div role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="p-4 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 text-sm">{title}</h3>
                    <button type="button" aria-label="Închide" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1"><X size={18}/></button>
                </div>
                <div className="p-4 flex-1 overflow-y-auto space-y-3">
                    <p className="text-xs text-slate-500 mb-3">Adaugă linkuri unde se poate achiziționa materialul (unul sau mai multe).</p>
                    {localLinks.map((url, index) => (
                        <div key={index} className="flex gap-2 items-center">
                            <input
                                type="url"
                                className="shape-card flex-1 border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30"
                                placeholder="https://..."
                                value={url}
                                onChange={(e) => setLinkAt(index, e.target.value)}
                            />
                            <a
                                href={url.trim() ? ensureHttp(url.trim()) : '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => { if (!url.trim()) e.preventDefault(); }}
                                className="shrink-0 p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-600 transition"
                                title="Deschide în tab nou"
                            >
                                <ExternalLink size={16} />
                            </a>
                            {localLinks.length > 1 && (
                                <button type="button" onClick={() => removeLink(index)} className="shrink-0 p-2 text-slate-400 hover:text-red-500" title="Elimină">×</button>
                            )}
                        </div>
                    ))}
                    <button type="button" onClick={addLink} className="flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-indigo-600 border border-dashed border-slate-300 rounded-lg px-3 py-2 w-full justify-center">
                        <Plus size={14} /> Adaugă link
                    </button>
                </div>
                <div className="p-4 border-t border-slate-200 flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50">Anulare</button>
                    <button type="button" onClick={handleSave} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">Salvează</button>
                </div>
            </div>
        </div>
    );
}
