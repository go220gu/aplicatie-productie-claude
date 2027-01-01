"use client";
import React, { useState } from 'react';
import type { OrderListView, OrderViewRules } from '@/lib/orderArchive';
import type { OrderOption, OrderTag, SalesAgent } from '@/lib/orderListModel';
import { FILTRE_CERERE, TIPURI_RAND } from '@/lib/comercial';
import { normalizeRules } from '@/lib/viewHelpers';
import { Alegere, Buton, Camp, Dialog, Intrare } from '@/components/ui/Baza';

type Varianta = readonly [string, string];
type Props = { titlu: string; variante: readonly Varianta[]; alese: string[]; onSchimba: (alese: string[]) => void };
const comuta = (alese: string[], v: string) => alese.includes(v) ? alese.filter(x => x !== v) : [...alese, v];
const Antet = ({ titlu, n, onGoleste }: { titlu: string; n: number; onGoleste: () => void }) => <div className="flex min-h-6 items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-700">{titlu}</span>{n > 0 && <button type="button" onClick={onGoleste} className="text-xs font-medium text-indigo-700 hover:underline">Golește ({n})</button>}</div>;

/** Puține variante: butoane pe un rând. */
function Butoane({ titlu, variante, alese, onSchimba }: Props) {
  return <div role="group" aria-label={titlu}><Antet titlu={titlu} n={alese.length} onGoleste={() => onSchimba([])}/><div className="mt-1.5 flex flex-wrap gap-2">{variante.map(([v, n]) => <button key={v} type="button" aria-pressed={alese.includes(v)} onClick={() => onSchimba(comuta(alese, v))} className={`min-h-9 rounded-lg border px-3 text-sm font-medium ${alese.includes(v) ? 'border-indigo-600 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{n}</button>)}</div></div>;
}
/** Multe variante: listă cu bife, căutare când e lungă. */
function Lista({ titlu, variante, alese, onSchimba, inactiv }: Props & { inactiv?: string }) {
  const [cauta, setCauta] = useState(''), vizibile = variante.filter(([, n]) => n.toLocaleLowerCase('ro').includes(cauta.trim().toLocaleLowerCase('ro')));
  return <div role="group" aria-label={titlu} className="flex min-w-0 flex-col"><Antet titlu={titlu} n={alese.length} onGoleste={() => onSchimba([])}/>
    <div className="mt-1.5 flex h-52 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">{inactiv ? <p className="m-auto px-4 text-center text-xs text-slate-500">{inactiv}</p> : <>
      {variante.length > 9 && <input type="search" aria-label={`Caută în ${titlu.toLocaleLowerCase('ro')}`} placeholder="Caută" value={cauta} onChange={e => setCauta(e.target.value)} className="shrink-0 border-0 border-b border-slate-200 px-3 py-2 text-sm outline-none focus:bg-slate-50"/>}
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">{vizibile.map(([v, n]) => <label key={v} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50"><input type="checkbox" checked={alese.includes(v)} onChange={() => onSchimba(comuta(alese, v))} className="h-4 w-4 shrink-0"/><span className="min-w-0 break-words">{n}</span></label>)}{!vizibile.length && <p className="px-2 py-3 text-xs text-slate-500">Nimic găsit.</p>}</div></>}</div></div>;
}
const ziua = (v?: string | Date | null) => { if (!v) return ''; const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('sv-SE') : ''; };

/** Opțiunile unui tab din lista de comenzi: ce rânduri arată. */
export default function ViewConfigModal({ editingView, setEditingView, onClose, onSave, onDelete, statusesList, prioritiesList, agentiList, globalTags }: {
  editingView: OrderListView | null; setEditingView: (view: OrderListView) => void; onClose: () => void; onSave: () => void; onDelete?: () => void;
  statusesList: OrderOption[]; prioritiesList: OrderOption[]; agentiList: SalesAgent[]; globalTags: OrderTag[];
}) {
  if (!editingView) return null;
  const r = normalizeRules(editingView.rules), pune = <K extends keyof OrderViewRules>(k: K, v: OrderViewRules[K]) => setEditingView({ ...editingView, rules: { ...r, [k]: v } });
  const tip = r.tipologie_is, are = (t: string) => !tip.length || tip.includes(t), cereri = r.status_is.filter(s => s.startsWith('cerere:')), comenzi = r.status_is.filter(s => !s.startsWith('cerere:'));
  return <Dialog lat="mare" titlu={editingView.static ? 'Opțiunile vederii' : 'Opțiunile tabului'} descriere="Fără nicio alegere într-o categorie, se arată tot." onInchide={onClose}
    actiuni={<>{!editingView.static && onDelete && <Buton fel="pericol" onClick={onDelete}>Șterge tabul</Buton>}<span className="flex-1"/><Buton onClick={onClose}>Renunță</Buton><Buton fel="principal" disabled={!editingView.name?.trim()} onClick={onSave}>Salvează</Buton></>}>
    <div className="space-y-6">
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2"><Camp nume="Numele tabului"><Intrare value={editingView.name || ''} maxLength={60} placeholder="De exemplu: Montaje săptămâna asta" onChange={e => setEditingView({ ...editingView, name: e.target.value })}/></Camp>
        <Butoane titlu="Tipologie" variante={Object.entries(TIPURI_RAND)} alese={tip} onSchimba={v => pune('tipologie_is', v)}/></div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <Lista titlu="Statusul comenzii" variante={statusesList.filter(s => tipulEsteComanda(s.slug)).map(s => [s.slug, s.nume])} alese={comenzi} onSchimba={v => pune('status_is', [...v, ...cereri])} inactiv={are('comanda') ? undefined : 'Tabul nu arată comenzi.'}/>
        <Lista titlu="Statusul cererii" variante={FILTRE_CERERE.map(s => [s.slug, s.nume])} alese={cereri} onSchimba={v => pune('status_is', [...comenzi, ...v])} inactiv={are('cerere') ? undefined : 'Tabul nu arată cereri.'}/>
        <Lista titlu="Agent" variante={agentiList.map(a => [a.id, a.nume])} alese={r.agent_is} onSchimba={v => pune('agent_is', v)}/>
        <Lista titlu="Prioritate" variante={prioritiesList.map(p => [p.slug, p.nume])} alese={r.priority_is} onSchimba={v => pune('priority_is', v)}/>
        <Lista titlu="Departamente și oameni" variante={globalTags.map(t => [t.nume, t.nume])} alese={r.tags_has} onSchimba={v => pune('tags_has', v)}/>
        <div className="space-y-4"><Butoane titlu="Livrare" variante={[['livrare', 'Livrare'], ['montaj', 'Montaj'], ['curier', 'Curier'], ['ridicare', 'Ridicare']]} alese={r.logistics_is} onSchimba={v => pune('logistics_is', v)}/>
          <Butoane titlu="Felul termenului" variante={[['fix', 'Fix'], ['estimat', 'Estimat'], ['tbd', 'De stabilit']]} alese={r.deadline_type_is} onSchimba={v => pune('deadline_type_is', v)}/></div>
      </div>
      <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <Camp nume="Fermă sau cotație"><Alegere value={r.type_is} onChange={e => pune('type_is', e.target.value)}><option value="">Oricare</option><option value="ferma">Numai ferme</option><option value="cotatie">Numai cotații</option></Alegere></Camp>
        <Camp nume="În calendar"><Alegere value={r.scheduled_is} onChange={e => pune('scheduled_is', e.target.value)}><option value="">Nu contează</option><option value="yes">Planificate</option><option value="no">Neplanificate</option></Alegere></Camp>
        <div className="space-y-2"><Camp nume="Termen"><Alegere value={r.date_mode} onChange={e => pune('date_mode', e.target.value)}><option value="">Oricând</option><option value="today">Azi</option><option value="week">Săptămâna aceasta</option><option value="month">Luna aceasta</option><option value="late">Depășit</option><option value="interval">Între două date</option></Alegere></Camp>
          {r.date_mode === 'interval' && <div className="grid grid-cols-2 gap-2"><Intrare type="date" aria-label="De la" value={ziua(r.custom_interval.start)} onChange={e => pune('custom_interval', { ...r.custom_interval, start: e.target.value ? `${e.target.value}T00:00:00` : null })}/><Intrare type="date" aria-label="Până la" value={ziua(r.custom_interval.end)} onChange={e => pune('custom_interval', { ...r.custom_interval, end: e.target.value ? `${e.target.value}T23:59:59` : null })}/></div>}</div>
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-slate-800"><input type="checkbox" checked={r.only_mine} onChange={e => pune('only_mine', e.target.checked)} className="h-4 w-4"/>Numai comenzile la care sunt agent</label>
    </div></Dialog>;
}
const tipulEsteComanda = (slug: string) => slug !== 'releveu' && slug !== 'montaj' && slug !== 'cerere';
