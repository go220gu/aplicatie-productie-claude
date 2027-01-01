"use client";
import Sterge, { intrebareCampanie } from '@/components/ui/Sterge';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Library, MapPin, MapPinned, Plus, Search, Users } from 'lucide-react';
import { apel } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import { normalizeaza } from '@/lib/hartaText';
import { STARI_CAMPANIE, type RandCampanie } from '@/lib/campanii/tipuri';
import { FELURI_MONTAJ } from '@/lib/montaje';
import { Avertizare, Buton, ButonLink, Card, dataRo, Eticheta, Gol, Pagina, SeIncarca } from '@/components/ui/Baza';
import DetaliiCampanie from './DetaliiCampanie';

export default function ListaCampanii() {
  const router = useRouter(), { date, eroare: citire, reincarca } = useDate(() => apel<{ randuri: RandCampanie[]; poate: boolean }>('/api/campanii'), [], '', 60000), [nou, setNou] = useState(false), [eroare, setEroare] = useState(''), [q, setQ] = useState(''), l = (date?.randuri || []).filter(r => normalizeaza(`${r.titlu} ${r.client}`).includes(normalizeaza(q))), buton = date?.poate && <Buton fel="principal" icon={Plus} onClick={() => setNou(true)}>Campanie nouă</Buton>;
  return <Pagina titlu="Campanii" ghid="campanii" actiuni={<><ButonLink href="/campanii/echipe" icon={Library}>Librăria de echipe</ButonLink>{buton}</>}><Avertizare ton="red" onInchide={eroare ? () => setEroare('') : undefined}>{eroare || citire}</Avertizare>
    {!date ? !citire && <SeIncarca/> : !date.randuri.length ? <Card><Gol icon={MapPinned} titlu="Nicio campanie" text="O campanie adună locațiile unui client, le pune pe hartă și calculează traseele echipelor." actiune={buton}/></Card> : <><label className="relative mb-5 block sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input type="search" aria-label="Caută o campanie" value={q} onChange={e => setQ(e.target.value)} placeholder="Denumire sau client" className="w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"/></label>
      {!l.length ? <Card><Gol icon={MapPinned} titlu="Nicio campanie găsită"/></Card> : <ul data-tour="campanii-lista" className="grid gap-3 lg:grid-cols-2">{l.map(c => <li key={c.id} className="relative"><Link prefetch={false} href={`/campanii?id=${c.id}`} className={`${date.poate ? 'pb-12 sm:pb-4 sm:pr-16' : ''} block h-full rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 hover:shadow-sm`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p translate="no" className="truncate text-sm font-semibold text-slate-900">{c.titlu}</p><p translate="no" className="truncate text-sm text-slate-600">{c.client}</p></div><Eticheta ton={STARI_CAMPANIE[c.stare].ton} punct>{STARI_CAMPANIE[c.stare].nume}</Eticheta></div>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><MapPin size={13}/>{c.stare !== 'lucru' ? `${c.gata} din ${c.locatii} gata` : c.locatii === 1 ? 'o locație' : `${c.locatii} locații`}</span><span className="inline-flex items-center gap-1"><Users size={13}/>{c.echipe === 1 ? 'o echipă' : `${c.echipe} echipe`}</span>{c.feluri.length > 0 && <span>{c.feluri.map(x => FELURI_MONTAJ[x]).join(', ')}</span>}<span className="text-slate-500">{dataRo(c.updated)}</span></p></Link>{date.poate && <span className="absolute bottom-3 right-3"><Sterge mic nume="Șterge campania" intrebare={intrebareCampanie(c.titlu)} sterge={() => apel(`/api/campanii/${c.id}/sterge`, {})} onEroare={setEroare} onGata={() => void reincarca()}/></span>}</li>)}</ul>}</>}
    {nou && <DetaliiCampanie onInchide={() => setNou(false)} onGata={id => router.push(`/campanii?id=${id}`)}/>}</Pagina>;
}
