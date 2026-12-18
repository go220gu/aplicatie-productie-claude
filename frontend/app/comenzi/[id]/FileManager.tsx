"use client";
import React, { useState, useEffect } from 'react';
import { HardDrive, Copy, Check } from 'lucide-react';
import ServerPathBrowseButton from '@/components/ServerPathBrowseButton';
import pb from '@/lib/pocketbase';
import { cleanExplorerPath } from '@/lib/serverFolderPath';

interface Props {
    comandaId?: string;
    initialManualPath?: string;
    initialManualPathPrint?: string;
    /** Variantă compactă pentru meniul contextual */
    onManualPathChange?: (path: string) => void;
    onManualPathPrintChange?: (path: string) => void;
    compact?: boolean;
    disabled?: boolean;
}

export default function FileManager({
    comandaId,
    initialManualPath,
    initialManualPathPrint,
    onManualPathChange,
    onManualPathPrintChange,
    compact = false,
    disabled = false,
}: Props) {
    const [manualPath, setManualPath] = useState(initialManualPath || "");
    const [manualPathPrint, setManualPathPrint] = useState(initialManualPathPrint || "");
    const [saveError, setSaveError] = useState("");
    const [saving, setSaving] = useState(false);
    const [copied, setCopied] = useState(false);
    const [copiedPrint, setCopiedPrint] = useState(false);

    useEffect(() => {
        if (initialManualPath !== undefined) setManualPath(initialManualPath || "");
    }, [initialManualPath]);

    useEffect(() => {
        if (initialManualPathPrint !== undefined) setManualPathPrint(initialManualPathPrint || "");
    }, [initialManualPathPrint]);

    const changePath = (value: string, print = false) => {
        if (print) { setManualPathPrint(value); onManualPathPrintChange?.(value); }
        else { setManualPath(value); onManualPathChange?.(value); }
    };
    const savePath = async (value: string, print = false) => {
        if (!comandaId || disabled) return;
        if (print) { value = cleanExplorerPath(value); changePath(value, true); }
        setSaveError(""); setSaving(true);
        try {
            await pb.collection('comenzi').update(comandaId, { [print ? 'path_nas_print' : 'manual_path']: value });
        } catch {
            setSaveError("Adresa nu a putut fi salvată. Verifică conexiunea și încearcă din nou.");
        } finally { setSaving(false); }
    };
    const selectPath = (value: string, print = false) => { changePath(value, print); void savePath(value, print); };

    const copyToClipboard = (value: string, which: 'main' | 'print') => {
        if (!value) return;
        navigator.clipboard.writeText(value);
        if (which === 'main') {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } else {
            setCopiedPrint(true);
            setTimeout(() => setCopiedPrint(false), 2000);
        }
    };

    const inputClass = compact
        ? "min-w-0 flex-1 border p-1.5 rounded text-[11px] outline-none focus:border-indigo-500 font-mono text-slate-600 bg-slate-50"
        : "min-w-0 flex-1 border p-2 rounded text-xs outline-none focus:border-indigo-500 font-mono text-slate-600 bg-slate-50";

    const labelClass = compact
        ? "text-[10px] font-bold text-slate-600 mb-1"
        : "text-xs font-bold text-slate-600 mb-2";

  const copyBtnClass = `bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200 rounded flex items-center justify-center transition shrink-0 ${compact ? 'px-2' : 'px-3'}`;

    return (
        <div className={"calendar-task-form " + (compact ? "space-y-3" : "bg-white p-4 rounded-lg border border-slate-200 shadow-sm space-y-4")}>
            {!compact && (
                <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                    <HardDrive size={16} className="text-blue-600" />
                    Stocare Locală (NAS)
                </h4>
            )}

            <div>
                <p className={labelClass}>Adresă fișiere de tăiere și prelucrare</p>
                <div className="flex gap-2">
                    <input
                        type="text"
                        className={inputClass}
                        placeholder="\\Server\Cale\Manuală..."
                        value={manualPath}
                        onChange={(e) => changePath(e.target.value)}
                        onBlur={() => { void savePath(manualPath); }}
                        disabled={!comandaId || disabled}
                    />
                    <ServerPathBrowseButton value={manualPath} onSelect={(path) => selectPath(path)} disabled={!comandaId || disabled} label="Browse fișiere producție" />
                    <button
                        type="button"
                        onClick={() => copyToClipboard(manualPath, 'main')}
                        disabled={!manualPath}
                        className={copyBtnClass}
                        title="Copiază în Clipboard"
                    >
                        {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                    </button>
                </div>
            </div>

            <div className={compact ? "" : "pt-1 border-t border-slate-100"}>
                <p className={labelClass}>🖨️ Adresă NAS fișiere print</p>
                <div className="flex gap-2">
                    <input
                        type="text"
                        className={inputClass}
                        placeholder="\\Server\Cale\FișierePrint..."
                        value={manualPathPrint}
                        aria-label="Adresa finală pentru fișierele de print"
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void savePath(manualPathPrint, true); } }}
                        onChange={(e) => changePath(e.target.value, true)}
                        onBlur={() => { void savePath(manualPathPrint, true); }}
                        disabled={!comandaId || disabled}
                    />
                    <ServerPathBrowseButton purpose="print" value={manualPathPrint} onSelect={(path) => selectPath(path, true)} disabled={!comandaId || disabled} label="Browse fișiere print" />
                    <button
                        type="button"
                        onClick={() => copyToClipboard(manualPathPrint, 'print')}
                        disabled={!manualPathPrint}
                        className={copyBtnClass}
                        title="Copiază"
                    >
                        {copiedPrint ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                    </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[10px] text-slate-500">Lipește aici calea completă din Explorer. Nu este necesar Browse sau indexare.</p>
                    <button type="button" disabled={!comandaId || disabled || saving} onClick={() => { void savePath(manualPathPrint, true); }} className="border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] text-indigo-700 disabled:opacity-40">Salvează adresa de print</button>
                </div>
            </div>

            {saving && <p className="text-xs text-slate-500">Se salvează adresa…</p>}
            {saveError && <p role="alert" className="text-xs text-red-700">{saveError}</p>}
            <p className={`text-slate-400 italic ${compact ? 'text-[9px]' : 'text-[9px] text-right'}`}>
                * Adresele se salvează automat la ieșirea din câmp.
                {!comandaId && ' (Salvare indisponibilă fără ID comandă)'}
            </p>
        </div>
    );
}
