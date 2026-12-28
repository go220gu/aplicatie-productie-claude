"use client";

import { useState, useSyncExternalStore } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Alegere, Avertizare, Buton, Dialog, Intrare } from '@/components/ui/Baza';
import type { MachineTag } from '@/lib/machineCalendar';

const EVENT = 'calendar-machine-bar-rows';
const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback); window.addEventListener(EVENT, callback);
  return () => { window.removeEventListener('storage', callback); window.removeEventListener(EVENT, callback); };
};
const empty = () => '';
type Rows = Record<string, number>;
export const MAX_RANDURI = 6;

export function useMachineBarCompact(storageKey: string) {
  const raw = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(storageKey) || ''; } catch { return ''; } }, empty);
  return { compact: raw !== 'standard', toggleCompact: () => { localStorage.setItem(storageKey, raw === 'standard' ? 'compact' : 'standard'); window.dispatchEvent(new Event(EVENT)); } };
}

export function useMachineBarRows(storageKey: string, selectedIds: string[], onSelect: (ids: string[]) => void) {
  const raw = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(storageKey) || ''; } catch { return ''; } }, empty);
  let saved: Rows | null = null, cate = 2;
  try { const value = JSON.parse(raw); if (value?.version === 1 && value.rows && typeof value.rows === 'object') saved = value.rows; if (Number.isInteger(value?.cate)) cate = Math.min(MAX_RANDURI, Math.max(1, value.cate)); } catch { /* Preserve the previous automatic layout until first customization. */ }
  // Un departament rămas pe un rând scos trece pe ultimul rând care există.
  const rowFor = (id: string): number => Math.min(cate, saved ? Number.isInteger(saved[id]) && saved[id] > 0 ? saved[id] : 1 : selectedIds.length > 6 && selectedIds.indexOf(id) >= Math.ceil(selectedIds.length / 2) ? 2 : 1);
  const salveaza = (rows: Rows, numar: number) => { localStorage.setItem(storageKey, JSON.stringify({ version: 1, rows, cate: numar })); window.dispatchEvent(new Event(EVENT)); };
  const acum = (): Rows => ({ ...saved, ...Object.fromEntries(selectedIds.map(key => [key, rowFor(key)])) });
  const setRow = (id: string, row: number) => {
    const rows = acum();
    if (row) rows[id] = row; else delete rows[id];
    // Persist before changing selection, so an added machine never flashes on the wrong row.
    salveaza(rows, cate);
    if (!row) onSelect(selectedIds.filter(key => key !== id));
    else if (!selectedIds.includes(id)) onSelect([...selectedIds, id]);
  };
  const setCate = (numar: number) => { const n = Math.min(MAX_RANDURI, Math.max(1, numar)); salveaza(Object.fromEntries(Object.entries(acum()).map(([id, r]) => [id, Math.min(n, r)])), n); };
  return { rowFor, setRow, cate, setCate };
}

export function MachineBarSettings({ machines, selectedIds, rowFor, onChange, cate, onCate, titlu, onClose, busy }: {
  machines: MachineTag[]; selectedIds: string[]; rowFor: (id: string) => number; cate: number; onCate: (cate: number) => void; titlu: (row: number) => string;
  onChange: (id: string, row: number) => void; onClose: () => void; busy: boolean;
}) {
  const [query, setQuery] = useState(''), [error, setError] = useState('');
  const incearca = (f: () => void) => { try { f(); setError(''); } catch { setError('Configurația nu a putut fi memorată în browser.'); } };
  const visible = machines.filter(machine => machine.nume.toLocaleLowerCase('ro').includes(query.trim().toLocaleLowerCase('ro'))), randuri = Array.from({ length: cate }, (_, i) => i + 1);
  return <Dialog titlu="Rândurile de departamente" descriere="Alege câte rânduri are bara și ce apare pe fiecare. Se salvează imediat, pe acest calculator." onInchide={onClose} actiuni={<Buton fel="principal" onClick={onClose}>Gata</Buton>}>
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"><span className="text-sm font-medium text-slate-800">Rânduri în bară</span><span className="flex items-center gap-1">
      <button type="button" aria-label="Scoate un rând" title="Scoate ultimul rând" disabled={busy || cate <= 1} onClick={() => incearca(() => onCate(cate - 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Minus size={16}/></button>
      <strong aria-live="polite" className="w-8 text-center text-sm tabular-nums">{cate}</strong>
      <button type="button" aria-label="Adaugă un rând" title="Adaugă un rând" disabled={busy || cate >= MAX_RANDURI} onClick={() => incearca(() => onCate(cate + 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Plus size={16}/></button></span></div>
    <Intrare type="search" aria-label="Caută departament în configurarea barei" placeholder="Caută un departament" value={query} onChange={event => setQuery(event.target.value)}/>
    {error && <Avertizare ton="red">{error}</Avertizare>}
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">{visible.map(machine => <li key={machine.id} className="flex items-center gap-3 px-3 py-2">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: machine.culoare || '#6366f1' }}/><span className="min-w-0 flex-1 break-words text-sm text-slate-800">{machine.nume}</span>
      <Alegere aria-label={`Rând pentru ${machine.nume}`} disabled={busy} value={selectedIds.includes(machine.id) ? rowFor(machine.id) : 0} onChange={event => incearca(() => onChange(machine.id, Number(event.target.value)))} className="!w-52 shrink-0"><option value={0}>Ascuns</option>{randuri.map(r => <option key={r} value={r}>{`Rândul ${r}${titlu(r) === 'Departamente' ? '' : ` · ${titlu(r)}`}`}</option>)}</Alegere>
    </li>)}{!visible.length && <li className="px-3 py-4 text-center text-sm text-slate-500">Niciun departament găsit.</li>}</ul>
  </Dialog>;
}
