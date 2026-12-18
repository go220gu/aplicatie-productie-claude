"use client";
import { useEffect, useState } from "react";
import { useCalendarToday } from './useCalendarToday';
type Layout = { dates: Record<string, string>; ranges: Record<string, { before: number; after: number }> };
export function readDrawerLayout(raw: string | null, today?: string): Layout {
  try {
    const data = JSON.parse(raw || "{}");
    const dates: Layout["dates"] = {}, ranges: Layout["ranges"] = {};
    // Keep the arrangement indefinitely, but never reopen a prior day's dates.
    if (!today || data.dateStamp === today) for (const [id, date] of Object.entries(data.dates || {})) if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) dates[id] = date;
    for (const [id, value] of Object.entries(data.ranges || {})) {
      const range = value as { before: number; after: number };
      if (Number.isInteger(range?.before) && Number.isInteger(range?.after) && range.before >= 0 && range.after >= 0 && range.before + range.after < 367) ranges[id] = range;
    }
    return { dates, ranges };
  } catch { return { dates: {}, ranges: {} }; }
}
export function useMachineDrawerLayout(key: string) {
  const today = useCalendarToday();
  const scope = `${key}:${today}`;
  const [layout, setLayout] = useState<Layout & {scope: string}>({ dates: {}, ranges: {}, scope: '' });
  useEffect(() => {
    let active = true;
    let restored: Layout;
    try { restored = readDrawerLayout(localStorage.getItem(key), today); }
    catch { restored = { dates: {}, ranges: {} }; }
    queueMicrotask(() => { if (active) setLayout({...restored, scope}); });
    return () => { active = false; };
  }, [key, today, scope]);
  const update = (change: (current: Layout) => Layout) => setLayout((current) => {
    const next = change({dates: current.scope === scope ? current.dates : {}, ranges: current.ranges});
    try { localStorage.setItem(key, JSON.stringify({...next, dateStamp: today})); } catch { /* keep working without persistence */ }
    return {...next, scope};
  });
  return { dates: layout.scope === scope ? layout.dates : {}, ranges: layout.ranges,
    setDates: (change: (current: Layout["dates"]) => Layout["dates"]) => update((current) => ({ ...current, dates: change(current.dates) })),
    setRanges: (change: (current: Layout["ranges"]) => Layout["ranges"]) => update((current) => ({ ...current, ranges: change(current.ranges) })),
  };
}
