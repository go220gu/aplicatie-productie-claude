"use client";

import { useState, type ReactNode, type WheelEventHandler } from "react";
import { CircleHelp, Palette } from 'lucide-react';
import useCompactCalendar from '@/hooks/useCompactCalendar';
import { useLegenda } from '@/hooks/useLegendaCalendar';
import { nuante } from '@/lib/calendarLegenda';
import { MIC } from '@/components/calendar/stil';
import { Dialog } from '@/components/ui/Baza';

const AJUTOR: readonly (readonly [string, string])[] = [
  ['Click pe un cartonaș', 'îl deschide pentru editare.'], ['Trage', 'mută lucrarea pe altă zi, pe alt loc sau pe un departament.'], ['Shift și trage', 'face o copie. Pe o zi vecină copia este aliniată; între departamente se deschide pentru editare și se creează la Salvează.'],
  ['Treci peste un departament sau peste „În așteptare”', 'se deschide sertarul lui.'], ['Paleta de pe cartonaș', 'îi alege culoarea. Aplicația nu o schimbă niciodată singură.'], ['Bifa', 'marchează livrarea.'], ['Pinul', 'ține lucrarea sus.'], ['Butonul + din dreapta zilelor', 'arată sâmbăta și duminica.'],
  ['Click dreapta', 'deschide meniul comenzii.'], ['Ctrl sau ⌘ și mouse-ul peste cartonaș', 'arată articolele și observațiile.'], ['Săgeata ↗ de pe cartonaș', 'se trage în altă fereastră de calendar; un loc ocupat este ocolit.'],
  ['Reglajele de pe lucrare', 'deschid progresul, Gata sau Redeschide și semnalarea unei probleme.'], ['Esc de două ori', 'te duce la pagina ta de start.'],
];
export default function CalendarToolbar({ children, controls, shiftDown, readOnly, busy, onWheel, onCulori }: {
  children: ReactNode; controls?: ReactNode; shiftDown: boolean; readOnly: boolean; busy: boolean; onWheel?: WheelEventHandler<HTMLDivElement>; onCulori?: () => void;
}) {
  const { compact } = useCompactCalendar(), legenda = useLegenda(), [expanded, setExpanded] = useState(false), [ajutor, setAjutor] = useState(false);
  const stare = shiftDown ? 'Mod copiere' : busy ? 'Se salvează…' : readOnly ? 'Doar vizualizare' : '';
  return <div data-calendar-toolbar className="relative z-30 shrink-0 bg-slate-100 pb-1.5" onWheel={onWheel}>
    {compact && <div className="flex items-center gap-2 pb-1"><button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className={MIC}>{expanded ? 'Ascunde legenda' : 'Legendă'}</button>{controls && <div className="ml-auto">{controls}</div>}</div>}
    <div hidden={compact && !expanded}><div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1.5">
      <ul aria-label="Legendă calendar" className="flex min-w-0 flex-1 basis-80 flex-nowrap items-center gap-x-3 gap-y-1 overflow-x-auto text-[13px] text-slate-800 sm:flex-wrap">{legenda.map(c => <li key={c.id} className="inline-flex shrink-0 items-center gap-1.5"><span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-sm border" style={{ background: nuante(c.culoare).fundal, borderColor: c.culoare }}/>{c.nume}</li>)}
        {onCulori && <li className="shrink-0"><button type="button" title="Alege culorile și ce înseamnă fiecare" onClick={onCulori} className={MIC}><Palette size={13}/>Culori</button></li>}</ul>
      <div className="flex shrink-0 items-center gap-2">{stare && <span role="status" className={`text-[12px] ${shiftDown ? 'font-semibold text-indigo-700' : 'text-slate-500'}`}>{stare}</span>}<button type="button" onClick={() => setAjutor(true)} className={MIC}><CircleHelp size={13}/>Ajutor</button>{controls && !compact && controls}</div>
    </div></div>{children}
    {ajutor && <Dialog titlu="Cum lucrezi în calendar" onInchide={() => setAjutor(false)}><dl className="space-y-2.5 text-sm">{AJUTOR.map(([a, b]) => <div key={a}><dt className="font-medium text-slate-900">{a}</dt><dd className="text-slate-600">{b}</dd></div>)}</dl></Dialog>}
  </div>;
}
