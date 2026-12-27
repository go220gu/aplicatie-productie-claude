"use client";
import Link from 'next/link';
import TypographySettings from '@/components/TypographySettings';
import { useEffect, useRef, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { NAV_ITEMS, SHORTCUT_ACTIONS, customizationErrors, keyboardChord, normalizeCustomization, userCustomization, withUserCustomization, type UiCustomization } from '@/lib/uiCustomization';

type Person = { id: string; name?: string; nume_complet?: string; email?: string };
function ShortcutField({ label, value, disabled, onChange }: { label: string; value: string; disabled: boolean; onChange: (value: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState('single');
  const [first, setFirst] = useState('');
  const input = useRef<HTMLInputElement>(null);
  return <div data-shortcut-capture={recording ? 'true' : undefined} className="grid gap-2 border-b py-3 sm:grid-cols-[minmax(180px,1fr)_minmax(240px,2fr)]">
    <label htmlFor={`shortcut-${label}`} className="self-center text-sm font-semibold">{label}</label>
    <div className="space-y-2">
      <input ref={input} id={`shortcut-${label}`} aria-label={`Scurtătură ${label}`} disabled={disabled} readOnly={recording} value={recording && first ? `${first} …` : value} placeholder="Neatribuită" onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!recording) return;
          event.preventDefault(); event.stopPropagation();
          if (event.repeat || event.nativeEvent.isComposing) return;
          const chord = keyboardChord(event.nativeEvent);
          if (!chord) return;
          if (mode === 'sequence' && !first) { setFirst(chord); return; }
          onChange(mode === 'double' ? `${chord} ${chord}` : mode === 'sequence' ? `${first} ${chord}` : chord);
          setRecording(false); setFirst('');
        }} className="w-full rounded border px-3 py-2 font-mono text-sm" />
      <div className="flex flex-wrap gap-2 text-xs">
        <select aria-label={`Tip scurtătură ${label}`} disabled={disabled || recording} value={mode} onChange={(event) => setMode(event.target.value)} className="rounded border p-1.5"><option value="single">Combinație simplă</option><option value="double">Apăsare dublă</option><option value="sequence">Secvență de două taste</option></select>
        <button type="button" disabled={disabled} className="rounded border px-2 py-1.5" onClick={() => { setFirst(''); setRecording(!recording); if (!recording) requestAnimationFrame(() => input.current?.focus()); }}>{recording ? 'Oprește înregistrarea' : 'Înregistrează tastele'}</button>
        <button type="button" disabled={disabled || recording} className="px-2 text-slate-500 underline" onClick={() => onChange('')}>Dezactivează</button>
      </div>
      {recording && <p role="status" className="text-xs text-indigo-700">{mode === 'sequence' && first ? 'Apasă a doua tastă sau combinație.' : 'Apasă tasta sau combinația dorită, inclusiv modificatorii.'}</p>}
    </div>
  </div>;
}

