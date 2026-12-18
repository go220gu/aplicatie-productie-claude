"use client";
import Link from 'next/link';
import { useState } from 'react';
import Sidebar from '@/components/Sidebar';
import { APP_FEATURES, appFeatureEnabled, type AppFeatureSnapshot } from '@/lib/appFeatures';
import { requestAppFeatures, useAppFeatures } from '@/context/AppFeaturesProvider';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import QuickProgressPermissions from '@/components/QuickProgressPermissions';

export default function FeaturesPage() {
  const { snapshot, loaded, error, refresh, accept } = useAppFeatures();
  return <div className="min-h-screen bg-slate-50"><Sidebar /><main className="mx-auto max-w-5xl space-y-4 px-4 pb-12 pt-20 sm:px-8">
    <div><h1 className="text-2xl font-bold text-slate-900">Funcții și automatizări</h1><p className="mt-1 text-sm text-slate-600">Configurare globală pentru toată firma. Oprirea unei funcții păstrează datele, istoricul și personalizările utilizatorilor.</p></div>
    <Link href="/admin/customization" className="inline-block text-sm text-indigo-700 underline">Personalizarea meniului și a scurtăturilor per utilizator →</Link>
    {error && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} <button type="button" onClick={() => void refresh()} className="underline">Reîncarcă</button></p>}
    {!loaded ? <p role="status">Se încarcă setările…</p> : !snapshot.canManage ? <p role="alert">Ai nevoie de drept de administrare pentru a modifica aceste setări.</p> : <FeaturesForm snapshot={snapshot} blocked={!!error} onSaved={accept} />}
    {loaded && snapshot.canManage && <QuickProgressPermissions/>}
  </main></div>;
}
function FeaturesForm({ snapshot, blocked, onSaved }: { snapshot: AppFeatureSnapshot; blocked: boolean; onSaved: (snapshot: AppFeatureSnapshot) => void }) {
  const [base, setBase] = useState(snapshot), [draft, setDraft] = useState(snapshot.flags);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''), [query, setQuery] = useState('');
  const dirty = JSON.stringify(base.flags) !== JSON.stringify(draft), stale = snapshot.revision !== base.revision;
  useUnsavedChanges(() => busy || dirty);
  const reload = () => { if (!dirty || window.confirm('Renunți la modificările nesalvate și încarci setările actuale?')) { setBase(snapshot); setDraft(snapshot.flags); setError(''); setMessage(''); } };
  const save = async () => {
    const disabled = APP_FEATURES.filter(feature => appFeatureEnabled(base.flags, feature.id) && !appFeatureEnabled(draft, feature.id));
    if (disabled.length && !window.confirm(`Dezactivezi pentru toată firma: ${disabled.map(feature => feature.label).join(', ')}? Datele salvate se păstrează.`)) return;
    setBusy(true); setError(''); setMessage('');
    try { const saved = await requestAppFeatures({ flags: draft, revision: base.revision }); setBase(saved); setDraft(saved.flags); onSaved(saved); setMessage('Setările au fost salvate pentru toată firma. Celelalte ferestre se actualizează la revenire sau în cel mult 30 de secunde.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Salvarea nu a reușit.'); }
    finally { setBusy(false); }
  };
  const groups = [...new Set(APP_FEATURES.map(feature => feature.group))];
  return <>
    {stale && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Setările au fost modificate în altă fereastră. Modificările tale sunt păstrate. <button type="button" disabled={busy} onClick={reload} className="underline">Încarcă versiunea actuală</button></p>}
    <input aria-label="Caută funcții" type="search" placeholder="Caută o funcție…" value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded-lg border bg-white px-3 py-2 text-sm" />
    <fieldset disabled={busy || blocked} className="min-w-0 space-y-3 disabled:opacity-60">{groups.map(group => {
      const features = APP_FEATURES.filter(feature => feature.group === group && `${feature.label} ${feature.description}`.toLocaleLowerCase('ro').includes(query.toLocaleLowerCase('ro')));
      if (!features.length) return null;
      return <section key={group} className="overflow-hidden rounded-xl border bg-white"><h2 className="border-b bg-slate-50 px-4 py-2 text-sm font-bold text-slate-800">{group}</h2><div className="divide-y">{features.map(feature => {
        const missing = 'requires' in feature ? feature.requires.filter(parent => !appFeatureEnabled(draft, parent)) : [];
        return <label key={feature.id} className="flex cursor-pointer items-start gap-3 px-4 py-3"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-indigo-600" checked={draft[feature.id]} onChange={event => { setDraft(previous => ({ ...previous, [feature.id]: event.target.checked })); setMessage(''); }} /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{feature.label}</span><span className="block text-xs text-slate-500">{feature.description}</span>{missing.length > 0 && <span className="mt-1 block text-xs text-amber-700">Suspendată până la activarea: {missing.map(id => APP_FEATURES.find(item => item.id === id)!.label).join(', ')}. Alegerea ta rămâne memorată.</span>}</span><span className={`text-[10px] font-semibold ${appFeatureEnabled(draft, feature.id) ? 'text-emerald-700' : 'text-slate-400'}`}>{appFeatureEnabled(draft, feature.id) ? 'Activă' : 'Oprită'}</span></label>;
      })}</div></section>;
    })}</fieldset>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
    <div className="sticky bottom-0 flex flex-wrap items-center gap-2 rounded-xl border bg-white/95 p-3 shadow-sm"><button type="button" disabled={busy || blocked || !dirty || stale} onClick={() => void save()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Salvează pentru toată firma'}</button><button type="button" disabled={busy} onClick={reload} className="rounded-lg border px-3 py-2 text-sm">Renunță la modificări</button><span className="text-xs text-slate-500">{dirty ? 'Modificări nesalvate' : 'Fără modificări nesalvate'}</span></div>
    <p className="text-xs text-slate-500">Permisiunile, verificările stocului și protecția salvărilor rămân obligatorii. Aspectul vizual actual și formularele compacte se păstrează. Funcțiile noi vor fi adăugate în acest catalog.</p>
  </>;
}
