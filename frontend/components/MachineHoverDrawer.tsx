"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RotateCcw, UserRound, X, EyeOff } from "lucide-react";
import Link from 'next/link';
import { addDays, toLocalDateStr } from "@/lib/calendarWeek";

export default function MachineHoverDrawer({ name, day, top, left, before, after, onExtend, onReset, onDate, onCalendar, onHide, onClose, onEnter, onLeave, renderDay, renderSearch, onStandalone, onExport, busy }: {
  onClose?: () => void;
  onExport?: (day: string) => void;
  name: string; day: string; top: number; left: number; before: number; after: number;
  onExtend: (side: "before" | "after") => void; onReset: () => void; onDate: (day: string) => void;
  onCalendar: () => void; onHide: () => void; onEnter: () => void; onLeave: () => void;
  renderDay: (day: string) => ReactNode; renderSearch: (day: string) => ReactNode;
  onStandalone?: (day: string) => void; busy: boolean;
}) {
  const [searchDay, setSearchDay] = useState(day);
  const columns = useRef<HTMLDivElement>(null);
  const previousRange = useRef({ before, after });
  useEffect(() => {
    const list = columns.current;
    if (list) {
      if (after > previousRange.current.after) list.scrollLeft = list.scrollWidth;
      else if (before > previousRange.current.before || before + after === 0) list.scrollLeft = 0;
    }
    previousRange.current = { before, after };
  }, [before, after]);
  const shift = (delta: number) => toLocalDateStr(addDays(new Date(`${day}T12:00:00`), delta));
  const days = Array.from({ length: before + after + 1 }, (_, index) => shift(index - before));
  const activeSearchDay = days.includes(searchDay) ? searchDay : day;
  return createPortal(<div data-machine-hover-drawer onMouseEnter={onEnter} onMouseLeave={onLeave}
    className="fixed z-[60] pt-1" style={{ top, left: before + after ? "50%" : left, transform: before + after ? "translateX(-50%)" : undefined, width: `min(calc(100vw - 24px), ${(before + after + 1) * 320 + 2}px)` }}>
    <div className="rounded border border-indigo-200 bg-white shadow-xl">
      <div className="flex flex-wrap items-center gap-2 border-b bg-indigo-50 px-2 py-2 text-xs">
        <b data-ui-type="calendarMachine" className="truncate">{name}</b>
        <button type="button" onClick={onCalendar} className="inline-flex items-center gap-1 font-bold text-indigo-700"><CalendarDays size={14} /> Calendar departament</button>
        <button type="button" aria-label="Resetează zilele departamentului" onClick={onReset} className="inline-flex items-center gap-1 text-indigo-700"><RotateCcw size={13} /> Reset</button>
        <Link href={`/operator?utilaj=${encodeURIComponent(name)}`} aria-label={`Deschide modul operator: ${name}`} title={`Mod operator · ${name}`} className="shrink-0 rounded border border-indigo-200 bg-white p-1 text-indigo-700 hover:bg-indigo-100"><UserRound size={14} /></Link>
        <button type="button" disabled={busy} aria-label={`Ascunde ${name} din bară`} onClick={onHide} className="ml-auto"><EyeOff size={14} /></button>
        {onClose && <button type="button" aria-label="Închide fereastra departamentului" onClick={onClose}><X size={15}/></button>}
      </div>
      <div ref={columns} data-calendar-scrollable className="flex overflow-x-auto overscroll-contain">
        {days.map((date, index) => {
          const offset = index - before;
          return <div key={date} data-machine-drawer-day={date} className="w-80 min-w-0 shrink-0 border-r last:border-r-0" style={{ width: before + after ? 320 : "100%" }}>
            <div data-calendar-scrollable className="overflow-y-auto overscroll-contain" style={{ maxHeight: `min(65vh, calc(100dvh - ${top + 58}px))` }}>
              <div className="sticky top-0 z-10 space-y-2 border-b bg-indigo-50 p-2">
                <div className="flex items-center justify-between gap-1">
                  <button type="button" aria-label="Adaugă o zi în trecut" title="Arată încă o zi în trecut" className="border border-indigo-200 bg-white p-1 text-indigo-700" onClick={() => onExtend("before")}><Plus size={14} /></button>
                  {offset === 0 ? <>
                    <button type="button" aria-label="Ziua anterioară" onClick={() => onDate(shift(-1))}><ChevronLeft size={15} /></button>
                    <input aria-label={`Data pentru ${name}`} type="date" value={day} onChange={(event) => { if (event.target.value) onDate(event.target.value); }} className="min-w-0 rounded border px-1 py-1 text-xs" />
                    <button type="button" aria-label="Ziua următoare" onClick={() => onDate(shift(1))}><ChevronRight size={15} /></button>
                  </> : <b className="text-xs">{new Date(`${date}T12:00:00`).toLocaleDateString("ro-RO", { weekday: "short", day: "2-digit", month: "2-digit" })}</b>}
                  <button type="button" aria-label="Adaugă o zi în viitor" title="Arată încă o zi în viitor" className="border border-indigo-200 bg-white p-1 text-indigo-700" onClick={() => onExtend("after")}><Plus size={14} /></button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  {onStandalone && <button type="button" disabled={busy} onClick={() => onStandalone(date)} className="inline-flex items-center gap-1 font-bold text-indigo-700"><Plus size={13} /> Task fără comandă</button>}
                  {onExport && <button type="button" disabled={busy} onClick={() => onExport(date)} className="rounded border border-indigo-200 bg-white px-2 py-1 font-bold text-indigo-700">PDF</button>}
                  <button type="button" onClick={() => { setSearchDay(date); }} className="ml-auto text-indigo-700 underline">Caută comandă</button>
                </div>
              </div>
              {date === activeSearchDay && <div className="border-b bg-indigo-50 px-2 pb-2">{renderSearch(date)}</div>}
              {renderDay(date)}
            </div>
          </div>;
        })}
      </div>
    </div>
  </div>, document.body);
}
