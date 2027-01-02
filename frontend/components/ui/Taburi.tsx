"use client";
import { useEffect, useRef, type HTMLAttributes } from 'react';

const ALES = ':scope > [aria-selected="true"], :scope > [aria-current="page"], :scope > [aria-pressed="true"]';
/** Rândul de taburi folosit peste tot: o linie sub tabul ales, care alunecă la schimbare. Butoanele rămân ale paginii. */
export default function Taburi({ className = '', children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const rand = useRef<HTMLDivElement>(null), linie = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const r = rand.current, l = linie.current; if (!r || !l) return;
    const aseaza = () => {
      const ales = r.querySelector<HTMLElement>(ALES);
      l.style.opacity = ales ? '1' : '0'; if (!ales || !ales.offsetWidth) return;
      // Prima așezare se face fără alunecare; după ea, linia se mișcă.
      if (!l.dataset.pus) { l.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { l.style.transition = ''; l.dataset.pus = '1'; })); }
      l.style.left = `${ales.offsetLeft}px`; l.style.width = `${ales.offsetWidth}px`;
    };
    aseaza();
    const marime = new ResizeObserver(aseaza), stare = new MutationObserver(aseaza);
    marime.observe(r); for (const copil of r.children) if (copil !== l) marime.observe(copil);
    stare.observe(r, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-pressed'] });
    return () => { marime.disconnect(); stare.disconnect(); };
  }, []);
  return <div role="tablist" {...rest} ref={rand} className={`taburi ${className}`}>{children}<span ref={linie} aria-hidden="true" role="presentation" className="taburi-linie"/></div>;
}
