"use client";

import { useState, type ReactNode, type WheelEventHandler } from "react";
import useCompactCalendar from '@/hooks/useCompactCalendar';
import { CALENDAR_COLOR_LEGEND } from "@/lib/calendarWeek";

export default function CalendarToolbar({ children, controls, shiftDown, readOnly, busy, onWheel }: {
  children: ReactNode; controls?: ReactNode; shiftDown: boolean; readOnly: boolean; busy: boolean; onWheel?: WheelEventHandler<HTMLDivElement>;
}) {
  const { compact } = useCompactCalendar(), [expanded, setExpanded] = useState(false);
  return <div data-calendar-toolbar className="relative z-30 shrink-0 bg-slate-100 pb-1" onWheel={onWheel}>
    {compact && <div className="flex items-center gap-2 px-1"><button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="border bg-white px-2 py-0.5 text-[10px]">{expanded ? 'Ascunde legenda și ajutorul' : 'Legendă / ajutor'}</button>{controls && <div className="ml-auto">{controls}</div>}</div>}
    <div hidden={compact && !expanded}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 pb-1 text-[10px] leading-tight text-slate-500">
      <span className="hidden sm:inline">Click: editează · Trage: mută · Shift + drag: clonă</span>
      <details className="relative">
        <summary className="cursor-pointer font-semibold text-indigo-700">Ajutor</summary>
        <div className="absolute left-0 top-full z-50 mt-1 w-72 rounded border border-slate-200 bg-white p-3 text-xs leading-relaxed shadow-lg">
          <p>Shift + drag pe zi vecină creează o clonă aliniată.</p>
          <p>Shift + drag de pe un departament pe altul deschide o copie pentru editare. Copia se creează când apeși Salvează.</p>
          <p>✓: livrat · pin: fixează sus · +: arată sâmbătă și duminică.</p>
          <p>Treci peste „În așteptare” sau un departament pentru a deschide sertarul.</p>
          <p>Click dreapta: meniu comandă · Ctrl/⌘ + hover: articole și observații.</p>
          <p>↗ pe cartonaș: trage în altă fereastră de calendar. Shift: clonă. Un slot ocupat este ocolit.</p>
          <p>Iconița de reglaje de pe lucrare deschide progresul, Gata / Redeschide și semnalarea unei probleme. În calendarul principal alegi operația de pe departamentul dorit.</p>
          <p>Sloturile se adaugă automat când le umpli.</p>
          <p>Esc, Esc: pagina ta de start (două apăsări rapide).</p>
        </div>
      </details>
      {shiftDown && <b className="text-indigo-600">Mod clonă</b>}
      {readOnly && <span>Doar vizualizare</span>}
      {busy && <span>Se salvează…</span>}
      {controls && !compact && <div className="ml-auto flex shrink-0 items-center">{controls}</div>}
    </div>
    <div aria-label="Legendă calendar" className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-x-2 gap-y-0.5 px-1 pb-1 text-[10px] leading-tight text-slate-600">
      <span className="font-bold text-slate-500">Legendă</span>
      {CALENDAR_COLOR_LEGEND.map((item) => <span key={item.id} className="inline-flex shrink-0 items-center gap-1">
        <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border ${item.swatch} ${item.border}`} aria-hidden />
        <span>{item.label}</span>
      </span>)}
    </div>
    </div>{children}
  </div>;
}
