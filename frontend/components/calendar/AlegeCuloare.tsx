"use client";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Palette } from 'lucide-react';
import { useLegenda } from '@/hooks/useLegendaCalendar';
import { FARA_CULOARE, nuante } from '@/lib/calendarLegenda';

const opreste = (e: { stopPropagation: () => void }) => e.stopPropagation();
/** Culoarea se alege direct de pe cartonaș, fără să se deschidă editorul. */
export default function AlegeCuloare({ valoare, onAlege, className, marime }: { valoare?: string; onAlege: (id: string) => void; className: string; marime: number }) {
  const [deschis, setDeschis] = useState(false), buton = useRef<HTMLButtonElement>(null), lista = useRef<HTMLDivElement>(null), legenda = useLegenda();
  useLayoutEffect(() => {
    const l = lista.current, b = buton.current?.getBoundingClientRect(); if (!deschis || !l || !b) return;
    l.style.left = `${Math.max(8, Math.min(b.left, innerWidth - l.offsetWidth - 8))}px`; l.style.top = `${Math.max(8, b.bottom + l.offsetHeight + 12 > innerHeight ? b.top - l.offsetHeight - 4 : b.bottom + 4)}px`;
    (l.querySelector<HTMLElement>('[aria-checked=true]') || l.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }, [deschis]);
  useEffect(() => {
    if (!deschis) return;
    const afara = (e: Event) => { if (!lista.current?.contains(e.target as Node) && !buton.current?.contains(e.target as Node)) setDeschis(false); }, tasta = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopImmediatePropagation(); setDeschis(false); buton.current?.focus(); };
    document.addEventListener('pointerdown', afara, true); document.addEventListener('scroll', afara, true); window.addEventListener('keydown', tasta, true);
    return () => { document.removeEventListener('pointerdown', afara, true); document.removeEventListener('scroll', afara, true); window.removeEventListener('keydown', tasta, true); };
  }, [deschis]);
  return <span className="contents" onClick={opreste} onPointerDown={opreste} onKeyDown={opreste} onContextMenu={opreste} onMouseMove={opreste}>
    <button ref={buton} type="button" aria-label="Schimbă culoarea" title="Schimbă culoarea" aria-haspopup="menu" aria-expanded={deschis} onClick={() => setDeschis(v => !v)} className={className}><Palette size={marime}/></button>
    {deschis && createPortal(<div ref={lista} role="menu" aria-label="Culoarea cartonașului" className="fixed z-[80] max-h-[70dvh] w-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 text-slate-800 shadow-xl">
      {[{ id: '', nume: 'Fără culoare', culoare: '' }, ...legenda].map(c => { const n = c.culoare ? nuante(c.culoare) : FARA_CULOARE, ales = (valoare || '') === c.id;
        return <button key={c.id || 'fara'} type="button" role="menuitemradio" aria-checked={ales} onClick={() => { setDeschis(false); if (!ales) onAlege(c.id); }} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"><span aria-hidden="true" className="h-4 w-4 shrink-0 rounded border" style={{ background: n.fundal, borderColor: c.culoare || '#cbd5e1' }}/><span className="min-w-0 flex-1 truncate">{c.nume}</span>{ales && <Check size={15} className="shrink-0 text-indigo-600"/>}</button>; })}
    </div>, document.body)}
  </span>;
}
