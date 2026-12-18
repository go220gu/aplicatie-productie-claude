"use client";
import { useState } from 'react';
import { createPortal } from 'react-dom';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';

export default function ProcurementNotesDialog({ title, initialValue, onClose, onApply, immediate = false }: { title: string; initialValue: string; onClose: () => void; onApply: (value: string) => void | Promise<void>; immediate?: boolean }) {
  const [text, setText] = useState(initialValue);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const apply = async () => { if (busy) return; setBusy(true); setError(''); try { await onApply(text); } catch (error) { setError(error instanceof Error ? error.message : 'Salvarea nu a reușit. Reîncearcă.'); } finally { setBusy(false); } };
  useUnsavedChanges(() => busy || text !== initialValue);
  const close = () => { if (!busy && (text === initialValue || confirm('Renunți la observațiile neaplicate?'))) onClose(); };
  return createPortal(<div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/40 p-3 backdrop-blur-sm" onClick={close}>
    <form role="dialog" aria-modal="true" aria-label={`Observații: ${title}`} className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl" onClick={event => event.stopPropagation()} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); close(); } if (event.key === 'Enter' && event.ctrlKey) { event.preventDefault(); void apply(); } }} onSubmit={event => { event.preventDefault(); void apply(); }}>
      <header className="flex items-center justify-between border-b bg-slate-50 px-4 py-3"><h3 className="min-w-0 text-sm font-bold text-slate-800">Observații — {title}</h3><button type="button" aria-label="Închide observațiile" onClick={close} className="px-2">×</button></header>
      <div className="p-4"><textarea data-ui-type="procurementNotes" autoFocus disabled={busy} aria-label={immediate ? 'Observații comandă aprovizionare' : 'Observații material aprovizionare'} rows={7} maxLength={10000} value={text} onChange={event => setText(event.target.value)} className="w-full resize-y rounded-md border border-slate-300 p-2 text-sm outline-none focus:border-indigo-500" placeholder="Detalii pentru aprovizionare…" /><p data-ui-type="procurementNotes" className="mt-1 text-xs text-slate-500">{immediate ? 'Enter: rând nou · Ctrl+Enter: salvează observațiile comenzii.' : 'Enter: rând nou · Ctrl+Enter: aplică. Se păstrează la salvarea necesarului.'}</p>{error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</div>
      <footer className="flex justify-end gap-2 border-t p-3"><button type="button" disabled={busy} onClick={close} className="rounded-md border px-3 py-1.5 text-sm">Anulează</button><button type="submit" disabled={busy} className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Se salvează…' : immediate ? 'Salvează observațiile' : 'Aplică observațiile'}</button></footer>
    </form>
  </div>, document.body);
}
