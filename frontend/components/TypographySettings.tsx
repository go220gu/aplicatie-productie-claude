"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUiTypography, requestTypography } from '@/context/UiTypographyProvider';
import { TYPOGRAPHY_ROLES, normalizeTypography, mergeTypography, typographyPreset, type TypographyRole, type TypographySnapshot, type TypographySettings } from '@/lib/uiTypography';
import TypographyPreview from '@/components/TypographyPreview';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';

function TypographyDialog({ onClose, selection, onSelection }: { onClose: () => void; selection: string; onSelection: (value: string) => void }) {
  const { user } = useAuth();
  const target = useMemo(() => selection === 'global' ? { scope: 'global' as const } : { scope: 'user' as const, userId: selection.slice(5) }, [selection]);
  const personal = target.scope === 'user';
  const [personalEnabled, setPersonalEnabled] = useState(false);
  const context = useUiTypography(), dialog = useRef<HTMLDialogElement>(null), lock = useRef(false);
  const [saved, setSaved] = useState<TypographySnapshot | null>(null), [draft, setDraft] = useState<TypographySettings>(normalizeTypography());
  const [selected, setSelected] = useState<TypographyRole>('calendarClient'), [error, setError] = useState(''), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0), [message, setMessage] = useState('');
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop'), [sidebar, setSidebar] = useState(true), [zoom, setZoom] = useState(100);
  const enabled = useAppFeature('uiTypography'), role = TYPOGRAPHY_ROLES.find(role => role.id === selected)!, value = draft[selected];
  const inheritedSize = personal ? saved?.inheritedSettings?.[selected].size : null;
  const dirty = !!saved && (JSON.stringify(saved.settings) !== JSON.stringify(draft) || personal && personalEnabled !== !!saved.personalEnabled);
  const normalized = normalizeTypography(draft), valid = JSON.stringify(normalized) === JSON.stringify(draft);
  useUnsavedChanges(() => dirty || lock.current);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let canceled = false;
    requestTypography(undefined, undefined, target).then(snapshot => { if (!canceled) { setPersonalEnabled(!!snapshot.personalEnabled); setSaved(snapshot); setDraft(snapshot.settings); setError(''); } }).catch(error => { if (!canceled) setError(error.message); });
    return () => { canceled = true; };
  }, [attempt, target]);
  const close = () => { if (!lock.current && (!dirty || window.confirm('Renunți la modificările de aspect nesalvate?'))) onClose(); };
  const update = (patch: Partial<typeof value>) => { setDraft(old => ({ ...old, [selected]: { ...old[selected], ...patch } })); setMessage(''); };
  const save = async () => {
    if (!saved?.canManage || !dirty || !valid || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try { const next = await requestTypography({ settings: draft, revision: saved.revision, ...target, ...(personal ? { personalEnabled } : {}) }); setSaved({ ...next, users: saved.users }); setDraft(next.settings); context.accept(); setMessage(personal ? 'Aspectul utilizatorului a fost salvat.' : 'Aspectul firmei a fost salvat. Utilizatorii cu aspect personalizat își păstrează setările.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Salvarea a eșuat. Modificările sunt păstrate.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return createPortal(<dialog ref={dialog} aria-label="Aspect și texte" onCancel={event => { event.preventDefault(); close(); }} className="m-auto max-h-[94dvh] w-[min(96vw,1200px)] overflow-hidden rounded-xl border bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
    <div className="flex max-h-[94dvh] flex-col">
      <header className="flex items-start justify-between gap-2 border-b px-4 py-3"><div><h2 className="font-bold">Aspect și texte</h2><p className="text-xs text-slate-500">{personal ? 'Aspect individual, salvat pe cont și disponibil pe toate dispozitivele.' : 'Aspect pentru firmă; doar proprietățile personalizate explicit pe cont au prioritate.'} Modificările se aplică după salvare.</p></div><button type="button" disabled={busy} onClick={close} aria-label="Închide aspectul textelor" className="px-2">×</button></header>
      <div className="flex flex-wrap items-center gap-3 border-b px-3 py-2 text-xs">
        <label className="flex items-center gap-2 font-semibold">Salvează pentru<select aria-label="Destinația aspectului" disabled={busy || !saved} value={selection} onChange={event => { if (!dirty || window.confirm('Renunți la modificările nesalvate pentru a schimba utilizatorul?')) onSelection(event.target.value); }} className="max-w-[60vw] rounded border bg-white p-1.5">
          <option value="global">Toată firma — aspect implicit</option><option value={`user:${user?.id}`}>Contul meu</option>
          {saved?.users?.filter(person => person.id !== user?.id).map(person => <option key={person.id} value={`user:${person.id}`}>{person.name}</option>)}
        </select></label>
        {personal && <label className="flex items-center gap-1.5"><input type="checkbox" aria-label="Aspect personalizat pentru utilizator" checked={personalEnabled} disabled={busy || !saved?.canManage} onChange={event => setPersonalEnabled(event.target.checked)}/> Aspect personalizat pentru acest utilizator</label>}
        {personal && !personalEnabled && <span className="text-slate-500">Se folosește aspectul firmei. Bifează pentru a personaliza.</span>}
      </div>
      <div className="flex flex-wrap gap-1 border-b bg-slate-50 px-3 py-2" role="tablist" aria-label="Zone de personalizat">{['Calendar', 'Ferestre calendar', 'Lista de comenzi', 'Mod operator', 'Aprovizionare', 'Magazie', 'Materiale comandate'].map(group => <button type="button" role="tab" aria-selected={role.group === group} key={group} onClick={() => setSelected(TYPOGRAPHY_ROLES.find(role => role.group === group)!.id)} className={`rounded border px-2 py-1 text-xs ${role.group === group ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'bg-white'}`}>{group}</button>)}</div>
      <div className="min-h-0 overflow-y-auto p-3">
        {error && <p role="alert" className="mb-2 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error} <button type="button" disabled={busy} className="underline" onClick={() => { if (!dirty || window.confirm('Reîncarci și renunți la modificările nesalvate?')) setAttempt(value => value + 1); }}>Reîncarcă aspectul</button></p>}
        {!enabled && <p className="mb-2 text-xs text-amber-700">Aplicarea fonturilor personalizate este oprită din Funcții și automatizări. Poți pregăti și salva configurația aici.</p>}
        {!saved && !error && <p className="mb-2 text-sm text-slate-500">Se încarcă aspectul firmei…</p>}
        <div className="grid min-w-0 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <fieldset disabled={busy || !saved?.canManage || personal && !personalEnabled} className="min-w-0 space-y-4 rounded-lg border bg-slate-50 p-3 disabled:opacity-60">
            <label className="block text-xs font-semibold">Element de text<select aria-label="Element de text" value={selected} onChange={event => setSelected(event.target.value as TypographyRole)} className="mt-1 w-full rounded border bg-white p-2 text-xs">{TYPOGRAPHY_ROLES.filter(item => item.group === role.group).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <div><label className="block text-xs font-semibold" htmlFor="typography-size">Dimensiune · {value.size === null ? `Implicit (${inheritedSize ?? role.size} px${personal ? ", de la firmă" : " în exemplu"})` : `${value.size} px`}</label><div className="mt-1 flex items-center gap-2"><input id="typography-size" aria-label="Dimensiune text" type="range" min={role.min} max={role.max} step={1} value={value.size ?? inheritedSize ?? role.size} onChange={event => update({ size: Number(event.target.value) })} className="min-w-0 flex-1"/><input aria-label="Dimensiune în pixeli" type="number" min={role.min} max={role.max} value={value.size ?? inheritedSize ?? role.size} onChange={event => update({ size: Number(event.target.value) })} className="w-14 rounded border bg-white p-1 text-xs"/></div><button type="button" onClick={() => update({ size: null })} className="mt-1 text-[11px] text-indigo-600 underline">{personal ? 'Moștenește dimensiunea firmei' : 'Dimensiune implicită'}</button></div>
            <label className="block text-xs font-semibold">Culoare<select aria-label="Mod culoare text" value={value.color === null ? 'auto' : 'custom'} onChange={event => update({ color: event.target.value === 'auto' ? null : '#172b45' })} className="mt-1 w-full rounded border bg-white p-2 text-xs"><option value="auto">{personal ? 'Moștenește culoarea firmei' : 'Automat / după status'}</option><option value="custom">Culoare personalizată</option></select></label>
            {value.color !== null && <div className="flex gap-2"><input type="color" aria-label="Culoare text" value={/^#[0-9a-f]{6}$/i.test(value.color) ? value.color : '#172b45'} onChange={event => update({ color: event.target.value })} className="h-8 w-10"/><input aria-label="Cod HEX text" maxLength={7} value={value.color} onChange={event => update({ color: event.target.value.toLowerCase() })} className="min-w-0 flex-1 rounded border bg-white px-2 text-xs font-mono"/></div>}
            <label className="block text-xs font-semibold">Grosime<select aria-label="Grosime text" value={value.weight ?? ''} onChange={event => update({ weight: event.target.value ? Number(event.target.value) : null })} className="mt-1 w-full rounded border bg-white p-2 text-xs"><option value="">{personal ? "Moștenește grosimea firmei" : "Implicită"}</option><option value="400">Normal</option><option value="500">Mediu</option><option value="600">Semibold</option><option value="700">Bold</option><option value="800">Extra bold</option></select></label>
            {!valid && <p role="alert" className="text-xs text-red-700">Verifică dimensiunea permisă și codurile de culoare (#RRGGBB).</p>}
            <button type="button" onClick={() => update({ size: null, color: null, weight: null })} className="text-xs text-indigo-600 underline">Resetează acest element</button>
            <div className="border-t pt-3"><p className="mb-1 text-[11px] font-semibold">Presetări pentru toate zonele</p><div className="flex flex-wrap gap-1">{([['compact', 'Compact'], ['balanced', 'Echilibrat'], ['readable', 'Lizibil']] as const).map(([preset, label]) => <button key={preset} type="button" onClick={() => { setDraft(typographyPreset(preset)); setMessage(''); }} className="rounded border bg-white px-2 py-1 text-xs">{label}</button>)}</div></div>
            <button type="button" onClick={() => setDraft(old => ({ ...old, ...Object.fromEntries(TYPOGRAPHY_ROLES.filter(item => item.group === role.group).map(item => [item.id, { size: null, color: null, weight: null }])) }))} className="text-xs text-indigo-600 underline">Resetează categoria</button>
          </fieldset>
          <div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2 text-xs"><span className="font-semibold">Previzualizare</span><select aria-label="Dispozitiv previzualizare" value={device} onChange={event => setDevice(event.target.value as 'desktop' | 'phone')} className="rounded border bg-white p-1"><option value="desktop">Desktop</option><option value="phone">Telefon</option></select>{role.group === 'Calendar' && <><label className="flex items-center gap-1"><input type="checkbox" checked={sidebar} onChange={event => setSidebar(event.target.checked)}/> Sidebar</label><label className="flex items-center gap-1">Zoom<select aria-label="Zoom previzualizare" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="rounded border p-1"><option value={100}>100%</option><option value={70}>70%</option></select></label></>}</div><TypographyPreview settings={personal ? personalEnabled ? mergeTypography(saved?.inheritedSettings || normalizeTypography(), draft) : saved?.inheritedSettings || draft : draft} selected={selected} group={role.group} onSelect={setSelected} device={device} sidebar={sidebar} zoom={zoom}/></div>
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t bg-slate-50 px-3 py-2"><span role="status" className="mr-auto text-xs text-slate-500">{message || (dirty ? 'Modificări doar în previzualizare.' : 'Configurația salvată.')}</span><button type="button" disabled={busy || !saved?.canManage || personal && !personalEnabled} onClick={() => setDraft(normalizeTypography())} className="rounded border px-2 py-1.5 text-xs">Resetează toate textele</button><button type="button" disabled={busy} onClick={close} className="rounded border px-2 py-1.5 text-xs">Închide</button><button type="button" disabled={busy || !saved?.canManage || !dirty || !valid} onClick={() => void save()} className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Salvează și aplică'}</button></footer>
    </div>
  </dialog>, document.body);
}
export default function TypographySettings() {
  const { user, isAdmin } = useAuth();
  const [open, setOpen] = useState(false), [selection, setSelection] = useState(isAdmin ? 'global' : `user:${user?.id || ''}`);
  return <><button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700">Aspect și texte · firmă / utilizator</button>{open && <TypographyDialog key={selection} selection={selection} onSelection={setSelection} onClose={() => setOpen(false)}/>}</>;
}
