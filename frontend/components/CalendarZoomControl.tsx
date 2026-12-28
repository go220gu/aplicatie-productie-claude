"use client";

export default function CalendarZoomControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div data-tour="calendar-zoom" className="inline-flex items-center gap-1.5 text-[11px] text-slate-500" onWheel={event => event.stopPropagation()}>
    <span>Zoom</span><input type="range" min={60} max={120} step={5} value={value} aria-label="Zoom calendar" aria-valuetext={`${value}%`}
      onChange={event => onChange(Number(event.target.value))} className="h-4 w-20 cursor-pointer accent-indigo-600 sm:w-24"/>
    <button type="button" onClick={event => { event.preventDefault(); onChange(100); }} aria-label="Resetează zoom-ul calendarului la 100%" title="Revino la 100%"
      className="h-7 w-11 rounded-md border border-slate-200 bg-white text-center font-medium tabular-nums text-slate-600 hover:bg-slate-50">{value}%</button>
  </div>;
}
