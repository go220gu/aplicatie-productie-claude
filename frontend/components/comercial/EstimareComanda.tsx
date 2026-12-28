"use client";
import Link from 'next/link';
import { ArrowUpRight, Maximize2 } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { formatBani, STARI_OFERTA } from '@/lib/comercial';
import ModulEstimare from '@/app/comenzi/[id]/estimari/ModulEstimare';
import { Card, dataRo, Eticheta } from '@/components/ui/Baza';
import Istoric from './Istoric';
import IstoricCurs from './IstoricCurs';
import PostcalculMateriale from './PostcalculMateriale';

type Cerere = { id: string; numar: string; emisa_la: string }; type Oferta = { id: string; numar: string; stare: keyof typeof STARI_OFERTA; total_net: number; moneda: string; created: string };
/** Cererea din care a venit comanda: legătura, ofertele și tot ce s-a întâmplat până la acceptare. */
function CerereInitiala({ id, comanda }: { id: string; comanda: string }) {
  const { date } = useDate(async () => { const o = { requestKey: null }, [c, oferte] = await Promise.all([pb.collection('cereri').getOne<Cerere>(id, o), pb.collection('oferte').getFullList<Oferta>({ filter: pb.filter('cerere={:id}', { id }), sort: '-created', ...o }).catch(() => [])]); return { c, oferte }; }, ['cereri', 'oferte'], id);
  if (!date) return null;
  return <details className="rounded-xl border border-slate-200 bg-white"><summary className="cursor-pointer px-5 py-3.5 text-sm"><span className="font-semibold text-slate-900">Vine din cererea {date.c.numar}</span><span className="ml-2 text-slate-500">emisă {dataRo(date.c.emisa_la)}</span><Link prefetch={false} href={`/cereri/${id}`} className="ml-3 inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline">Deschide cererea<ArrowUpRight size={14}/></Link></summary>
    <div className="grid items-start gap-5 border-t border-slate-100 p-5 lg:grid-cols-2"><Istoric entitate="cerere" id={id}/><div className="space-y-5">{!!date.oferte.length && <Card titlu="Oferte" fara><ul className="divide-y divide-slate-100">{date.oferte.map(o => <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"><Link prefetch={false} href={`/oferte/${o.id}`} className="font-medium text-indigo-700 hover:underline">{o.numar}</Link><span className="flex items-center gap-3 tabular-nums">{o.total_net > 0 && formatBani(o.total_net, o.moneda)}<Eticheta ton={o.stare.startsWith('acceptata') ? 'green' : 'slate'}>{STARI_OFERTA[o.stare]}</Eticheta></span></li>)}</ul></Card>}<IstoricCurs cerere={id} comanda={comanda}/></div></div></details>;
}
export default function EstimareComanda({ comanda, cerere, blocat }: { comanda: string; cerere: string; blocat: boolean }) {
  return <div className="space-y-5">{cerere && <CerereInitiala id={cerere} comanda={comanda}/>}
    <details className="rounded-xl border border-slate-200 bg-white"><summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold text-slate-900">Postcalcul: materiale estimate și comandate</summary><div className="border-t border-slate-100 p-5"><PostcalculMateriale comanda={comanda} blocat={blocat}/></div></details>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex justify-end border-b border-slate-100 px-4 py-2"><Link prefetch={false} href={`/comenzi/${comanda}/estimari`} className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"><Maximize2 size={13}/>Deschide pe toată pagina</Link></div><ModulEstimare comandaId={comanda} incorporat/></div></div>;
}
