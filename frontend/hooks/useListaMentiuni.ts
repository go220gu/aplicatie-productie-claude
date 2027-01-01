import { useState, type KeyboardEvent } from 'react';
import { tastaMentiuni } from '@/lib/mentiuni';

/** Alegerea unui coleg din lista deschisă cu @. `tasta` întoarce true când tasta a fost a listei, deci mesajul nu se trimite. */
export function useListaMentiuni(deschisa: boolean, nume: readonly string[], cautat: string, alege: (nume: string) => void, inchide: () => void) {
  const [ales, setAles] = useState({ cautat, la: 0 });
  const activ = ales.cautat === cautat ? Math.min(ales.la, Math.max(0, nume.length - 1)) : 0;
  const tasta = (e: KeyboardEvent) => {
    if (!deschisa || e.nativeEvent.isComposing) return false;
    const r = tastaMentiuni(e.key, e.shiftKey, nume, activ, cautat);
    if (!r) return false;
    e.preventDefault(); e.stopPropagation();
    if (r.fel === 'muta') setAles({ cautat, la: r.la }); else if (r.fel === 'alege') alege(nume[r.la]); else inchide();
    return true;
  };
  return { activ, tasta };
}
/** Ține rândul ales la vedere când lista e mai lungă decât fereastra ei. */
export const laVedere = (activ: boolean) => (e: HTMLElement | null) => { if (activ) e?.scrollIntoView({ block: 'nearest' }); };
