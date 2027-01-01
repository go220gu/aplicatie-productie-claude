import { useEffect, useRef } from 'react';

// Ferestrele deschise acum, în ordinea deschiderii: Escape o închide numai pe ultima.
const deschise: symbol[] = [];

/** Escape închide fereastra de deasupra. Fereastra are nevoie și de role="dialog", altfel scurtătura „Înapoi” părăsește pagina. */
export function useEscape(inchide: () => void, activ = true) {
  const ultima = useRef(inchide);
  useEffect(() => { ultima.current = inchide; }, [inchide]);
  useEffect(() => {
    if (!activ) return;
    const id = Symbol();
    deschise.push(id);
    const tasta = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || deschise.at(-1) !== id || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      ultima.current();
    };
    window.addEventListener('keydown', tasta);
    return () => { window.removeEventListener('keydown', tasta); deschise.splice(deschise.indexOf(id), 1); };
  }, [activ]);
}

/** Aceeași regulă pentru ferestrele scrise direct în pagină: se pune în interiorul lor. */
export function EscapeInchide({ inchide }: { inchide: () => void }) { useEscape(inchide); return null; }
