"use client";

export default function CalendarZoomControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div data-tour="calendar-zoom" className="inline-flex items-center gap-1.5 text-[10px] text-slate-500" onWheel={event => event.stopPropagation()}>
    <span>Zoom</span><input type="range" min={60} max={120} step={5} value={value} aria-label="Zoom calendar" aria-valuetext={`${value}%`}
      onChange={event => onChange(Number(event.target.value))} className="h-4 w-20 cursor-pointer accent-indigo-600 sm:w-24"/>
    <button type="button" onClick={event => { event.preventDefault(); onChange(100); }} aria-label="Resetează zoom-ul calendarului la 100%" title="Revino la 100%"
      className="w-9 rounded border border-slate-200 bg-white px-1 py-0.5 text-center font-semibold tabular-nums hover:bg-indigo-50">{value}%</button>
  </div>;
}
