"use client";
import React, { useState } from 'react';
import type { OrderListView, OrderViewRules } from '@/lib/orderArchive';
import type { OrderOption, OrderTag, SalesAgent } from '@/lib/orderListModel';
import { FILTRE_CERERE, TIPURI_RAND } from '@/lib/comercial';
import { normalizeRules } from '@/lib/viewHelpers';
import { Buton, Camp, Dialog, Intrare } from '@/components/ui/Baza';

type Varianta = readonly [string, string];
const comuta = (alese: string[], v: string) => alese.includes(v) ? alese.filter(x => x !== v) : [...alese, v];

/** Variantele filtrului ales în stânga: bife pe două coloane, cu căutare când sunt multe. */
function Variante({ titlu, variante, alese, onSchimba, unic, inactiv }: { titlu: string; variante: readonly Varianta[]; alese: string[]; onSchimba: (alese: string[]) => void; unic?: boolean; inactiv?: string }) {
  const [cauta, setCauta] = useState(''), vizibile = variante.filter(([, n]) => n.toLocaleLowerCase('ro').includes(cauta.trim().toLocaleLowerCase('ro')));
  if (inactiv) return <p className="text-sm text-slate-500">{inactiv}</p>;
  return <div role="group" aria-label={titlu} className="flex min-h-0 flex-1 flex-col">
    {variante.length > 14 && <input type="search" aria-label={`Caută în ${titlu.toLocaleLowerCase('ro')}`} placeholder="Caută" value={cauta} onChange={e => setCauta(e.target.value)} className="mb-2 h-9 shrink-0 rounded border border-slate-300 px-3 text-sm"/>}
    <div className="grid min-h-0 auto-rows-min gap-x-4 overflow-y-auto sm:grid-cols-2">{vizibile.map(([v, n]) => <label key={v || 'oricare'} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded px-2 text-sm text-slate-800 hover:bg-slate-100"><input type={unic ? 'radio' : 'checkbox'} checked={unic ? (alese[0] || '') === v : alese.includes(v)} onChange={() => onSchimba(unic ? [v] : comuta(alese, v))} className="h-4 w-4 shrink-0"/><span className="min-w-0 break-words">{n}</span></label>)}{!vizibile.length && <p className="px-2 py-3 text-sm text-slate-500">Nimic găsit.</p>}</div></div>;
}
const ziua = (v?: string | Date | null) => { if (!v) return ''; const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('sv-SE') : ''; };

/** Opțiunile unui tab din lista de comenzi: ce rânduri arată. */
export default function ViewConfigModal({ editingView, setEditingView, onClose, onSave, onDelete, statusesList, prioritiesList, agentiList, globalTags }: {
  editingView: OrderListView | null; setEditingView: (view: OrderListView) => void; onClose: () => void; onSave: () => void; onDelete?: () => void;
  statusesList: OrderOption[]; prioritiesList: OrderOption[]; agentiList: SalesAgent[]; globalTags: OrderTag[];
}) {
  const [ales, setAles] = useState('tip');
  if (!editingView) return null;
  const r = normalizeRules(editingView.rules), pune = <K extends keyof OrderViewRules>(k: K, v: OrderViewRules[K]) => setEditingView({ ...editingView, rules: { ...r, [k]: v } });
  const tip = r.tipologie_is, are = (t: string) => !tip.length || tip.includes(t), cereri = r.status_is.filter(s => s.startsWith('cerere:')), comenzi = r.status_is.filter(s => !s.startsWith('cerere:'));
  type Filtru = { id: string; titlu: string; variante: readonly Varianta[]; alese: string[]; pune: (v: string[]) => void; unic?: boolean; inactiv?: string };
  const filtre: Filtru[] = [
    { id: 'tip', titlu: 'Tipologie', variante: Object.entries(TIPURI_RAND), alese: tip, pune: v => pune('tipologie_is', v) },
    { id: 'status', titlu: 'Statusul comenzii', variante: statusesList.filter(s => tipulEsteComanda(s.slug)).map(s => [s.slug, s.nume] as const), alese: comenzi, pune: v => pune('status_is', [...v, ...cereri]), inactiv: are('comanda') ? undefined : 'Tabul nu arată comenzi.' },
    { id: 'cerere', titlu: 'Statusul cererii', variante: FILTRE_CERERE.map(s => [s.slug, s.nume] as const), alese: cereri, pune: v => pune('status_is', [...comenzi, ...v]), inactiv: are('cerere') ? undefined : 'Tabul nu arată cereri.' },
    { id: 'agent', titlu: 'Agent', variante: agentiList.map(a => [a.id, a.nume] as const), alese: r.agent_is, pune: v => pune('agent_is', v) },
    { id: 'prioritate', titlu: 'Prioritate', variante: prioritiesList.map(p => [p.slug, p.nume] as const), alese: r.priority_is, pune: v => pune('priority_is', v) },
    { id: 'etichete', titlu: 'Departamente și oameni', variante: globalTags.map(t => [t.nume, t.nume] as const), alese: r.tags_has, pune: v => pune('tags_has', v) },
    { id: 'livrare', titlu: 'Livrare', variante: [['livrare', 'Livrare'], ['montaj', 'Montaj'], ['curier', 'Curier'], ['ridicare', 'Ridicare']], alese: r.logistics_is, pune: v => pune('logistics_is', v) },
    { id: 'fel', titlu: 'Felul termenului', variante: [['fix', 'Fix'], ['estimat', 'Estimat'], ['tbd', 'De stabilit']], alese: r.deadline_type_is, pune: v => pune('deadline_type_is', v) },
    { id: 'termen', titlu: 'Termen', unic: true, variante: [['', 'Oricând'], ['today', 'Azi'], ['week', 'Săptămâna aceasta'], ['month', 'Luna aceasta'], ['late', 'Depășit'], ['interval', 'Între două date']], alese: [r.date_mode], pune: v => pune('date_mode', v[0]) },
    { id: 'calendar', titlu: 'În calendar', unic: true, variante: [['', 'Nu contează'], ['yes', 'Planificate'], ['no', 'Neplanificate']], alese: [r.scheduled_is], pune: v => pune('scheduled_is', v[0]) },
    { id: 'ferma', titlu: 'Fermă sau cotație', unic: true, variante: [['', 'Oricare'], ['ferma', 'Numai ferme'], ['cotatie', 'Numai cotații']], alese: [r.type_is], pune: v => pune('type_is', v[0]) },
  ];
  const active = (f: Filtru) => f.alese.filter(Boolean), nume = (f: Filtru) => active(f).map(v => f.variante.find(x => x[0] === v)?.[1] || v).join(', '), f = filtre.find(x => x.id === ales) || filtre[0];
  return <Dialog lat="mare" titlu={editingView.static ? 'Opțiunile vederii' : 'Opțiunile tabului'} descriere="Un filtru fără nicio alegere arată tot." onInchide={onClose}
    actiuni={<>{!editingView.static && onDelete && <Buton fel="pericol" onClick={onDelete}>Șterge tabul</Buton>}<span className="flex-1"/><Buton onClick={onClose}>Renunță</Buton><Buton fel="principal" disabled={!editingView.name?.trim()} onClick={onSave}>Salvează</Buton></>}>
    <div className="flex flex-wrap items-end gap-x-6 gap-y-3"><div className="min-w-[240px] flex-1"><Camp nume="Numele tabului"><Intrare value={editingView.name || ''} maxLength={60} placeholder="De exemplu: Montaje săptămâna asta" onChange={e => setEditingView({ ...editingView, name: e.target.value })}/></Camp></div>
      <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2.5 text-sm text-slate-800"><input type="checkbox" checked={r.only_mine} onChange={e => pune('only_mine', e.target.checked)} className="h-4 w-4"/>Numai comenzile la care sunt agent</label></div>
    <div className="mt-4 grid border-t border-slate-200 md:h-[400px] md:grid-cols-[300px_minmax(0,1fr)]">
      <div role="tablist" aria-label="Filtre" aria-orientation="vertical" className="overflow-y-auto border-slate-200 py-1 md:border-r">{filtre.map(x => <button key={x.id} type="button" role="tab" aria-selected={x.id === f.id} onClick={() => setAles(x.id)} className={`flex h-[35px] w-full items-center gap-3 border-l-[3px] px-3 text-left text-sm ${x.id === f.id ? 'border-indigo-600 bg-slate-100 font-semibold text-slate-900' : 'border-transparent text-slate-800 hover:bg-slate-50'}`}><span className="shrink-0">{x.titlu}</span><span title={nume(x)} className="ml-auto min-w-0 truncate text-[13px] font-normal text-indigo-700">{nume(x)}</span></button>)}</div>
      <div role="tabpanel" aria-label={f.titlu} className="flex min-h-0 flex-col pt-3 md:pl-5"><div className="mb-2 flex min-h-6 items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">{f.titlu}</h3>{active(f).length > 0 && <button type="button" onClick={() => f.pune(f.unic ? [''] : [])} className="text-sm font-medium text-indigo-700 hover:underline">Golește</button>}</div>
        <Variante key={f.id} titlu={f.titlu} variante={f.variante} alese={f.alese} onSchimba={f.pune} unic={f.unic} inactiv={f.inactiv}/>
        {f.id === 'termen' && r.date_mode === 'interval' && <div className="mt-3 grid max-w-md grid-cols-2 gap-2"><Intrare type="date" aria-label="De la" value={ziua(r.custom_interval.start)} onChange={e => pune('custom_interval', { ...r.custom_interval, start: e.target.value ? `${e.target.value}T00:00:00` : null })}/><Intrare type="date" aria-label="Până la" value={ziua(r.custom_interval.end)} onChange={e => pune('custom_interval', { ...r.custom_interval, end: e.target.value ? `${e.target.value}T23:59:59` : null })}/></div>}
      </div></div></Dialog>;
}
const tipulEsteComanda = (slug: string) => slug !== 'releveu' && slug !== 'montaj' && slug !== 'cerere';
