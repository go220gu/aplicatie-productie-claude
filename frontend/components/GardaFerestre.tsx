"use client";
import { useEffect } from 'react';
import { clicStrain, esteFundal } from '@/lib/gardaFerestre';

/** O singură regulă pentru toate ferestrele aplicației, și pentru cele care vor mai fi adăugate. */
export default function GardaFerestre() {
  useEffect(() => {
    let jos: EventTarget | null = null, sus: EventTarget | null = null;
    const apasa = (e: PointerEvent) => { jos = e.target; sus = null; }, ridica = (e: PointerEvent) => { sus = e.target; };
    const clic = (e: MouseEvent) => {
      const t = e.target, j = jos, s = sus; jos = sus = null;
      if (!(t instanceof HTMLElement) || !j || j === t && (!s || s === t)) return;
      const fundal = esteFundal(t), semn = { fundal }, ca = (x: EventTarget | null) => x === t ? semn : x;
      if (clicStrain(semn, ca(j), ca(s))) { e.stopImmediatePropagation(); e.preventDefault(); }
    };
    window.addEventListener('pointerdown', apasa, true); window.addEventListener('pointerup', ridica, true); window.addEventListener('click', clic, true);
    return () => { window.removeEventListener('pointerdown', apasa, true); window.removeEventListener('pointerup', ridica, true); window.removeEventListener('click', clic, true); };
  }, []);
  return null;
}
