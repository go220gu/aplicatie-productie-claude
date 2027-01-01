"use client";
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import type { StareCont } from '@/lib/cont';

const LIBERE = /^\/(cont|login|instalare|setup|acces)(\/|$)/;
/** Când administratorul cere conturi verificate, colegul ajunge întâi la pagina contului. Serverul refuză oricum restul cererilor. */
export default function GardaVerificare() {
  const { user } = useAuth(), cale = usePathname() || '/', id = user?.id, [lipsa, setLipsa] = useState<string | null>(null), muta = !!id && lipsa === id && !LIBERE.test(cale);
  useEffect(() => {
    if (!id) return; let viu = true;
    const citeste = () => pb.send<StareCont>('/api/craftelis/cont/stare', { method: 'GET', cache: 'no-store', requestKey: null }).then(s => { if (viu) setLipsa(s.lipseste ? id : null); }).catch(() => { /* server oprit */ });
    void citeste(); window.addEventListener('focus', citeste); return () => { viu = false; window.removeEventListener('focus', citeste); };
  }, [id, cale]);
  useEffect(() => { document.documentElement.toggleAttribute('data-verificare', !!id && lipsa === id); }, [id, lipsa]);
  useEffect(() => { if (muta) window.location.replace('/cont'); }, [muta]);
  return muta ? <div className="fixed inset-0 z-[300] grid place-items-center bg-slate-50 text-sm text-slate-500" role="status">Se deschide verificarea contului…</div> : null;
}
