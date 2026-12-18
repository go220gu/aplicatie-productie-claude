"use client";
import { useEffect, useRef } from 'react';
import { clampCursor } from '@/lib/mobileDesktop';
import { beginVirtualMouseDrag, type MousePoint } from '@/lib/virtualMouseDrag';
import { scrollFromElement } from '@/lib/virtualScroll';

export default function VirtualTouchpad({ scale, position }: { scale: number; position: { read: () => MousePoint | null; write: (point: MousePoint) => void } }) {
  const surface = useRef<HTMLDivElement>(null), cursor = useRef<HTMLDivElement>(null), currentScale = useRef(scale);
  useEffect(() => { currentScale.current = scale; const point = position.read(); if (point && cursor.current) cursor.current.style.transform = `translate(${point.x}px,${point.y}px) scale(${1 / scale})`; }, [scale, position]);
  useEffect(() => {
    const pad = surface.current!, mark = cursor.current!;
    const view = () => ({ left: window.visualViewport?.offsetLeft || 0, top: window.visualViewport?.offsetTop || 0, width: window.visualViewport?.width || innerWidth, height: window.visualViewport?.height || innerHeight });
    const initial = view(); let point = position.read() || { x: initial.left + initial.width / 2, y: initial.top + initial.height / 2 }, hovered: Element | null = null;
    const touches = new Map<number, MousePoint>();
    let downAt = 0, distance = 0, multi = false, armed = false, tapAt = 0, single: ReturnType<typeof setTimeout> | undefined;
    let start = point, source: Element | null = null, drag: ReturnType<typeof beginVirtualMouseDrag> = null;
    const target = () => document.elementsFromPoint(point.x, point.y).find(element => !element.closest('[data-mobile-tools]')) || document.body;
    const mouse = (type: string, element: Element, button = 0) => element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button, view: window }));
    const move = () => {
      const bounds = view(), clamped = clampCursor(point.x - bounds.left, point.y - bounds.top, bounds.width, bounds.height);
      point = { x: clamped.x + bounds.left, y: clamped.y + bounds.top }; position.write(point);
      mark.style.transform = `translate(${point.x}px,${point.y}px) scale(${1 / currentScale.current})`;
      mark.dataset.virtualDragging = drag ? 'true' : 'false';
      const element = target();
      if (element !== hovered) { if (hovered) mouse('mouseout', hovered); mouse('mouseover', element); hovered = element; }
      if (!drag) mouse('mousemove', element);
    };
    const click = (right = false) => {
      const element = target(); if (right) { mouse('contextmenu', element, 2); return; }
      const control = element.closest('button,a,input,textarea,select,[role="button"],[tabindex]') as HTMLElement | null;
      const focus = control || element as HTMLElement;
      focus.focus?.({ preventScroll: true }); mouse('mousedown', element); mouse('mouseup', element);
      if (element instanceof HTMLInputElement && element.type === 'range') {
        const bounds = element.getBoundingClientRect(), min = Number(element.min) || 0, max = Number(element.max) || 100, step = Number(element.step) || 1;
        const value = min + Math.round(Math.max(0, Math.min(1, (point.x - bounds.left) / bounds.width)) * (max - min) / step) * step;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, String(value)); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (focus instanceof HTMLElement) focus.click();
      // Selecting a field no longer turns the cursor off.
    };
    const finish = (cancel = false) => { drag?.end(point, target(), cancel); drag = null; armed = false; source = null; mark.dataset.virtualDragging = 'false'; };
    const down = (event: PointerEvent) => {
      event.preventDefault(); event.stopPropagation(); pad.setPointerCapture(event.pointerId);
      if (!touches.size) { downAt = Date.now(); distance = 0; multi = false; armed = !!single && downAt - tapAt <= 330; if (single) { clearTimeout(single); single = undefined; } start = { ...point }; source = target(); }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY }); if (touches.size > 1) { multi = true; finish(true); }
    };
    const motion = (event: PointerEvent) => {
      event.stopPropagation();
      const previous = touches.get(event.pointerId); if (!previous) return;
      const dx = event.clientX - previous.x, dy = event.clientY - previous.y; touches.set(event.pointerId, { x: event.clientX, y: event.clientY }); distance += Math.abs(dx) + Math.abs(dy);
      if (touches.size > 1) scrollFromElement(target(), -dx / touches.size, -dy / touches.size);
      else if (!multi) {
        point = { x: point.x + dx * 1.2, y: point.y + dy * 1.2 };
        if (armed && !drag && source && distance * currentScale.current > 3) { drag = beginVirtualMouseDrag(source, start); armed = false; }
        move(); drag?.move(point, target());
      }
    };
    const up = (event: PointerEvent) => {
      event.stopPropagation();
      if (!touches.has(event.pointerId)) return; touches.delete(event.pointerId); if (touches.size) return;
      if (drag) { finish(); tapAt = 0; return; }
      if (!multi && distance < 12 / currentScale.current) {
        if (Date.now() - downAt > 550) click(true);
        else if (armed) { armed = false; click(); }
        else { tapAt = Date.now(); single = setTimeout(() => { single = undefined; click(); }, 300); }
      }
      armed = false;
    };
    const cancel = (event: PointerEvent) => { event.stopPropagation(); touches.delete(event.pointerId); multi = true; clearTimeout(single); single = undefined; finish(true); };
    const explicitClick = (event: Event) => click((event as CustomEvent).detail === 'right');
    const blur = () => { touches.clear(); clearTimeout(single); single = undefined; finish(true); };
    move(); pad.addEventListener('pointerdown', down); pad.addEventListener('pointermove', motion); pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', cancel); window.addEventListener('virtual-mouse-click', explicitClick); window.addEventListener('blur', blur); window.visualViewport?.addEventListener('resize', move);
    return () => { blur(); if (hovered) mouse('mouseout', hovered); pad.removeEventListener('pointerdown', down); pad.removeEventListener('pointermove', motion); pad.removeEventListener('pointerup', up); pad.removeEventListener('pointercancel', cancel); window.removeEventListener('virtual-mouse-click', explicitClick); window.removeEventListener('blur', blur); window.visualViewport?.removeEventListener('resize', move); };
  }, [position]);
  return <><div ref={surface} data-mobile-tools aria-label="Touchpad virtual" style={{ position: 'fixed', inset: 0, zIndex: 2147483000, touchAction: 'none', background: 'transparent' }} /><div ref={cursor} data-mobile-tools aria-hidden style={{ position: 'fixed', top: 0, left: 0, zIndex: 2147483100, pointerEvents: 'none', transformOrigin: 'top left', color: '#fff', filter: 'drop-shadow(0 1px 2px #000)' }}><svg width="14" height="18" viewBox="0 0 25 30"><path d="M2 2 L3 24 L9 18 L14 28 L19 25 L14 16 L23 15 Z" fill="white" stroke="#1e293b" strokeWidth="2"/></svg></div></>;
}
