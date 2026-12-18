"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';

const clamp = (value: number) => Math.max(20, Math.min(65, value));

export default function CalendarOrdersSplit({ children, orders, userId, enabled }: {
  children: ReactNode; orders: ReactNode; userId?: string; enabled: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ y: number; start: number; moved: boolean } | null>(null);
  const [layout, setLayout] = useState({ key: '', size: 0, last: 40 });
  const key = `calendar-orders-split:${userId || 'anonymous'}`;
  const size = layout.key === key ? layout.size : 0;
  const last = layout.key === key ? layout.last : 40;
  useEffect(() => {
    let canceled = false;
    let value = { size: 0, last: 40 };
    try {
      const stored = JSON.parse(localStorage.getItem(key) || 'null');
      if (stored && typeof stored.size === 'number' && Number.isFinite(stored.size)) value = { size: stored.size === 0 ? 0 : clamp(stored.size), last: Number.isFinite(stored.last) ? clamp(stored.last) : 40 };
    } catch { /* Storage may be unavailable. Resizing still works. */ }
    queueMicrotask(() => { if (!canceled) setLayout({ key, ...value }); });
    return () => { canceled = true; };
  }, [key]);
  const change = (value: number, persist = true) => {
    const next = value === 0 ? 0 : clamp(value);
    const state = { key, size: next, last: next || last };
    setLayout(state);
    if (persist) { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* Session-only layout. */ } }
  };
  return <div ref={container} data-calendar-orders-split className="flex min-h-0 flex-1 flex-col overflow-hidden">
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    {enabled && <>
      <div role="separator" tabIndex={0} aria-label="Înălțimea listei de comenzi" aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={65} aria-valuenow={Math.round(size)} aria-controls="calendar-orders-panel"
        className="relative flex h-7 shrink-0 touch-none select-none items-center justify-center gap-2 border-y border-slate-200 bg-white text-[11px] text-slate-500 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-indigo-500 cursor-row-resize"
        onPointerDown={event => {
          if ((event.target as HTMLElement).closest('button') || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { y: event.clientY, start: size, moved: false };
        }}
        onPointerMove={event => {
          const active = gesture.current; if (!active) return;
          const delta = active.y - event.clientY;
          if (Math.abs(delta) > 4) active.moved = true;
          if (!active.moved) return;
          const next = active.start + delta / Math.max(1, container.current?.clientHeight || 1) * 100;
          change(next < 12 ? 0 : next, false);
        }}
        onPointerUp={event => {
          const active = gesture.current; if (!active) return;
          gesture.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          change(active.moved ? size : size ? 0 : last);
        }}
        onPointerCancel={() => { if (gesture.current) change(gesture.current.start); gesture.current = null; }}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return;
          if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
          event.preventDefault(); event.stopPropagation();
          change(event.key === 'Home' ? 0 : event.key === 'End' ? 65 : event.key === 'ArrowUp' ? (size || 15) + 5 : event.key === 'ArrowDown' ? size <= 20 ? 0 : size - 5 : size ? 0 : last);
        }}>
        <GripHorizontal size={14}/><span>Comenzi</span>
        <button type="button" aria-expanded={enabled && size > 0} aria-controls="calendar-orders-panel" aria-label={size ? 'Ascunde lista de comenzi' : 'Deschide lista de comenzi'} title="Click: deschide/închide · Trage separatorul: redimensionează"
          onClick={() => change(size ? 0 : last)} className="rounded p-0.5 hover:bg-indigo-100">{size ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}</button>
      </div>
      {size > 0 && <section id="calendar-orders-panel" aria-label="Comenzi pentru programare" data-calendar-scrollable className="min-h-0 shrink-0 overflow-hidden" style={{ flexBasis: `${size}%` }}>{orders}</section>}
    </>}
  </div>;
}
