"use client";

import { useEffect, useState } from 'react';

export function normalizeCalendarZoom(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(60, Math.min(120, Math.round(value / 5) * 5)) : 100;
}

export function useCalendarZoom(userId?: string) {
  const key = `calendar-grid-zoom:${userId || 'anonymous'}`;
  const [stored, setStored] = useState({ key: '', value: 100 });
  useEffect(() => {
    let canceled = false, value = 100;
    try { value = normalizeCalendarZoom(JSON.parse(localStorage.getItem(key) || 'null')); } catch { /* Use default without storage. */ }
    queueMicrotask(() => { if (!canceled) setStored({ key, value }); });
    return () => { canceled = true; };
  }, [key]);
  const setZoom = (value: number) => {
    const next = normalizeCalendarZoom(value);
    setStored({ key, value: next });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session-only zoom. */ }
  };
  return [stored.key === key ? stored.value : 100, setZoom] as const;
}
