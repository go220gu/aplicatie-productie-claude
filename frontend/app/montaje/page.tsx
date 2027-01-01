"use client";
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import FisaMontaj from '@/components/montaje/FisaMontaj';
import FormularMontaj from '@/components/montaje/FormularMontaj';
import ListaMontaje from '@/components/montaje/ListaMontaje';
import { Avertizare, Pagina, SeIncarca } from '@/components/ui/Baza';
import { usePermissions } from '@/hooks/usePermissions';
import { esteMontaj } from '@/lib/montaje';

function Continut() {
  const q = useSearchParams(), router = useRouter(), { can, loading } = usePermissions(), id = q.get('id'), comanda = q.get('comanda') || undefined;
  if (esteMontaj(id)) return <FisaMontaj key={id} id={id}/>;
  if (q.get('nou')) return <Pagina titlu="Montaj nou" ghid="montaje" inapoi={{ href: '/montaje', nume: 'Montaje' }}>{loading ? <SeIncarca/> : can('montaje') !== 'edit' ? <Avertizare ton="red">Nu ai dreptul să programezi montaje.</Avertizare> : <FormularMontaj comanda={comanda} onRenunta={() => router.push(comanda ? `/comenzi/${comanda}` : '/montaje')} onGata={nou => router.replace(`/montaje?id=${nou}`)}/>}</Pagina>;
  return <ListaMontaje mele={q.get('mele') === '1'}/>;
}
export default function Montaje() { return <Suspense fallback={<SeIncarca/>}><Continut/></Suspense>; }
