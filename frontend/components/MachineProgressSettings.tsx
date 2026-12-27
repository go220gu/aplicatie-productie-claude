"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { workflowRequest } from '@/lib/workflowClient';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { signalMilestones } from '@/hooks/useOperationMilestones';
import type { MilestoneCatalog, ProgressMilestone } from '@/lib/progressMilestones';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<MilestoneCatalog | null>(null), [selected, setSelected] = useState(''), [points, setPoints] = useState<ProgressMilestone[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const profile = catalog?.profiles.find(profile => profile.machineId === selected);
  const dirty = !!profile && JSON.stringify(points) !== JSON.stringify(profile.points);
  useUnsavedChanges(() => dirty || busy);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let canceled = false;
    workflowRequest<MilestoneCatalog>({ action: 'milestonesCatalog' }).then(data => { if (!canceled) { setCatalog(data); setSelected(data.profiles[0]?.machineId || ''); setPoints(data.profiles[0]?.points || []); setError(''); } }).catch(error => { if (!canceled) setError(error.message); });
    return () => { canceled = true; };
  }, [attempt]);
  const close = () => { if (!busy && (!dirty || window.confirm('Renunți la modificările nesalvate ale reperelor?'))) onClose(); };
  const save = async () => {
    if (!profile || busy) return;
    setBusy(true); setError('');
    try {
      const next = await workflowRequest<MilestoneCatalog>({ action: 'milestonesSave', machineId: selected, revision: profile.revision, points });
      setCatalog(next); setPoints(next.profiles.find(profile => profile.machineId === selected)?.points || []); signalMilestones();
    } catch (error) { setError(error instanceof Error ? error.message : 'Salvarea a eșuat.'); }
    finally { setBusy(false); }
  };
  return createPortal(<dialog ref={dialog} aria-label="Repere de progres pe departament" onCancel={event => { event.preventDefault(); close(); }} className="m-auto max-h-[90dvh] w-[min(95vw,650px)] overflow-auto rounded-xl border bg-white p-4 text-sm shadow-2xl backdrop:bg-slate-950/40">
    <header className="mb-3 flex justify-between gap-2"><h2 className="font-bold">Repere de progres pe departament</h2><button type="button" disabled={busy} onClick={close} aria-label="Închide reperele">×</button></header>
    <p className="mb-3 text-xs text-slate-500">Maximum 12 repere. Textele apar în tooltip. Operațiile existente păstrează definiția folosită; poți prelua explicit reperele actuale cu ↻ de lângă bara operației.</p>
    {error && <p role="alert" className="mb-2 text-xs text-red-700">{error}<button type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm('Reîncarci și renunți la modificările nesalvate?')) setAttempt(value => value + 1); }} className="ml-2 underline">Reîncarcă</button></p>}
    {!catalog && !error && <p>Se încarcă…</p>}
    {catalog && <>
      <label className="block text-xs font-semibold">Departament<select aria-label="Departament pentru repere" value={selected} disabled={busy} onChange={event => { if (dirty && !window.confirm('Renunți la modificările nesalvate?')) return; setSelected(event.target.value); setPoints(catalog.profiles.find(profile => profile.machineId === event.target.value)?.points || []); setError(''); }} className="my-2 w-full rounded border bg-white p-2">{catalog.profiles.map(profile => <option key={profile.machineId} value={profile.machineId}>{profile.name}</option>)}</select></label>
      {!catalog.profiles.length && <p className="text-xs text-slate-500">Definește întâi departamentele în administrare.</p>}
      <fieldset disabled={busy || !catalog.canManage} className="space-y-2">
        {points.map((point, index) => <div key={point.id} className="flex items-center gap-2"><input type="number" min={0} max={100} step={1} aria-label={`Procent reper ${index + 1}`} value={point.percent} onChange={event => setPoints(old => old.map(item => item.id === point.id ? { ...item, percent: Number(event.target.value) } : item))} className="w-16 rounded border p-1.5 text-right"/><span className="text-xs">%</span><input aria-label={`Text reper ${index + 1}`} maxLength={64} value={point.label} onChange={event => setPoints(old => old.map(item => item.id === point.id ? { ...item, label: event.target.value } : item))} className="min-w-0 flex-1 rounded border p-1.5"/><button type="button" aria-label={`Șterge reper ${index + 1}`} onClick={() => setPoints(old => old.filter(item => item.id !== point.id))} className="rounded border px-2 py-1 text-red-600">×</button></div>)}
        <button type="button" disabled={!profile || points.length >= 12} onClick={() => setPoints(old => [...old, { id: crypto.randomUUID().replaceAll('-', '').slice(0, 15), percent: Array.from({ length: 101 }, (_, index) => index).find(value => !old.some(point => point.percent === value)) || 0, label: 'Reper nou' }])} className="rounded border px-2 py-1 text-xs">+ Reper</button>
      </fieldset>
      <footer className="mt-4 flex justify-end gap-2"><button type="button" disabled={busy} onClick={close} className="rounded border px-3 py-1.5">Închide</button>{catalog.canManage && <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="rounded bg-indigo-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Salvează reperele'}</button>}</footer>
    </>}
  </dialog>, document.body);
}
export default function MachineProgressSettings() {
  const enabled = useAppFeature('progressMilestones'), [open, setOpen] = useState(false);
  if (!enabled) return null;
  return <><button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700">Repere de progres</button>{open && <SettingsDialog onClose={() => setOpen(false)}/>}</>;
}
