"use client";
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { Card, oraRo } from '@/components/ui/Baza';

export default function Istoric({ entitate, id }: { entitate: string; id: string }) {
  const { date } = useDate(() => pb.collection('jurnal').getList<{ id: string; descriere: string; actor_nume: string; created: string }>(1, 60, { filter: pb.filter('entitate={:entitate} && entitate_id={:id}', { entitate, id }), sort: '-created', requestKey: null }), ['jurnal'], id);
  if (!date?.items.length) return null;
  return <Card ancora="istoric" titlu="Istoric"><ol className="max-h-80 space-y-3 overflow-y-auto">{date.items.map(x => <li key={x.id} className="border-l-2 border-slate-200 pl-3 text-sm"><p className="break-words text-slate-700">{x.descriere}</p><p className="mt-0.5 text-xs text-slate-500">{x.actor_nume} · {oraRo(x.created)}</p></li>)}</ol></Card>;
}
