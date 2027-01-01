"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { HardHat, MapPin, Plus, Search, TriangleAlert, Truck, Users } from 'lucide-react';
import { apel } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { candMontaj, FELURI_MONTAJ, grupeMontaj, STARI_MONTAJ, type RandMontaj } from '@/lib/montaje';
import { Avertizare, ButonLink, Card, Eticheta, Gol, Optiuni, Pagina, SeIncarca } from '@/components/ui/Baza';

type Filtru = 'toate' | 'mele' | 'terminate';
const azi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export default function ListaMontaje({ mele }: { mele: boolean }) {
  const { can, loading } = usePermissions(), vede = can('montaje') !== 'none', [ales, setAles] = useState<Filtru | null>(null), [scris, setScris] = useState(''), [q, setQ] = useState(''), filtru: Filtru = ales ?? (mele || !vede ? 'mele' : 'toate');
  useEffect(() => { const t = setTimeout(() => setQ(scris.trim()), 300); return () => clearTimeout(t); }, [scris]);
  const p = new URLSearchParams(); if (filtru === 'mele') p.set('mele', '1'); if (filtru === 'terminate') p.set('terminate', '1'); if (q.length > 1) p.set('cauta', q);
  const { date, eroare, incarcat } = useDate(loading ? null : () => apel<{ randuri: RandMontaj[] }>(`/api/montaje?${p}`), ['comenzi'], p.toString(), 60000), grupe = date ? grupeMontaj(date.randuri, azi()) : [];
  return <Pagina titlu={filtru === 'mele' ? 'Montajele mele' : 'Montaje'} ghid="montaje" actiuni={can('montaje') === 'edit' && <ButonLink fel="principal" icon={Plus} href="/montaje?nou=1">Montaj nou</ButonLink>}>
    <div data-tour="montaje-filtre" className="mb-5 flex flex-wrap items-center gap-3"><label className="relative min-w-0 flex-1 sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input type="search" aria-label="Caută un montaj" value={scris} onChange={e => setScris(e.target.value)} placeholder="Denumire, client, adresă" className="w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"/></label><Optiuni eticheta="Ce montaje se văd" valoare={filtru} onSchimba={setAles} optiuni={vede ? [['toate', 'Toate'], ['mele', 'Ale mele'], ['terminate', 'Terminate']] : [['mele', 'Ale mele'], ['terminate', 'Terminate']]}/></div>
    <Avertizare ton="red">{eroare}</Avertizare>{!date && !incarcat ? <SeIncarca/> : !grupe.length && !eroare ? <Card><Gol icon={HardHat} titlu={q ? 'Niciun montaj găsit' : 'Niciun montaj'} text={q ? undefined : filtru === 'mele' ? 'Aici apar montajele la care ești în echipă.' : 'Montajele programate apar aici, grupate pe zile.'} actiune={!q && can('montaje') === 'edit' && <ButonLink fel="principal" icon={Plus} href="/montaje?nou=1">Montaj nou</ButonLink>}/></Card> :
      <div data-tour="montaje-lista" className="space-y-6">{grupe.map(g => <section key={g.id} aria-label={g.nume}><h2 className={`mb-2 text-sm font-semibold ${g.id === 'intarziate' ? 'text-red-700' : 'text-slate-700'}`}>{g.nume} <span className="font-normal text-slate-500">{g.randuri.length}</span></h2><ul className="grid gap-3 lg:grid-cols-2">{g.randuri.map(m => <li key={m.id}><Link prefetch={false} href={`/montaje?id=${m.id}`} className="block h-full rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 hover:shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{m.titlu}</p><p className="truncate text-sm text-slate-600">{m.client}</p></div><Eticheta ton={STARI_MONTAJ[m.stare].ton} punct>{STARI_MONTAJ[m.stare].nume}</Eticheta></div>
        <p className="mt-2 text-sm font-medium text-slate-800">{candMontaj(m)}<span className="font-normal text-slate-500"> · {FELURI_MONTAJ[m.fel]}</span></p>{m.adresa && <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600"><MapPin size={14} className="shrink-0 text-slate-400"/><span className="truncate">{m.adresa}</span></p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">{m.persoane.length > 0 && <span className="inline-flex items-center gap-1"><Users size={13}/>{m.persoane.slice(0, 3).join(', ')}{m.persoane.length > 3 && ` +${m.persoane.length - 3}`}</span>}{m.masina_nume && <span className="inline-flex items-center gap-1"><Truck size={13}/>{m.masina_nume}</span>}{m.lucrari.length > 0 && <span>{m.lucrari.filter(x => x.gata).length}/{m.lucrari.length} lucrări</span>}{m.probleme > 0 && <span className="inline-flex items-center gap-1 font-semibold text-red-700"><TriangleAlert size={13}/>{m.probleme === 1 ? 'O problemă' : `${m.probleme} probleme`}</span>}</div></Link></li>)}</ul></section>)}</div>}
  </Pagina>;
}
