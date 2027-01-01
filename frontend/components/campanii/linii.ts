"use client";
import { useEffect, useMemo, useState } from 'react';
import { apel } from '@/lib/apel';
import type { PlanEchipa } from '@/lib/campanii/tipuri';

type Linii = [number, number][][];
/** Drumurile unei echipe, aduse de pe server. `cheie` este „echipa|momentul calculului”; goală înseamnă niciun traseu. */
export function useLinii(campanie: string, cheie: string): Linii | null {
  const [s, setS] = useState<{ cheie: string; l: Linii }>({ cheie: '', l: [] });
  useEffect(() => { if (!cheie) return; let viu = true; apel<{ linii: Linii }>(`/api/campanii/${campanie}/trasee/${cheie.split('|')[0]}`).then(r => { if (viu) setS({ cheie, l: r.linii }); }).catch(() => {}); return () => { viu = false; }; }, [campanie, cheie]); return cheie && s.cheie === cheie ? s.l : null;
}
/** Traseul ales sau, cu `ales` negativ, toate traseele echipei. */
export const useTraseuHarta = (pe: PlanEchipa | undefined, linii: Linii | null, ales: number) => useMemo(() => pe ? { linii: (linii || []).filter((_, i) => ales < 0 || i === ales), opriri: pe.trasee.flatMap((t, i) => ales < 0 || i === ales ? t.opriri : []) } : null, [pe, linii, ales]);
