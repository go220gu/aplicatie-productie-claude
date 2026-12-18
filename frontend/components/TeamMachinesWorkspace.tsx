"use client";
import MachineProgressSettings from "@/components/MachineProgressSettings";

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import SaveFeedback from '@/components/ui/SaveFeedback';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { usePermissions } from '@/hooks/usePermissions';
import { useLanguage } from '@/context/LanguageContext';
import { allowAppNavigation } from '@/lib/saveFeedback';
import pb from '@/lib/pocketbase';
import { TEAM_COLORS, machineAccess, saveDirectMachineUsers, saveTeamTag, teamTagDraft, teamTagType, teamUserName, type TeamTag, type TeamUser } from '@/lib/teamMachines';
import type { WarehouseCreationProgress } from '@/lib/warehouseSaving';

type Tab = 'machines' | 'people' | 'tags';
type Data = { tags: TeamTag[]; users: TeamUser[] };
const input = 'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-50 disabled:text-slate-500';

function TeamEditor({ tag, initialType, data, readOnly, onSaved, onUserSaved, onDeleted, onClose }: {
  tag: TeamTag | null; initialType: string; data: Data; readOnly: boolean;
  onSaved: (tag: TeamTag) => void; onUserSaved: (user: TeamUser) => void; onDeleted: () => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => teamTagDraft(tag, initialType));
  const [directIds, setDirectIds] = useState(() => data.users.filter(user => tag && user.assigned_machines?.includes(tag.id)).map(user => user.id).sort());
  const save = useManualSave(draft, `team:tag:${tag?.id || 'new'}`, !readOnly);
  const direct = useManualSave(directIds, `team:direct:${tag?.id || 'new'}`, !readOnly && !!tag && teamTagType(tag) === 'utilaj');
  const progress = useRef<WarehouseCreationProgress>({});
  const saving = save.saving || direct.saving;
  useUnsavedChanges(() => save.hasChanges() || save.isSaving() || direct.hasChanges() || direct.isSaving());
  const patch = (value: Partial<typeof draft>) => setDraft(previous => ({ ...previous, ...value }));
  const submit = async () => {
    if (readOnly || saving) return;
    const ticket = save.begin(); if (!ticket) return;
    try { const record = await saveTeamTag(pb, tag?.id || null, draft, progress.current, true); save.saved(ticket, 'Datele au fost salvate.'); onSaved(record); }
    catch (error) { save.failed(ticket, error); }
  };
  const submitDirect = async () => {
    if (readOnly || saving || !tag) return;
    const ticket = direct.begin(); if (!ticket) return;
    try { await saveDirectMachineUsers(pb, tag.id, data.users, directIds, onUserSaved, true); direct.saved(ticket, 'Atribuirile directe au fost salvate.'); }
    catch (error) { direct.failed(ticket, 'Unele atribuiri nu au fost salvate. Reîncearcă pentru a continua fără a dubla modificările. ' + (error instanceof Error ? error.message : String(error))); }
  };
  const remove = async () => {
    if (readOnly || saving || !tag || !confirm(`Ștergi eticheta „${tag.nume}”?`)) return;
    const ticket = save.begin(); if (!ticket) return;
    try { await pb.collection('global_tags').delete(tag.id); onDeleted(); }
    catch (error) { save.failed(ticket, error); }
  };
  const access = tag && teamTagType(tag) === 'utilaj' ? machineAccess(tag, data.tags, data.users) : [];
  return <section aria-label="Fișa echipei și utilajelor" className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
    <header className="flex items-center justify-between gap-2 border-b border-slate-100 p-4"><h2 className="min-w-0 truncate font-semibold text-slate-800">{tag ? tag.nume : 'Etichetă nouă'}</h2><button type="button" aria-label="Închide fișa" disabled={saving} onClick={() => { if (allowAppNavigation()) onClose(); }} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={17}/></button></header>
    <div className="space-y-4 p-4">
      {readOnly && <p className="text-xs text-slate-500">Ai acces doar pentru vizualizare.</p>}
      <fieldset disabled={readOnly || saving} className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-500">Denumire<input aria-label="Denumire etichetă" value={draft.nume} onChange={event => patch({ nume: event.target.value })} className={`${input} mt-1`}/></label>
          <label className="text-xs font-semibold text-slate-500">Tip<select aria-label="Tip etichetă" value={draft.tip} onChange={event => patch({ tip: event.target.value })} className={`${input} mt-1`}><option value="utilaj">Utilaj</option><option value="persoana">Persoană</option><option value="comanda">Comandă</option></select></label></div>
        {tag && teamTagType(tag) === 'utilaj' && draft.nume.trim() !== tag.nume && <p className="text-xs text-amber-700">Numele este folosit în planificări. Redenumirea etichetei nu redenumește automat operațiile deja existente.</p>}
        <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" aria-label="Etichetă activă" checked={draft.activ} onChange={event => patch({ activ: event.target.checked })}/>Activ</label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">Culoare<span className="relative h-8 w-10 overflow-hidden rounded border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-300" style={{ backgroundColor: draft.culoare }}><input type="color" aria-label="Selector culoare" value={/^#[0-9a-f]{6}$/i.test(draft.culoare) ? draft.culoare : '#3b82f6'} onChange={event => patch({ culoare: event.target.value })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"/></span></label>
          <input aria-label="Valoare culoare" className="w-36 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={draft.culoare} onChange={event => patch({ culoare: event.target.value })}/>
          <button type="button" onClick={() => patch({ culoare: `hsl(${Math.floor(Math.random()*360)}, 75%, 50%)` })} className="rounded border px-2 py-1.5 text-xs text-slate-500">Culoare aleatorie</button>
        </div>
        <div className="flex flex-wrap gap-1.5">{TEAM_COLORS.map(color => <button key={color} type="button" aria-label={`Culoare ${color}`} onClick={() => patch({ culoare: color })} className={`h-6 w-6 rounded-full border ${draft.culoare === color ? 'ring-2 ring-indigo-400 ring-offset-1' : 'border-slate-200'}`} style={{ backgroundColor: color }}/>)}</div>
        {draft.tip === 'persoana' && <label className="block text-xs font-semibold text-slate-500">Cont asociat<select aria-label="Cont asociat persoanei" value={draft.user_associated} onChange={event => patch({ user_associated: event.target.value })} className={`${input} mt-1`}><option value="">Fără cont asociat</option>{draft.user_associated && !data.users.some(user => user.id === draft.user_associated) && <option value={draft.user_associated}>Cont indisponibil</option>}{data.users.map(user => <option key={user.id} value={user.id}>{teamUserName(user)}{user.email ? ` · ${user.email}` : ''}</option>)}</select></label>}
        {draft.tip === 'utilaj' && <div className="rounded-lg border border-slate-200 p-3"><h3 className="mb-1 text-xs font-semibold text-slate-700">Operatori prin etichete de persoană</h3><p className="mb-2 text-[11px] text-slate-400">Se salvează cu datele utilajului. Persoana trebuie să aibă un cont asociat pentru a primi lucrările.</p><div className="grid gap-2 sm:grid-cols-2">{data.tags.filter(person => teamTagType(person) === 'persoana').map(person => <label key={person.id} className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" aria-label={`Operator ${person.nume}`} checked={draft.linked_operators.includes(person.id)} onChange={event => patch({ linked_operators: event.target.checked ? [...draft.linked_operators, person.id] : draft.linked_operators.filter(id => id !== person.id) })}/><span>{person.nume}<span className="block text-[10px] text-slate-400">{data.users.find(user => user.id === person.user_associated) ? teamUserName(data.users.find(user => user.id === person.user_associated)!) : 'Fără cont disponibil'}</span></span></label>)}</div></div>}
      </fieldset>
      <SaveFeedback {...save} onDismiss={save.clearMessage}/>
      {!readOnly && <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" disabled={saving} onClick={() => void submit()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Salvează datele</button>{tag && <button type="button" disabled={saving} onClick={() => void remove()} className="flex items-center gap-1 rounded px-2 py-2 text-xs text-red-600 hover:bg-red-50"><Trash2 size={13}/>Șterge eticheta</button>}</div>}
      {tag && teamTagType(tag) === 'utilaj' && <>
        <div className="border-t border-slate-100 pt-4"><h3 className="mb-2 text-xs font-semibold text-slate-700">Acces salvat la utilaj</h3>{access.length ? <ul className="space-y-1 text-xs text-slate-500">{access.map(row => <li key={row.user.id} className="flex flex-wrap justify-between gap-1">{readOnly ? <span>{teamUserName(row.user)}</span> : <Link href={`/admin/users#admin-user-${row.user.id}`} className="font-semibold text-indigo-700 hover:underline">{teamUserName(row.user)}</Link>}<span>{[row.direct ? 'Atribuire directă' : '', row.people.length ? `Prin persoană: ${row.people.map(person => person.nume).join(', ')}` : ''].filter(Boolean).join(' · ')}</span></li>)}</ul> : <p className="text-xs text-slate-400">Nu există conturi asociate acestui utilaj.</p>}</div>
        <div className="rounded-lg border border-slate-200 p-3"><h3 className="text-xs font-semibold text-slate-700">Atribuiri directe pe cont</h3><p className="mb-3 mt-1 text-[11px] text-slate-400">Acestea se salvează separat. Eliminarea unei surse de acces nu elimină și cealaltă sursă.</p>
          <fieldset disabled={readOnly || saving} className="grid min-w-0 gap-2 sm:grid-cols-2">{data.users.map(user => <label key={user.id} className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" aria-label={`Atribuire directă ${teamUserName(user)}`} checked={directIds.includes(user.id)} onChange={event => setDirectIds(previous => event.target.checked ? [...previous, user.id].sort() : previous.filter(id => id !== user.id))}/><span className="min-w-0 break-words">{teamUserName(user)}<span className="block text-[10px] text-slate-400">{user.email}</span></span></label>)}</fieldset>
          <div className="mt-3"><SaveFeedback {...direct} onDismiss={direct.clearMessage}/></div>{!readOnly && <button type="button" disabled={saving} onClick={() => void submitDirect()} className="mt-2 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-40">Salvează atribuirile directe</button>}
        </div>
      </>}
      {!readOnly && <Link href="/admin/users" className="inline-block text-xs font-semibold text-indigo-700 hover:underline">Administrare conturi utilizatori →</Link>}
    </div>
  </section>;
}

export default function TeamMachinesWorkspace() {
  const { can, loading: permissionsLoading } = usePermissions(), { locale } = useLanguage();
  const permission = can('zona_admin'), readOnly = permission !== 'edit';
  const params = useSearchParams(), rawTab = params.get('tab');
  const requestedTab: Tab = rawTab === 'people' || rawTab === 'tags' ? rawTab : 'machines';
  const [tab, setTab] = useState<Tab>(requestedTab), [data, setData] = useState<Data>({ tags: [], users: [] });
  const [selected, setSelected] = useState<string | null>(null), [creating, setCreating] = useState(false), [session, setSession] = useState(0);
  const [search, setSearch] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useEffect(() => {
    if (permissionsLoading || permission === 'none') return;
    let alive = true;
    const load = async () => {
      setLoading(true); setError('');
      try { const [tags, users] = await Promise.all([pb.collection('global_tags').getFullList<TeamTag>({ sort: 'nume', requestKey: null }), pb.collection('users').getFullList<TeamUser>({ sort: 'name', fields: 'id,name,nume_complet,email,assigned_machines', requestKey: null })]); if (alive) { setData({ tags, users }); setSession(value => value + 1); } }
      catch { if (alive) setError('Datele nu au putut fi încărcate. Reîncearcă.'); }
      finally { if (alive) setLoading(false); }
    };
    void load(); return () => { alive = false; };
  }, [permissionsLoading, permission, revision]);
  useEffect(() => { queueMicrotask(() => { if (allowAppNavigation()) { setTab(requestedTab); setSelected(null); setCreating(false); } }); }, [requestedTab]);
  const chooseTab = (next: Tab) => { if (next !== tab && allowAppNavigation()) { setTab(next); setSelected(null); setCreating(false); } };
  const current = data.tags.find(tag => tag.id === selected) || null;
  const shown = data.tags.filter(tag => (tab === 'tags' || teamTagType(tag) === (tab === 'machines' ? 'utilaj' : 'persoana')) && tag.nume.toLowerCase().includes(search.toLowerCase()));
  if (permissionsLoading) return <p className="p-6 text-sm text-slate-500">Se încarcă…</p>;
  if (permission === 'none') return <p className="p-6 text-sm text-slate-500">Nu ai acces la această secțiune.</p>;
  return <div className="flex min-h-screen bg-slate-50"><Sidebar/><main className="min-w-0 flex-1 p-4 pt-16 md:ml-64 md:p-8">
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-800">{locale === 'en' ? 'Team and machines' : 'Echipă și utilaje'}</h1><p className="mt-1 text-sm text-slate-500">Utilaje, persoane și conturile operatorilor, în același loc.</p></div><div className="flex gap-2"><MachineProgressSettings/><button type="button" aria-label="Reîncarcă echipa și utilajele" disabled={loading} onClick={() => { if (allowAppNavigation()) setRevision(value => value + 1); }} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500"><RefreshCw size={16}/></button>{!readOnly && <button type="button" disabled={loading} onClick={() => { if (allowAppNavigation()) { setSelected(null); setCreating(true); setSession(value => value + 1); } }} className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white"><Plus size={16}/>Adaugă</button>}</div></header>
    <nav aria-label="Secțiuni echipă" className="mb-4 flex gap-1 overflow-x-auto">{(['machines','people','tags'] as const).map((key, index) => <button key={key} type="button" disabled={loading} aria-pressed={tab === key} onClick={() => chooseTab(key)} className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold ${tab === key ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}>{['Utilaje','Persoane și conturi','Toate etichetele'][index]}</button>)}</nav>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700">{error}<button type="button" onClick={() => { if (allowAppNavigation()) setRevision(value => value + 1); }} className="ml-2 font-semibold underline">Reîncearcă</button></p>}
    {loading && !data.tags.length ? <p className="p-4 text-sm text-slate-400">Se încarcă…</p> : <fieldset disabled={loading} className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)]">
      <aside className="min-w-0 rounded-xl border border-slate-200 bg-white p-3"><label className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 px-2"><Search size={15} className="text-slate-400"/><input aria-label="Caută utilaj sau persoană" value={search} onChange={event => setSearch(event.target.value)} className="min-w-0 flex-1 py-2 text-sm outline-none" placeholder="Caută…"/></label><div className="max-h-[65vh] space-y-1 overflow-y-auto">{shown.map(tag => <button key={tag.id} type="button" aria-label={`Deschide ${tag.nume}`} onClick={() => { if (selected !== tag.id && allowAppNavigation()) { setSelected(tag.id); setCreating(false); setSession(value => value + 1); } }} className={`flex w-full items-start gap-2 rounded-lg px-2 py-3 text-left text-sm ${selected === tag.id ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'}`}><span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: tag.culoare || '#94a3b8' }}/><span className="min-w-0 flex-1 break-words"><span className="font-semibold text-slate-700">{tag.nume}</span><span className="block text-[10px] text-slate-400">{teamTagType(tag)}{tag.activ === false ? ' · Inactiv' : ''}{teamTagType(tag) === 'utilaj' ? ` · conturi: ${machineAccess(tag, data.tags, data.users).length}` : ''}</span></span></button>)}{!shown.length && <p className="p-3 text-xs text-slate-400">Nu sunt etichete de afișat.</p>}</div></aside>
      {current || creating ? <TeamEditor key={`${selected || 'new'}:${session}`} tag={current} initialType={tab === 'people' ? 'persoana' : tab === 'tags' ? 'comanda' : 'utilaj'} data={data} readOnly={readOnly} onSaved={record => { setData(previous => ({ ...previous, tags: previous.tags.some(tag => tag.id === record.id) ? previous.tags.map(tag => tag.id === record.id ? record : tag) : [...previous.tags, record] })); if (creating) { setSelected(record.id); setCreating(false); } }} onUserSaved={user => setData(previous => ({ ...previous, users: previous.users.map(current => current.id === user.id ? user : current) }))} onDeleted={() => { setData(previous => ({ ...previous, tags: previous.tags.filter(tag => tag.id !== selected) })); setSelected(null); setCreating(false); }} onClose={() => { setSelected(null); setCreating(false); }}/>:<p className="rounded-xl border border-dashed border-slate-200 p-8 text-sm text-slate-400">Selectează un utilaj sau o persoană pentru a vedea fișa.</p>}
    </fieldset>}
  </main></div>;
}
