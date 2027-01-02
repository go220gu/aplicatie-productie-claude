"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Anunt = { id: number; text: string; anuleaza?: () => unknown };
const EVENIMENT = 'craftelis-anunt'; let numar = 0;
export const TIMP_ANULARE = 6000;
/** Spune pe scurt ce s-a făcut. Cu „anuleaza”, lasă șase secunde pentru răzgândire. */
export function anunta(text: string, anuleaza?: () => unknown) {
  window.dispatchEvent(new CustomEvent<Anunt>(EVENIMENT, { detail: { id: ++numar, text, anuleaza } }));
}
/** Un singur loc pentru anunțuri, jos pe mijloc, montat o dată pentru toată aplicația. */
export default function Anunturi() {
  const [a, setA] = useState<Anunt | null>(null), [lucreaza, setLucreaza] = useState(false), ceas = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const porneste = () => { clearTimeout(ceas.current); ceas.current = setTimeout(() => setA(null), TIMP_ANULARE); };
  useEffect(() => {
    const nou = (e: Event) => { setLucreaza(false); setA((e as CustomEvent<Anunt>).detail); clearTimeout(ceas.current); ceas.current = setTimeout(() => setA(null), TIMP_ANULARE); };
    window.addEventListener(EVENIMENT, nou); return () => { window.removeEventListener(EVENIMENT, nou); clearTimeout(ceas.current); };
  }, []);
  // Sub o fereastră modală, restul paginii nu primește click: anunțul se mută în ea cât timp este deschisă.
  const [gazda, setGazda] = useState<Element | null>(null);
  useEffect(() => {
    if (!a) return; const cauta = () => setGazda([...document.querySelectorAll('dialog:modal')].at(-1) || document.body);
    cauta(); const t = setInterval(cauta, 200); return () => clearInterval(t);
  }, [a]);
  if (!a || !gazda) return null;
  const inapoi = async () => {
    if (!a.anuleaza || lucreaza) return; clearTimeout(ceas.current); setLucreaza(true);
    try { await a.anuleaza(); setA(x => x?.id === a.id ? null : x); }
    catch (e) { setA(x => x?.id === a.id ? { id: a.id, text: e instanceof Error && e.message || 'Anularea nu a reușit. Verifică și schimbă din nou.' } : x); porneste(); }
    finally { setLucreaza(false); }
  };
  return createPortal(<div key={a.id} role="status" data-anunt className="anunt" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onMouseEnter={() => clearTimeout(ceas.current)} onMouseLeave={() => { if (!lucreaza) porneste(); }}>
    <span>{a.text}</span>{a.anuleaza && <button type="button" disabled={lucreaza} onClick={() => void inapoi()}>{lucreaza ? 'Se anulează…' : 'Anulează'}</button>}</div>, gazda);
}
