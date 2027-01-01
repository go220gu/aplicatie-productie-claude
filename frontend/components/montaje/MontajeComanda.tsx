"use client";
import Link from 'next/link';
import { HardHat, Plus } from 'lucide-react';
import { apel } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { candMontaj, STARI_MONTAJ, type RandMontaj } from '@/lib/montaje';

/** Montajele legate de o comandă, în fișa ei. */
export default function MontajeComanda({ comanda }: { comanda: string }) {
  const { can, loading } = usePermissions(), vede = !loading && can('montaje') !== 'none', { date } = useDate(vede ? () => apel<{ randuri: RandMontaj[] }>(`/api/montaje?comanda=${comanda}`) : null, [], comanda);
  if (!vede || !date || !date.randuri.length && can('montaje') !== 'edit') return null;
  return <div data-tour="sheet-montaje" className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50/60 p-2 text-xs"><span className="inline-flex items-center gap-1.5 px-1 font-semibold text-violet-900"><HardHat size={15}/>Montaje</span>{date.randuri.map(m => <Link key={m.id} prefetch={false} href={`/montaje?id=${m.id}`} className="rounded-md border border-violet-200 bg-white px-2 py-1 text-violet-900 hover:border-violet-400">{m.titlu} · {candMontaj(m)} · {STARI_MONTAJ[m.stare].nume}</Link>)}{can('montaje') === 'edit' && <Link prefetch={false} href={`/montaje?nou=1&comanda=${comanda}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-violet-800 hover:bg-white"><Plus size={14}/>Planifică un montaj</Link>}</div>;
}
