"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';

/** Valorile comerciale ale firmei. Cursul 0 înseamnă „nesetat”: ecranele cer valoarea, nu inventează una. */
export type SetariFirma = { tva: number; curs: number; moneda: 'RON' | 'EUR' };
export const citesteSetariFirma = async (): Promise<SetariFirma> => {
  const s = (await pb.collection('app_settings').getList(1, 1, { requestKey: null })).items[0];
  return { tva: Number.isFinite(s?.cota_tva) ? Number(s.cota_tva) : 21, curs: Number(s?.curs_eur) || 0, moneda: s?.moneda_implicita === 'EUR' ? 'EUR' : 'RON' };
};
export function useSetariFirma() {
  const [s, setS] = useState<SetariFirma | null>(null);
  useEffect(() => { let viu = true; citesteSetariFirma().then(x => { if (viu) setS(x); }).catch(() => {}); return () => { viu = false; }; }, []);
  return s;
}
