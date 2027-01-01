"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { apel, mesajEroare } from '@/lib/apel';
import SearchSuggestionInput from '@/components/SearchSuggestionInput';
import { Avertizare, Buton, Camp, Dialog, Intrare, Text } from '@/components/ui/Baza';
import { verificaCampanie, type Campanie } from '@/lib/campanii/tipuri';
import { FELURI_MONTAJ, idRand, type FelMontaj } from '@/lib/montaje';

/** Datele campaniei: aceeași fereastră pentru campanie nouă și pentru modificare. */
export default function DetaliiCampanie({ campanie, onGata, onInchide }: { campanie?: Campanie; onGata: (id: string) => void; onInchide: () => void }) {
  const [f, setF] = useState(() => ({ titlu: campanie?.titlu || '', client: campanie?.client || '', client_ref: campanie?.client_ref || '', feluri: campanie?.feluri || [] as FelMontaj[], note: campanie?.note || '' })), [clienti, setClienti] = useState<{ id: string; nume: string }[]>([]), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), [cheie] = useState(() => `cmp${idRand()}`), pune = (x: Partial<typeof f>) => setF(v => ({ ...v, ...x }));
  useEffect(() => { const q = f.client.trim(); if (f.client_ref || q.length < 2) return; let viu = true; const t = setTimeout(() => { pb.collection('clienti').getList<{ id: string; nume: string }>(1, 12, { filter: pb.filter('nume ~ {:q}', { q }), sort: 'nume', requestKey: null }).then(r => { if (viu) setClienti(r.items); }).catch(() => {}); }, 220); return () => { viu = false; clearTimeout(t); }; }, [f.client, f.client_ref]);
  const salveaza = async () => { setEroare(''); setOcupat(true); try { const r = await apel<{ id: string }>(`/api/campanii${campanie ? `/${campanie.id}` : ''}`, { ...verificaCampanie(f), cheie }); onGata(r.id); } catch (e) { setEroare(mesajEroare(e)); setOcupat(false); } };
  return <Dialog titlu={campanie ? 'Datele campaniei' : 'Campanie nouă'} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} onClick={() => void salveaza()}>{campanie ? 'Salvează' : 'Creează campania'}</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare><div className="space-y-4"><Camp nume="Denumire" obligatoriu><Intrare autoFocus value={f.titlu} maxLength={200} onChange={e => pune({ titlu: e.target.value })} placeholder="Rebranding magazine, primăvara 2027"/></Camp>
      <div><span className="mb-1.5 block text-xs font-semibold text-slate-700">Client<span className="text-red-600"> *</span></span><SearchSuggestionInput label="Client" value={f.client} onChange={v => pune({ client: v, client_ref: '' })} placeholder="Nume client" className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none" options={!f.client_ref && f.client.trim().length > 1 ? clienti.filter(c => c.nume.toLowerCase().includes(f.client.trim().toLowerCase())).map(c => ({ id: c.id, label: c.nume })) : []} onSelect={id => { const c = clienti.find(x => x.id === id); if (c) pune({ client: c.nume, client_ref: c.id }); }}/></div>
      <fieldset><legend className="mb-1.5 text-xs font-semibold text-slate-700">Ce se face</legend><div className="flex flex-wrap gap-2">{(Object.entries(FELURI_MONTAJ) as [FelMontaj, string][]).map(([k, n]) => { const da = f.feluri.includes(k); return <button key={k} type="button" aria-pressed={da} onClick={() => pune({ feluri: da ? f.feluri.filter(x => x !== k) : [...f.feluri, k] })} className={`min-h-9 border px-3 py-1.5 text-sm ${da ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>{n}</button>; })}</div><p className="mt-1 text-xs text-slate-500">Poți alege mai multe.</p></fieldset>
      <Camp nume="Observații"><Text rows={3} maxLength={12000} value={f.note} onChange={e => pune({ note: e.target.value })}/></Camp></div></Dialog>;
}
