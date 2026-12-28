"use client";
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { Card, dataRo, oraRo } from '@/components/ui/Baza';

const NUME = { cerere_devizata: 'Cerere devizată', oferta_trimisa: 'Ofertă trimisă', necesar_trimis: 'Necesar trimis la aprovizionare' };
type Rand = { id: string; eveniment: keyof typeof NUME; curs: number; data_curs: string; sursa: string; created: string };
/** Cursul euro valabil în ziua fiecărui preț; se scrie singur și nu se mai schimbă. */
export default function IstoricCurs({ cerere = '', comanda = '' }: { cerere?: string; comanda?: string }) {
  const { date } = useDate(() => pb.collection('curs_istoric').getFullList<Rand>({ filter: [cerere && pb.filter('cerere={:c}', { c: cerere }), comanda && pb.filter('comanda={:c}', { c: comanda })].filter(Boolean).join(' || '), sort: '-created', requestKey: null }), ['curs_istoric'], cerere + comanda);
  if (!date?.length) return null;
  return <Card titlu="Cursul euro reținut" fara><ul className="divide-y divide-slate-100">{date.map(r => <li key={r.id} className="flex items-baseline justify-between gap-3 px-5 py-2.5 text-sm"><span className="min-w-0"><span className="block text-slate-800">{NUME[r.eveniment]}</span><span className="text-xs text-slate-500">{oraRo(r.created)} · {r.sursa === 'BNR' ? `BNR ${dataRo(r.data_curs)}` : r.sursa === 'manual' ? 'scris manual' : 'din setări'}</span></span><strong className="tabular-nums text-slate-900">{r.curs.toLocaleString('ro-RO', { minimumFractionDigits: 4 })}</strong></li>)}</ul></Card>;
}
