"use client";
import Link from 'next/link';
import { ArrowUpRight, Plus } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { articoleEstimate, formatBani, formatCantitate, type ArticolEstimat, type EstimarePret, type Moneda } from '@/lib/comercial';
import { Buton, Card } from '@/components/ui/Baza';

type Fisa = { id: string; curs_preferential?: number };
/** Lângă ofertă: ce s-a calculat în „Estimare și materiale”, ca agentul să vadă costurile când pune prețul final. */
export default function ArticoleCalculate({ cerere, moneda, curs, tva, inOferta, onAdauga }: { cerere: string; moneda: Moneda; curs: number; tva: number; inOferta: (nume: string) => boolean; onAdauga?: (a: ArticolEstimat) => void }) {
  const { date, incarcat } = useDate(async () => {
    const o = { requestKey: null }, f = (await pb.collection('comenzi').getList<Fisa>(1, 1, { filter: pb.filter('cerere_ref={:cerere}', { cerere }), fields: 'id,curs_preferential', ...o })).items[0]; if (!f) return null;
    const filter = pb.filter('comanda_id={:id}', { id: f.id }), [articole, estimari] = await Promise.all([pb.collection('estimari_articole').getFullList<{ id: string; nume: string; tiraj: number }>({ filter, sort: 'created', ...o }), pb.collection('estimari').getFullList<EstimarePret>({ filter, sort: '-created', ...o })]);
    return { f, articole, estimari };
  }, ['estimari', 'estimari_articole'], cerere);
  const lista = date ? articoleEstimate(date.articole, date.estimari, moneda, date.f.curs_preferential || curs, tva) : [], total = lista.reduce((s, a) => s + a.cost * a.tiraj, 0);
  return <Card titlu="Estimare și materiale" descriere="Costuri interne, fără TVA. Nu apar pe ofertă." actiuni={<Link prefetch={false} href={`/cereri/${cerere}?zona=estimare`} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">Deschide<ArrowUpRight size={14}/></Link>}>
    {incarcat && !lista.length ? <p className="text-sm text-slate-500">Nu este încă nimic calculat.</p> : <ul className="divide-y divide-slate-100">{lista.map(a => <li key={a.id} className="py-3 first:pt-0">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-900">{a.nume}</p><p className="text-xs text-slate-500">{formatCantitate(a.tiraj)} buc{a.varianta && a.varianta !== 'Standard' ? ` · ${a.varianta}` : ''}</p></div><p className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatBani(a.cost, moneda)}<span className="block text-xs font-normal text-slate-500">cost / buc</span></p></div>
      {a.pret > 0 && <p className="mt-1 flex justify-between text-xs text-slate-600"><span>Preț calculat / buc</span><strong className="tabular-nums">{formatBani(a.pret, moneda)}</strong></p>}
      {a.faraCurs && <p className="mt-1 text-xs text-amber-700">Completează cursul EUR/RON ca să vezi costul în lei.</p>}{a.incomplet && <p className="mt-1 text-xs text-amber-700">Unele rânduri nu au încă preț sau cantitate.</p>}
      {a.randuri.length > 0 && <details className="mt-1.5 text-xs"><summary className="cursor-pointer text-slate-500 hover:text-slate-800">Materiale {formatBani(a.materiale, moneda)} · Procese {formatBani(a.procese, moneda)}{a.ambalare > 0 && ` · Ambalare ${formatBani(a.ambalare, moneda)}`}</summary><ul className="mt-1.5 space-y-1">{a.randuri.map((r, i) => <li key={i} className="flex justify-between gap-3 text-slate-600"><span className="min-w-0 break-words">{r.nume} <span className="text-slate-400">{formatCantitate(r.cantitate)} {r.format}</span></span><span className="shrink-0 tabular-nums">{formatBani(r.cost, moneda)}</span></li>)}</ul></details>}
      {onAdauga && (a.cost > 0 || a.pret > 0) && <div className="mt-2"><Buton mic icon={Plus} onClick={() => onAdauga(a)}>{inOferta(a.nume) ? 'Actualizează în ofertă' : 'Adaugă în ofertă'}</Buton></div>}
    </li>)}</ul>}
    {lista.length > 1 && total > 0 && <p className="mt-2 flex justify-between border-t border-slate-200 pt-2.5 text-sm"><span>Cost total</span><strong className="tabular-nums">{formatBani(total, moneda)}</strong></p>}
  </Card>;
}
