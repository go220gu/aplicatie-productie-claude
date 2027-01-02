"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";

const WIDTH_EVENT = 'calendar-machine-chip-width';
const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback); window.addEventListener(WIDTH_EVENT, callback);
  return () => { window.removeEventListener('storage', callback); window.removeEventListener(WIDTH_EVENT, callback); };
};
const clampWidth = (value: number) => Math.max(104, Math.min(440, Math.round(value)));

export default function MachineBarChip({ id, name, disabled, dropDay, onEnter, onLeave, children, style, storageKey = `calendar-machine-chip-width:${id}`, compact = false, onResizeStart, onResizeError }: {
  dropDay?: string;
  compact?: boolean; storageKey?: string; onResizeStart?: () => void; onResizeError?: () => void;
  style?: CSSProperties;
  id: string; name: string; disabled: boolean; onEnter: (anchor: HTMLElement) => void; onLeave: () => void; children: ReactNode;
}) {
  const { setNodeRef: setDragNode, setActivatorNodeRef, attributes, listeners, transform, isDragging } = useDraggable({ id: `machine-chip:${id}`, data: { machineBarId: id }, disabled });
  const { setNodeRef: setDropNode, isOver } = useDroppable({ id: `machine-chip-drop:${id}`, data: { machineBarId: id, ...(dropDay ? { machineCalendarDrop: true, machineId: id, day: dropDay } : {}) }, disabled });
  const widthKey = storageKey + (compact ? ':compact' : ''), minimum = compact ? 104 : 110, defaultWidth = compact ? 132 : 190;
  const savedWidth = useSyncExternalStore(subscribe, () => { try { const value = Number(localStorage.getItem(widthKey)); return Number.isFinite(value) && value >= minimum && value <= 440 ? value : defaultWidth; } catch { return defaultWidth; } }, () => defaultWidth);
  const [draftWidth, setDraftWidth] = useState<number | null>(null);
  const resizing = useRef<{ x: number; width: number; next: number } | null>(null);
  const stopResize = useRef<(() => void) | null>(null);
  useEffect(() => () => stopResize.current?.(), []);
  const width = draftWidth ?? savedWidth;
  const saveWidth = (next: number | null) => {
    try { if (next === null) localStorage.removeItem(widthKey); else localStorage.setItem(widthKey, String(Math.max(minimum, clampWidth(next)))); window.dispatchEvent(new Event(WIDTH_EVENT)); }
    catch { onResizeError?.(); }
    setDraftWidth(null);
  };
  return <div data-machine-chip={id} ref={(node) => { setDragNode(node); setDropNode(node); }}
    onMouseEnter={(event) => { if (!isDragging && !resizing.current) onEnter(event.currentTarget); }} onMouseLeave={onLeave}
    className={`chip-masina relative inline-flex min-w-0 items-center gap-0.5 rounded ${isOver ? "ring-2 ring-indigo-400" : ""}`}
    style={{ ...style, flex: `0 1 ${width}px`, width, minWidth: `min(100%, ${minimum}px)`, maxWidth: '100%', transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined, zIndex: isDragging ? 70 : undefined, opacity: isDragging ? 0.65 : 1 }}>
    <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} disabled={disabled} aria-label={`Reordonează departamentul ${name}`} title="Trage pentru a schimba ordinea departamentelor" className="doar-hover cursor-grab touch-none rounded px-0.5 py-1 text-slate-400 active:cursor-grabbing"><GripVertical size={compact ? 10 : 14} /></button>
    {children}
    <span role="separator" aria-orientation="vertical" aria-label={`Lățime departament ${name}`} aria-valuenow={width} aria-valuemin={minimum} aria-valuemax={440} tabIndex={disabled ? -1 : 0}
      title="Trage pentru lățime · ← / →: ajustează · dublu click / Home: reset"
      data-machine-resize={id} className={`h-6 w-1.5 shrink-0 touch-none rounded border-r border-slate-300 hover:border-r-2 hover:border-indigo-500 ${disabled ? 'opacity-30' : 'cursor-col-resize'}`}
      onPointerDown={event => {
        event.stopPropagation(); if (disabled || event.button !== 0) return; event.preventDefault(); stopResize.current?.();
        const actual = event.currentTarget.parentElement!.getBoundingClientRect().width, pointerId = event.pointerId;
        resizing.current = { x: event.clientX, width: actual, next: actual }; setDraftWidth(actual); onResizeStart?.();
        const move = (next: PointerEvent) => { const drag = resizing.current; if (!drag || next.pointerId !== pointerId) return; next.preventDefault(); drag.next = Math.max(minimum, clampWidth(drag.width + next.clientX - drag.x)); setDraftWidth(drag.next); };
        const cancel = () => { stop(); setDraftWidth(null); };
        const finish = (next: PointerEvent) => { if (next.pointerId !== pointerId) return; const drag = resizing.current; stop(); if (drag) saveWidth(drag.next); };
        const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', cancel); window.removeEventListener('blur', cancel); resizing.current = null; stopResize.current = null; };
        stopResize.current = stop;
        window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', cancel); window.addEventListener('blur', cancel);
      }}
      onMouseDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onDoubleClick={event => { event.stopPropagation(); if (!disabled) { onResizeStart?.(); saveWidth(null); } }}
      onKeyDown={event => { event.stopPropagation(); if (disabled || !['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return; event.preventDefault(); onResizeStart?.(); saveWidth(event.key === 'Home' ? null : width + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 20 : 10)); }}/>
  </div>;
}
