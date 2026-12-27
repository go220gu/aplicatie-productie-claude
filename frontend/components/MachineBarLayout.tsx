"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import type { MachineTag } from '@/lib/machineCalendar';

const EVENT = 'calendar-machine-bar-rows';
const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback); window.addEventListener(EVENT, callback);
  return () => { window.removeEventListener('storage', callback); window.removeEventListener(EVENT, callback); };
};
const empty = () => '';
type Rows = Record<string, 1 | 2>;

export function useMachineBarCompact(storageKey: string) {
  const raw = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(storageKey) || ''; } catch { return ''; } }, empty);
  return { compact: raw !== 'standard', toggleCompact: () => { localStorage.setItem(storageKey, raw === 'standard' ? 'compact' : 'standard'); window.dispatchEvent(new Event(EVENT)); } };
}

export function useMachineBarRows(storageKey: string, selectedIds: string[], onSelect: (ids: string[]) => void) {
  const raw = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(storageKey) || ''; } catch { return ''; } }, empty);
  let saved: Rows | null = null;
  try { const value = JSON.parse(raw); if (value?.version === 1 && value.rows && typeof value.rows === 'object') saved = value.rows; } catch { /* Preserve the previous automatic layout until first customization. */ }
  const rowFor = (id: string): 1 | 2 => saved ? saved[id] === 2 ? 2 : 1 : selectedIds.length > 6 && selectedIds.indexOf(id) >= Math.ceil(selectedIds.length / 2) ? 2 : 1;
  const setRow = (id: string, row: 0 | 1 | 2) => {
    const rows: Rows = { ...saved, ...Object.fromEntries(selectedIds.map(key => [key, rowFor(key)])) };
    if (row) rows[id] = row; else delete rows[id];
    // Persist before changing selection, so an added machine never flashes on the wrong row.
    localStorage.setItem(storageKey, JSON.stringify({ version: 1, rows }));
    window.dispatchEvent(new Event(EVENT));
    if (!row) onSelect(selectedIds.filter(key => key !== id));
    else if (!selectedIds.includes(id)) onSelect([...selectedIds, id]);
  };
  return { rowFor, setRow };
}

export function MachineBarSettings({ machines, selectedIds, rowFor, onChange, onClose, busy, initialRow }: {
  machines: MachineTag[]; selectedIds: string[]; rowFor: (id: string) => 1 | 2;
  onChange: (id: string, row: 0 | 1 | 2) => void; onClose: () => void; busy: boolean; initialRow: 1 | 2;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState(''), [error, setError] = useState('');
  useEffect(() => { const current = dialog.current; current?.showModal(); return () => current?.close(); }, []);
  const change = (id: string, row: 0 | 1 | 2) => { try { onChange(id, row); setError(''); } catch { setError('Configurația nu a putut fi memorată în browser.'); } };
  const visible = machines.filter(machine => machine.nume.toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro')));
  return <dialog ref={dialog} aria-label="Departamente și rânduri" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={event => event.stopPropagation()} className="m-auto w-[min(95vw,520px)] max-h-[85dvh] overflow-y-auto rounded-xl border bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
    <div className="sticky top-0 z-10 space-y-2 border-b bg-white p-3">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">Departamente și rânduri</h2><button type="button" aria-label="Închide configurarea rândurilor" onClick={onClose} className="rounded border p-1"><X size={16}/></button></div>
      <p className="text-xs text-slate-500">Alege ce apare pe fiecare rând. Modificările se memorează imediat.</p>
      <input autoFocus aria-label="Caută departament în configurarea barei" placeholder="Caută un departament sau proces…" value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded border px-2 py-1.5 text-sm"/>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
    <div className="space-y-1 p-3">{visible.map(machine => {
      const selected = selectedIds.includes(machine.id);
      return <div key={machine.id} className="flex items-center gap-2 rounded border border-slate-100 px-2 py-1.5">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: machine.culoare || '#6366f1' }}/><span className="min-w-0 flex-1 break-words text-xs font-semibold">{machine.nume}</span>
        <select aria-label={`Rând pentru ${machine.nume}`} disabled={busy} value={selected ? rowFor(machine.id) : 0} onChange={event => change(machine.id, Number(event.target.value) as 0 | 1 | 2)} className="shrink-0 rounded border bg-white px-1.5 py-1 text-xs"><option value={0}>Ascuns</option><option value={1}>Rândul 1</option><option value={2}>Rândul 2</option></select>
        {!selected && <button type="button" disabled={busy} aria-label={`Adaugă ${machine.nume} pe rândul ${initialRow}`} onClick={() => change(machine.id, initialRow)} className="rounded border border-indigo-200 px-2 py-1 text-xs text-indigo-700">+</button>}
      </div>;
    })}{!visible.length && <p className="py-4 text-center text-xs text-slate-500">Niciun departament găsit.</p>}</div>
  </dialog>;
}
