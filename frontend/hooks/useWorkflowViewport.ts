"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { workflowZoom, workflowZoomScroll } from '@/lib/workflowCanvas';

export default function useWorkflowViewport() {
  const viewport = useRef<HTMLDivElement>(null), pending = useRef<{ left: number; top: number } | null>(null);
  const renderedZoom = useRef(1), zoomRef = useRef(1), panCleanup = useRef<(() => void) | null>(null);
  const [zoom, setZoom] = useState(1), [panning, setPanning] = useState(false);
  const changeZoom = useCallback((value: number, point?: { x: number; y: number }) => {
    const element = viewport.current, next = workflowZoom(value);
    if (!element || next === zoomRef.current) return;
    const rect = element.getBoundingClientRect(), x = point ? point.x - rect.left : element.clientWidth / 2, y = point ? point.y - rect.top : element.clientHeight / 2;
    pending.current = { left: workflowZoomScroll(element.scrollLeft, x, renderedZoom.current, next), top: workflowZoomScroll(element.scrollTop, y, renderedZoom.current, next) };
    zoomRef.current = next; setZoom(next);
  }, []);
  useLayoutEffect(() => {
    if (pending.current && viewport.current) { viewport.current.scrollLeft = pending.current.left; viewport.current.scrollTop = pending.current.top; pending.current = null; }
    renderedZoom.current = zoom;
  }, [zoom]);
  useEffect(() => {
    const element = viewport.current; if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault(); event.stopPropagation();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1);
      changeZoom(zoomRef.current * Math.exp(-Math.max(-240, Math.min(240, delta)) * 0.0015), { x: event.clientX, y: event.clientY });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => { element.removeEventListener('wheel', wheel); panCleanup.current?.(); };
  }, [changeZoom]);
  const startPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 1) return;
    event.preventDefault(); event.stopPropagation(); panCleanup.current?.();
    const element = event.currentTarget, x = event.clientX, y = event.clientY, left = element.scrollLeft, top = element.scrollTop, pointerId = event.pointerId;
    setPanning(true);
    const move = (next: PointerEvent) => { if (next.pointerId !== pointerId) return; next.preventDefault(); element.scrollLeft = left - (next.clientX - x); element.scrollTop = top - (next.clientY - y); };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish); window.removeEventListener('blur', finish); panCleanup.current = null; };
    const finish = () => { stop(); setPanning(false); };
    panCleanup.current = stop;
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish); window.addEventListener('blur', finish);
  };
  return { viewport, zoom, panning, changeZoom, startPan };
}
