"use client";

import { useState, useSyncExternalStore } from 'react';
import { Check, Pencil, X } from 'lucide-react';

const TITLE_EVENT = 'calendar-machine-bar-title';
const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener(TITLE_EVENT, callback);
  return () => { window.removeEventListener('storage', callback); window.removeEventListener(TITLE_EVENT, callback); };
};

/** Titlul unui rând, așa cum l-a scris utilizatorul. */
export const titluBara = (storageKey: string) => { try { return localStorage.getItem(storageKey)?.trim().slice(0, 60) || 'Departamente'; } catch { return 'Departamente'; } };

export default function MachineBarTitle({ storageKey, defaultTitle = 'Departamente' }: { storageKey: string; defaultTitle?: string }) {
  const title = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(storageKey)?.trim().slice(0, 60) || defaultTitle; } catch { return defaultTitle; }
  }, () => defaultTitle);
  const [draft, setDraft] = useState(''), [editing, setEditing] = useState(false), [error, setError] = useState('');
  const save = () => {
    try {
      const value = draft.trim();
      if (value) localStorage.setItem(storageKey, value); else localStorage.removeItem(storageKey);
      window.dispatchEvent(new Event(TITLE_EVENT)); setEditing(false); setError('');
    } catch { setError('Titlul nu a putut fi memorat în browser.'); }
  };
  return <div className="flex min-w-0 shrink-0 flex-col gap-1 sm:max-w-44">
    {editing ? <form className="flex min-w-0 items-center gap-1" onSubmit={event => { event.preventDefault(); save(); }}>
      <input autoFocus aria-label="Titlul barei de departamente" maxLength={60} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); setEditing(false); } }} className="w-24 min-w-0 rounded border border-indigo-200 bg-white px-1.5 py-1 text-xs"/>
      <button type="submit" aria-label="Salvează titlul barei" className="rounded p-1 text-indigo-700"><Check size={13}/></button>
      <button type="button" aria-label="Anulează redenumirea barei" onClick={() => setEditing(false)} className="rounded p-1 text-slate-500"><X size={13}/></button>
    </form> : <button type="button" title="Redenumește bara de departamente" aria-label={`Redenumește bara: ${title}`} onClick={() => { setDraft(title); setError(''); setEditing(true); }} className="group inline-flex min-w-0 items-center gap-1 text-left text-[13px] text-slate-500 hover:text-slate-900">
      <span className="break-words">{title}</span><Pencil size={11} className="shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"/>
    </button>}
    {error && <span role="alert" className="max-w-40 text-[11px] text-red-700">{error}</span>}
  </div>;
}
