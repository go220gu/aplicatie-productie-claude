"use client";
import { useCallback, useEffect, useRef } from 'react';
import pb from '@/lib/pocketbase';
import { CALENDAR_WINDOW_CHANNEL, CALENDAR_WINDOW_REFRESH_KEY, calendarTransferId } from '@/lib/calendarWindows';

export function useCalendarWindowSync(enabled: boolean, userId: string | undefined, refresh: () => Promise<void>, orderIds: ReadonlySet<string>) {
  const orders = useRef(orderIds);
  useEffect(() => { orders.current = orderIds; }, [orderIds]);
  const refreshRef = useRef(refresh);
  useEffect(() => { refreshRef.current = refresh; }, [refresh]);
  const sender = useRef(''), channel = useRef<BroadcastChannel | null>(null);
  const notify = useCallback(() => {
    if (!enabled || !userId) return;
    const message = { version: 1, type: 'calendar-changed', userId, sender: sender.current, nonce: calendarTransferId() };
    try {
      if (channel.current) channel.current.postMessage(message);
      else localStorage.setItem(CALENDAR_WINDOW_REFRESH_KEY, JSON.stringify(message));
    } catch { /* Focus refresh and PocketBase realtime remain available. */ }
  }, [enabled, userId]);
  useEffect(() => {
    if (!enabled || !userId) return;
    sender.current = calendarTransferId();
    let disposed = false, timer: ReturnType<typeof setTimeout> | undefined, unsubscribe: (() => void | Promise<void>) | undefined;
    const requestRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (!disposed) void refreshRef.current(); }, 100);
    };
    const receive = (message: unknown) => {
      if (!message || typeof message !== 'object') return;
      const m = message as Record<string, unknown>;
      if (m.version === 1 && m.type === 'calendar-changed' && m.userId === userId && m.sender !== sender.current) requestRefresh();
    };
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel.current = new BroadcastChannel(CALENDAR_WINDOW_CHANNEL);
        channel.current.onmessage = event => receive(event.data);
      }
    } catch { channel.current = null; }
    const storage = (event: StorageEvent) => { if (event.key === CALENDAR_WINDOW_REFRESH_KEY && event.newValue) { try { receive(JSON.parse(event.newValue)); } catch { /* malformed optional message */ } } };
    const focus = () => { if (document.visibilityState !== 'hidden') requestRefresh(); };
    window.addEventListener('storage', storage); window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus);
    pb.collection('calendar_entries').subscribe('*', event => { if (!event.record.group_id?.startsWith('machine-task:')) requestRefresh(); })
      .then(stop => { if (disposed) void Promise.resolve(stop()).catch(() => {}); else unsubscribe = stop; }).catch(() => { /* Local cross-window messages and focus refresh still work. */ });
    let stopOrders: (() => void | Promise<void>) | undefined;
    pb.collection('comenzi').subscribe('*', event => {
      if (orders.current.has(event.record.id)) requestRefresh();
    }).then(stop => {
      if (disposed) void Promise.resolve(stop()).catch(() => {});
      else stopOrders = stop;
    }).catch(() => { /* Focus refresh remains available. */ });
    return () => {
      disposed = true; clearTimeout(timer);
      try { void Promise.resolve(stopOrders?.()).catch(() => {}); } catch { /* Session changed. */ }
      try { void Promise.resolve(unsubscribe?.()).catch(() => {}); } catch { /* Authentication may have changed. */ }
      channel.current?.close(); channel.current = null;
      window.removeEventListener('storage', storage); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus);
    };
  }, [enabled, userId]);
  return notify;
}
