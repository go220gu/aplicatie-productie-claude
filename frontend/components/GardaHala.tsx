"use client";
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';

const PERMISE = /^\/(hala|login|cont|semnaleaza|instalare|relevee|montaje|operator|acces|campanii\/teren)(\/|$)/;
export const doarHala = (roluri: unknown) => Array.isArray(roluri) && roluri.length > 0 && roluri.every(r => r === 'productie_hala');
/** Utilizatorii de producție hală lucrează numai în Mod Hală și în ecranele deschise din el, oricum ar ajunge la altă adresă. */
export default function GardaHala() {
  const { user } = useAuth(), cale = usePathname(), router = useRouter(), muta = doarHala(user?.roluri) && !PERMISE.test(cale || '/');
  useEffect(() => { if (muta) router.replace('/hala'); }, [muta, router]);
  return muta ? <div className="fixed inset-0 z-[300] grid place-items-center bg-slate-50 text-sm text-slate-500" role="status">Se deschide Mod Hală…</div> : null;
}
