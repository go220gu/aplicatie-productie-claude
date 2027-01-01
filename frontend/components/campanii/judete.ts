"use client";
import { useEffect, useState } from 'react';
import type { Judet } from '@/lib/campanii/zone';

let gata: Promise<Judet[]> | null = null;
/** Contururile județelor, aduse numai când le folosește cineva. */
export function useJudete(activ: boolean): Judet[] | null {
  const [l, setL] = useState<Judet[] | null>(null); useEffect(() => { if (!activ) return; let viu = true; gata ??= import('@/lib/campanii/judete.json').then(m => m.default as unknown as Judet[]); gata.then(x => { if (viu) setL(x); }).catch(() => { gata = null; }); return () => { viu = false; }; }, [activ]); return l;
}
