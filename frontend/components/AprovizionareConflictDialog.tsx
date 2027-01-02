"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mergeProcurementRows, type ProcurementConflictData } from '@/lib/aprovizionareMerge';
import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';
const labels: Record<string, string> = { nume: 'Denumire', format: 'Format', cantitate: 'Cantitate', pret_unitate: 'Preț unitar', status: 'Status', furnizor: 'Furnizor', observatii: 'Observații', cod_produs: 'Cod produs', link_achizitie: 'Linkuri', eta: 'Termen', sursa_articol: 'Articol sursă', __row__: 'Rând șters sau modificat' };
function display(value: unknown): string {
  if (value === undefined) return 'Eliminat / necompletat';
  if (Array.isArray(value)) return value.join('\n') || 'Necompletat';
  if (value && typeof value === 'object') { const row = value as AprovRow; return `${row.nume} · ${row.format || ''} · ${row.cantitate ?? ''}`; }
  return String(value) || 'Necompletat';
}
export default function AprovizionareConflictDialog({ conflict, onApply, onClose }: { conflict: ProcurementConflictData; onApply: (rows: AprovRow[]) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), [choices, setChoices] = useState<Record<string, 'local' | 'remote'>>({});
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  const merged = mergeProcurementRows(conflict.base, conflict.local, conflict.remote, choices);
  return createPortal(<dialog ref={dialog} aria-label="Compară modificările de aprovizionare" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()} className="m-auto w-[min(96vw,900px)] max-h-[90dvh] overflow-hidden rounded-xl border bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/40">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3"><div><h2 className="text-sm font-bold">Un coleg a modificat lista de materiale</h2><p className="mt-1 text-xs text-slate-600">Nimic nu a fost suprascris. Modificările independente se combină; pentru cele incompatibile, alege ce păstrezi.</p></div><button type="button" onClick={onClose} className="text-xs underline">Închide</button></header>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4">
        {merged.conflicts.length === 0 && <p className="rounded border border-green-200 bg-green-50 p-2 text-xs text-green-800">Modificările voastre sunt compatibile. Lista propusă le păstrează pe ambele.</p>}
        {merged.conflicts.map(item => <fieldset key={item.key} className="rounded-lg border p-2"><legend className="max-w-full px-1 text-xs font-semibold">{item.name} · {labels[item.field] || item.field}</legend><p className="mb-1 whitespace-pre-wrap break-words text-[12px] text-slate-500">Inițial: {display(item.base)}</p><div className="grid gap-2 sm:grid-cols-2">{(['local', 'remote'] as const).map(source => <label key={source} className={`flex cursor-pointer items-start gap-2 rounded border p-2 text-xs ${choices[item.key] === source ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}><input type="radio" name={item.key} value={source} checked={choices[item.key] === source} onChange={() => setChoices(old => ({ ...old, [item.key]: source }))}/><span className="min-w-0"><strong>{source === 'local' ? 'Varianta mea' : 'Varianta salvată de coleg'}</strong><span className="mt-1 block whitespace-pre-wrap break-words">{display(item[source])}</span></span></label>)}</div></fieldset>)}
        <details open={merged.conflicts.length === 0} className="rounded border p-2"><summary className="cursor-pointer text-xs font-semibold">Previzualizare listă combinată ({merged.rows.length} materiale){merged.unresolved ? ' — finalizează alegerile de mai sus' : ''}</summary><div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b"><th className="p-1">Material</th><th className="p-1">Format</th><th className="p-1">Cantitate</th><th className="p-1">Status</th></tr></thead><tbody>{merged.rows.map(row => <tr key={row.id} className="border-b"><td className="p-1">{row.nume}</td><td className="p-1">{row.format}</td><td className="p-1">{row.cantitate}</td><td className="p-1">{row.status}</td></tr>)}</tbody></table></div></details>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-3"><span className="text-[12px] text-slate-500">{merged.unresolved ? `${merged.unresolved} alegeri necesare` : 'Aplică lista, verifică formularul, apoi salvează.'}</span><button type="button" disabled={!!merged.unresolved} onClick={() => onApply(merged.rows)} className="rounded bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Aplică lista combinată în formular</button></footer>
    </div>
  </dialog>, document.body);
}
