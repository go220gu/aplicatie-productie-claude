"use client";

import { useEffect, useState } from "react";
import { toLocalDateStr } from "@/lib/calendarWeek";

/** Update dates at midnight and immediately after a sleeping/background tab wakes. */
export function useCalendarToday() {
  const [today, setToday] = useState(() => toLocalDateStr(new Date()));
  useEffect(() => {
    const refresh = () => setToday(toLocalDateStr(new Date()));
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  return today;
}
