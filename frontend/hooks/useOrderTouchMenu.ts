"use client";
import { useEffect, useRef, useState } from 'react';
/** One delegated long-press handler serves table rows and portrait cards. */
export default function useOrderTouchMenu(onOpen: (id: string, x: number, y: number) => void) {
  const [element, setElement] = useState<HTMLDivElement | null>(null), open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; }, [onOpen]);
  useEffect(() => {
    if (!element) return;
    let timer: ReturnType<typeof setTimeout>, start: { x: number; y: number; id: string } | null = null, blockedUntil = 0;
    const item = (target: EventTarget | null) => (target as Element)?.closest<HTMLElement>('[data-order-touch]');
    const interactive = (target: EventTarget | null) => (target as Element)?.closest('button,input,select,textarea,a,[contenteditable=true],td.cursor-grab');
    const cancel = () => { clearTimeout(timer); start = null; };
    const down = (event: PointerEvent) => { cancel(); if (event.pointerType !== 'touch' || !event.isPrimary || interactive(event.target)) return; const row = item(event.target); if (!row) return; start = { x: event.clientX, y: event.clientY, id: row.dataset.orderTouch! }; timer = setTimeout(() => { if (start) { blockedUntil = Date.now() + 1000; open.current(start.id, start.x, start.y); } }, 450); };
    const move = (event: PointerEvent) => { if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancel(); };
    const click = (event: MouseEvent) => { if (Date.now() < blockedUntil && item(event.target)) { event.preventDefault(); event.stopImmediatePropagation(); } };
    const context = (event: MouseEvent) => { const row = item(event.target); if (!row || interactive(event.target)) return; event.preventDefault(); event.stopPropagation(); if (Date.now() >= blockedUntil) open.current(row.dataset.orderTouch!, event.clientX, event.clientY); blockedUntil = Date.now() + 600; cancel(); };
    element.addEventListener('pointerdown', down); element.addEventListener('pointermove', move); element.addEventListener('pointerup', cancel); element.addEventListener('pointercancel', cancel); element.addEventListener('click', click, true); element.addEventListener('contextmenu', context, true);
    return () => { cancel(); element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', cancel); element.removeEventListener('pointercancel', cancel); element.removeEventListener('click', click, true); element.removeEventListener('contextmenu', context, true); };
  }, [element]);
  return setElement;
}
