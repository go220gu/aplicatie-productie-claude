"use client";
import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import useCompactCalendar from '@/hooks/useCompactCalendar';
export default function CalendarDesktopHeader({ children, help, range, onPrevious, onCurrent, onNext }: { children: ReactNode|((help:ReactNode)=>ReactNode); help?:ReactNode; range: string; onPrevious: () => void; onCurrent: () => void; onNext: () => void }) {
  const { compact, portrait } = useCompactCalendar(), [open, setOpen] = useState(false);
  const content=typeof children==='function'?children(compact?null:help):children;
  if (!compact) return content;
  return <div data-calendar-desktop-header className="shrink-0 border-b bg-white"><div data-tour="calendar-navigation" className={`flex min-w-0 items-center gap-1 px-2 py-1 text-xs ${portrait ? 'pl-12 min-h-11' : ''}`}><button aria-label="Săptămâna anterioară" onClick={onPrevious} className="border p-1"><ChevronLeft size={13}/></button><button onClick={onCurrent} className="border px-2 py-1">Azi</button><button aria-label="Săptămâna următoare" onClick={onNext} className="border p-1"><ChevronRight size={13}/></button><span className="mx-1 min-w-0 flex-1 truncate font-semibold">{range}</span>{help}<button data-tour="calendar-controls" aria-expanded={open} onClick={() => setOpen(value => !value)} className="ml-auto inline-flex items-center gap-1 border px-2 py-1">Controale<ChevronDown size={12}/></button></div><div hidden={!open}>{content}</div></div>;
}
