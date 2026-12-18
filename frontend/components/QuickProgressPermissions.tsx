"use client";
import { useEffect, useState } from 'react';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import type { QuickProgressAccess } from '@/lib/calendarQuickProgress';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { signalQuickAccess } from '@/lib/runtimeUiSettings';

export default function QuickProgressPermissions() {
  const [access, setAccess] = useState<QuickProgressAccess | null>(null), [selected, setSelected] = useState<string[]>([]), [query, setQuery] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0);
  const dirty = !!access && JSON.stringify([...selected].sort()) !== JSON.stringify([...(access.userIds || [])].sort());
  useUnsavedChanges(() => busy || dirty);
  useEffect(() => { const controller = new AbortController(); workflowRequest<QuickProgressAccess>({ action: 'quickAccess', includeUsers: true }, controller.signal).then(value => { if (!controller.signal.aborted) { setAccess(value); setSelected(value.userIds || []); setError(''); } }).catch(error => { if (!controller.signal.aborted) setError(error.message); }); return () => controller.abort(); }, [attempt]);
  const save = async () => {
    if (!access || busy) return; setBusy(true); setError(''); setNotice('');
    try { const result = await workflowRequest<QuickProgressAccess>({ action: 'saveQuickAccess', revision: access.revision, userIds: selected }); setAccess(result); setSelected(result.userIds || []); signalQuickAccess(); signalWorkflow(); setNotice('Drepturile au fost salvate. Administratorii au acces implicit.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Salvarea a eșuat.'); } finally { setBusy(false); }
  };
  return <section className="space-y-3 rounded-xl border bg-white p-4" aria-label="Ajustare rapidă progres din calendar"><h2 className="text-sm font-bold text-slate-900">Ctrl + click: ajustare rapidă a progresului</h2><p className="text-xs text-slate-500">Administratorii au acces implicit. Bifează colegii care pot modifica progresul și culorile DUMMY din ceasurile calendarului. Funcția urmează activarea „Controlul operațiilor din calendar”.</p>
    {access?.canManage && <><input aria-label="Caută utilizator pentru Ctrl click" placeholder="Caută un coleg…" value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded border px-2 py-1.5 text-sm"/><div className="grid max-h-72 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">{access.users?.filter(user => user.name.toLocaleLowerCase('ro').includes(query.toLocaleLowerCase('ro'))).map(user => <label key={user.id} className="flex items-center gap-2 rounded border border-slate-100 p-2 text-xs"><input type="checkbox" disabled={busy || user.admin} checked={user.admin || selected.includes(user.id)} onChange={event => setSelected(old => event.target.checked ? [...old, user.id] : old.filter(id => id !== user.id))}/><span>{user.name}{user.admin && <span className="ml-1 text-slate-400">· admin, implicit</span>}</span></label>)}</div><button type="button" disabled={busy || !dirty} onClick={() => void save()} className="rounded bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Salvează drepturile Ctrl + click'}</button></>}
    {!access && !error && <p className="text-xs text-slate-500">Se încarcă utilizatorii…</p>}{error && <p role="alert" className="text-xs text-red-700">{error} <button type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm('Reîncarci și renunți la selecția nesalvată?')) setAttempt(value => value + 1); }} className="underline">Reîncarcă</button></p>}{notice && <p role="status" className="text-xs text-emerald-700">{notice}</p>}
  </section>;
}
