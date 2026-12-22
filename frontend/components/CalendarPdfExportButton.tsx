"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Download, LoaderCircle } from 'lucide-react';
import type { CalendarPdfWeekendMode } from '@/lib/calendarPdf';

export type CalendarPdfChoice = { kind: 'week' | 'range'; format: 'a4' | 'a3'; weekendMode?: CalendarPdfWeekendMode; includeShelf?: boolean };
export function restoreCalendarPdfChoice(value: unknown): CalendarPdfChoice {
  const data = value && typeof value === 'object' ? value as Partial<CalendarPdfChoice> : {};
  return { kind: data.kind === 'range' ? 'range' : 'week', format: data.format === 'a3' ? 'a3' : 'a4',
    ...(['always', 'never', 'with-entries'].includes(data.weekendMode || '') ? { weekendMode: data.weekendMode } : {}),
    ...(typeof data.includeShelf === 'boolean' ? { includeShelf: data.includeShelf } : {}) };
}

export default function CalendarPdfExportButton({ choice, busy, disabled, onWeek, onRange }: {
  choice: CalendarPdfChoice; busy: boolean; disabled?: boolean; onWeek: (format: 'a4' | 'a3') => void; onRange: () => void;
}) {
  const [open, setOpen] = useState(false), [position, setPosition] = useState({ top: 0, left: 0 });
  const group = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const menuId = useId(), unavailable = busy || disabled;
  const close = (focus = false) => { setOpen(false); if (focus) trigger.current?.focus(); };
  useLayoutEffect(() => {
    if (!open) return;
    const viewportWidth = Math.min(window.innerWidth, document.documentElement.clientWidth), viewportHeight = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
    const bounds = group.current!.getBoundingClientRect(), width = Math.min(260, viewportWidth - 16), height = menu.current?.offsetHeight || 188;
    const top = bounds.bottom + height + 8 <= viewportHeight ? bounds.bottom + 6 : bounds.top - height - 6;
    setPosition({ left: Math.max(8, Math.min(bounds.right - width, viewportWidth - width - 8)), top: Math.max(8, Math.min(top, viewportHeight - height - 8)) });
    const options = menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    options?.[choice.kind === 'range' ? 2 : choice.format === 'a3' ? 1 : 0]?.focus();
  }, [open, choice.kind, choice.format]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { const node = event.target as Node; if (!group.current?.contains(node) && !menu.current?.contains(node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(true); } };
    const scroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) close(); };
    const resize = () => close();
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', scroll, true); window.addEventListener('resize', resize);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', resize); };
  }, [open]);
  const options = [
    { label: 'PDF A4', help: 'Săptămâna de referință · include În așteptare', selected: choice.kind === 'week' && choice.format === 'a4', run: () => onWeek('a4') },
    { label: 'PDF A3', help: 'Săptămâna de referință · include În așteptare', selected: choice.kind === 'week' && choice.format === 'a3', run: () => onWeek('a3') },
    { label: 'PDF pe interval…', help: 'Alege perioada, formatul și zilele de weekend', selected: choice.kind === 'range', run: onRange },
  ];
  return <div ref={group} data-tour="calendar-pdf" className="inline-flex shrink-0 rounded-[3px] bg-slate-800 text-white">
    <button type="button" disabled={unavailable} onClick={() => choice.kind === 'range' ? onRange() : onWeek(choice.format)}
      className="inline-flex items-center gap-1.5 rounded-l-[3px] px-2 py-1.5 text-xs font-bold hover:bg-slate-900 disabled:opacity-50"
      title={choice.kind === 'range' ? 'Deschide configurarea exportului pe interval' : `Exportă săptămâna de referință în PDF ${choice.format.toUpperCase()}, cu sertarul În așteptare`}
      aria-label={choice.kind === 'range' ? 'Configurează exportul PDF pe interval' : `Exportă PDF ${choice.format.toUpperCase()}`}>
      {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}<span>{busy ? 'Se exportă…' : 'Exportă PDF'}</span>
      {!busy && <span className="rounded bg-white/15 px-1 text-[10px] font-semibold">{choice.kind === 'range' ? 'interval' : choice.format.toUpperCase()}</span>}
    </button>
    <button ref={trigger} type="button" disabled={unavailable} aria-label="Opțiuni export PDF" aria-haspopup="menu" aria-expanded={open && !unavailable} aria-controls={open ? menuId : undefined}
      title="Alege A4, A3 sau un interval" onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); } }}
      className="inline-flex min-w-8 items-center justify-center rounded-r-[3px] border-l border-white/20 px-1.5 py-1.5 hover:bg-slate-900 disabled:opacity-50"><ChevronDown size={15} /></button>
    {open && !unavailable && createPortal(<div ref={menu} id={menuId} role="menu" aria-label="Formate export PDF" data-shortcut-capture="true"
      className="fixed z-[80] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 text-slate-800 shadow-xl"
      style={{ top: position.top, left: position.left, width: 'min(260px, calc(100vw - 16px))' }}
      onKeyDown={event => { const items = [...menu.current!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')], index = items.indexOf(document.activeElement as HTMLButtonElement); let next = -1;
        if (event.key === 'ArrowDown') next = (index + 1) % items.length; if (event.key === 'ArrowUp') next = (index + items.length - 1) % items.length;
        if (event.key === 'Home') next = 0; if (event.key === 'End') next = items.length - 1;
        if ((event.key === 'Enter' || event.key === ' ') && index >= 0) { event.preventDefault(); items[index].click(); }
        if (next >= 0) { event.preventDefault(); items[next].focus(); } if (event.key === 'Tab') close();
      }}>
      {options.map(option => <button key={option.label} type="button" role="menuitem" onClick={() => { close(true); option.run(); }}
        className="flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left hover:bg-slate-100 focus:bg-indigo-50 focus:outline-none">
        <span className="mt-0.5 w-4 shrink-0 text-indigo-600">{option.selected && <Check size={14} />}</span><span><span className="block text-xs font-semibold">{option.label}</span><span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">{option.help}</span></span>
      </button>)}
    </div>, document.body)}
  </div>;
}