export default function CustomizationPage() {
  const { user, isAdmin } = useAuth();
  const { can, loading: permissionLoading } = usePermissions(), { poate, incarcat: setariCitite } = useSetariFirma(), aspect = poate('aspect'), meniu = poate('meniu');
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState('');
  const targetId = selected || user?.id || '';
  const [draft, setDraft] = useState<UiCustomization>(normalizeCustomization());
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const [retry, setRetry] = useState(0);
  const [dragged, setDragged] = useState<string | null>(null);
  const mayEdit = !!user && (targetId === user.id || isAdmin && can('zona_admin') === 'edit');
  useEffect(() => {
    if (!isAdmin) return;
    let disposed = false;
    pb.collection('users').getFullList({ fields: 'id,name,nume_complet', sort: 'name', requestKey: null })
      .then((rows) => { if (!disposed) setPeople(rows as unknown as Person[]); }).catch(() => { if (!disposed) setError('Lista utilizatorilor nu a putut fi încărcată.'); });
    return () => { disposed = true; };
  }, [isAdmin]);
  useEffect(() => {
    if (!targetId) return;
    let disposed = false;
    setLoading(true); setLoadFailed(false); setError(''); setSaved(false);
    pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null }).then((result) => {
      if (!disposed) setDraft(userCustomization(result.items[0]?.comenzi_defaults, targetId));
    }).catch(() => { if (!disposed) { setLoadFailed(true); setError('Setările nu au putut fi încărcate. Reîncarcă înainte de salvare.'); } })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [targetId, retry]);
  const errors = customizationErrors(draft);
  const change = (next: UiCustomization) => { setSaved(false); setDraft(next); };
  const move = (id: string, before: string) => {
    if (id === before) return;
    const order = draft.order.filter((item) => item !== id); order.splice(order.indexOf(before), 0, id);
    change({ ...draft, order });
  };
  return <div className="min-h-screen bg-slate-50"><Sidebar /><main className="mx-auto max-w-6xl space-y-6 px-4 pb-12 pt-20 sm:px-8">
    <h1 className="text-2xl font-bold">Personalizare</h1>
    {setariCitite && !aspect && !meniu && <p role="status" className="rounded-lg border bg-white p-4 text-sm text-slate-600">Administratorul nu a deschis personalizarea pentru rolul tău.</p>}
    {user && aspect && <div id="aspect" className="scroll-mt-20"><TypographySettings/></div>}
    {isAdmin && <Link href="/admin/features" className="inline-block text-sm text-indigo-700 underline">Funcții și automatizări pentru toată firma →</Link>}
    {meniu && <div id="meniu" className="scroll-mt-20 space-y-6">
    <p className="text-sm text-slate-600">Scurtăturile, dimensiunea butoanelor, ordinea și vizibilitatea meniului se salvează separat pentru fiecare utilizator și se aplică pe toate dispozitivele lui.</p>
    {isAdmin && <label className="block max-w-lg text-sm font-semibold">Utilizator<select disabled={saving} value={targetId} onChange={(event) => setSelected(event.target.value)} className="mt-1 w-full rounded border bg-white p-2">
      {!people.some((person) => person.id === user?.id) && user && <option value={user.id}>Contul meu</option>}
      {people.map((person) => <option key={person.id} value={person.id}>{person.nume_complet || person.name || person.id}{person.id === user?.id ? ' (eu)' : ''}</option>)}
    </select></label>}
    {loading && <p>Se încarcă personalizarea…</p>}
    {error && <p role="alert" className="text-red-700">{error} <button type="button" disabled={saving} className="underline" onClick={() => setRetry((value) => value + 1)}>Reîncarcă</button></p>}
    <fieldset disabled={loading || saving || permissionLoading || !mayEdit} className="min-w-0 space-y-6 disabled:opacity-60">
      <section className="rounded-xl border bg-white p-4 sm:p-6" aria-label="Dimensiunea butoanelor laterale">
        <h2 className="text-lg font-bold">Dimensiunea butoanelor laterale</h2>
        <p className="mt-2 text-sm text-slate-600">Mărește sau micșorează toate butoanele, pictogramele și etichetele meniului lateral. La zoom Chrome de 75%, încearcă o dimensiune de 135%.</p>
        <label className="mt-4 flex max-w-lg items-center gap-4 text-sm font-semibold"><span className="shrink-0">Dimensiune</span><input type="range" aria-label="Dimensiunea butoanelor laterale" min={75} max={200} step={5} value={draft.sidebarScale} onChange={event => change({ ...draft, sidebarScale: Number(event.target.value) })} className="min-w-0 flex-1"/><output className="w-12 shrink-0 text-right tabular-nums text-indigo-700">{draft.sidebarScale}%</output></label>
        <div className="mt-3 flex flex-wrap gap-2">{[75,100,125,135,150,175,200].map(size => <button key={size} type="button" aria-pressed={draft.sidebarScale === size} onClick={() => change({ ...draft, sidebarScale: size })} className={`rounded border px-2.5 py-1 text-xs ${draft.sidebarScale === size ? 'border-indigo-300 bg-indigo-50 font-semibold text-indigo-700' : 'bg-white text-slate-600'}`}>{size}%{size === 100 ? ' · implicit' : ''}</button>)}</div>
        <div className="mt-4 overflow-auto rounded-lg border bg-slate-50 p-4" aria-label="Previzualizare dimensiune"><div style={{ fontSize: `${12 * draft.sidebarScale / 100}px` }} className="flex w-max items-center gap-2 rounded-r-lg bg-slate-800 px-3 py-2 text-white"><span aria-hidden="true" style={{ fontSize: `${17 * draft.sidebarScale / 100}px` }}>▦</span><span>Calendar</span></div></div>
        <p className="mt-3 text-xs text-slate-500">Previzualizarea se actualizează imediat. Apasă „Salvează personalizarea” pentru a aplica dimensiunea utilizatorului selectat.</p>
      </section>
      <section className="rounded-xl border bg-white p-4 sm:p-6" aria-label="Scurtături de tastatură">
        <h2 className="text-lg font-bold">Scurtături de tastatură</h2>
        <p className="mt-2 text-sm text-slate-600">Înregistrează tastele sau scrie combinația: Ctrl+K, Shift+Backquote, Escape Escape. Backquote este tasta `; spațiul dintre combinații indică o secvență. Secvențele și apăsările duble se fac în 350 ms. Un câmp gol dezactivează scurtătura.</p>
        {SHORTCUT_ACTIONS.map((action) => <ShortcutField key={`${targetId}:${retry}:${action.id}`} label={action.label} value={draft.shortcuts[action.id] || ''} disabled={loading || saving || !mayEdit} onChange={(binding) => change({ ...draft, shortcuts: { ...draft.shortcuts, [action.id]: binding } })} />)}
      </section>
      <section className="rounded-xl border bg-white p-4 sm:p-6" aria-label="Ordine și vizibilitate sidebar">
        <h2 className="text-lg font-bold">Ordine și vizibilitate sidebar</h2>
        <p className="my-2 text-sm text-slate-600">Trage rândurile în ordinea dorită sau folosește săgețile. Debifează categoriile pe care vrei să le ascunzi. Permisiunile și activarea separată a Gantt rămân valabile; ascunderea nu dezactivează scurtătura categoriei.</p>
        <div className="space-y-2">{draft.order.map((id, index) => {
          const item = NAV_ITEMS.find((nav) => nav.id === id)!;
          return <div key={id} draggable={!saving && !loading && mayEdit} onDragStart={(event) => { event.dataTransfer.setData('text/plain', id); setDragged(id); }} onDragOver={(event) => { if (dragged) event.preventDefault(); }} onDragEnd={() => setDragged(null)} onDrop={(event) => { event.preventDefault(); if (dragged) move(dragged, id); setDragged(null); }} className="flex items-center gap-3 rounded border bg-slate-50 p-3">
            <span aria-hidden="true" className="cursor-grab text-slate-400">⠿</span>
            <label className="flex flex-1 items-center gap-3 text-sm"><input type="checkbox" checked={!draft.hidden.includes(id)} onChange={(event) => change({ ...draft, hidden: event.target.checked ? draft.hidden.filter((key) => key !== id) : [...draft.hidden, id] })} />{item.icon} {item.label}</label>
            <button type="button" aria-label={`Mută ${item.label} în sus`} disabled={index === 0} className="rounded border bg-white px-3 py-1 disabled:opacity-30" onClick={() => move(id, draft.order[index - 1])}>↑</button>
            <button type="button" aria-label={`Mută ${item.label} în jos`} disabled={index === draft.order.length - 1} className="rounded border bg-white px-3 py-1 disabled:opacity-30" onClick={() => move(draft.order[index + 1], id)}>↓</button>
          </div>;
        })}</div>
      </section>
      {errors.length > 0 && <div role="alert" className="space-y-1 text-sm text-red-700">{errors.map((message) => <p key={message}>{message}</p>)}</div>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={loadFailed || !!errors.length} className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-40" onClick={async () => {
          if (!mayEdit || customizationErrors(draft).length || saving) return;
          setSaving(true); setError(''); setSaved(false);
          try {
            const result = await pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null });
            const current = result.items[0];
            const payload = { comenzi_defaults: withUserCustomization(current?.comenzi_defaults, targetId, draft) };
            if (current) await pb.collection('app_settings').update(current.id, payload, { requestKey: null });
            else await pb.collection('app_settings').create(payload, { requestKey: null });
            window.dispatchEvent(new CustomEvent('ui-customization-updated')); setSaved(true);
          } catch { setError('Personalizarea nu a putut fi salvată. Modificările sunt păstrate în formular; încearcă din nou.'); }
          finally { setSaving(false); }
        }}>{saving ? 'Se salvează…' : 'Salvează personalizarea'}</button>
        <button type="button" className="rounded-lg border px-4 py-2" onClick={() => change(normalizeCustomization())}>Restabilește valorile implicite</button>
      </div>
    </fieldset>
    {saved && <p role="status" className="font-semibold text-green-700">Personalizarea a fost salvată pentru utilizatorul selectat.</p>}
    </div>}
  </main></div>;
}
