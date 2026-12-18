import { createRefreshWork } from './refreshWork';

/** Realtime is immediate; private queues retain a visible, online reconciliation.
 * One request at a time, including focus/online bursts and in-flight changes. */
export function watchNotificationRefresh(read: (isCurrent: () => boolean) => Promise<void>, events: string[] = []) {
  let stopped = false, missed = false, lastRead = -Infinity;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const available = () => document.visibilityState === 'visible' && navigator.onLine;
  const work = createRefreshWork(async isCurrent => {
    if (stopped || !available()) { missed = true; return; }
    missed = false; lastRead = Date.now();
    try { await read(isCurrent); } catch { missed = true; /* Reconcile after recovery. */ }
  });
  const refresh = () => {
    clearTimeout(debounce);
    if (stopped) return Promise.resolve();
    if (!available()) { missed = true; return Promise.resolve(); }
    return work.refresh();
  };
  const changed = () => {
    if (stopped) return;
    if (!available()) { missed = true; return; }
    clearTimeout(debounce); debounce = setTimeout(() => { void refresh(); }, 180);
  };
  const focused = () => { if (missed || Date.now() - lastRead >= 5000) changed(); };
  const timer = setInterval(changed, 60000);
  window.addEventListener('focus', focused); window.addEventListener('online', changed);
  document.addEventListener('visibilitychange', focused);
  events.forEach(event => window.addEventListener(event, changed));
  return { refresh, changed, stop: () => {
    stopped = true; work.stop(); clearTimeout(debounce); clearInterval(timer);
    window.removeEventListener('focus', focused); window.removeEventListener('online', changed);
    document.removeEventListener('visibilitychange', focused);
    events.forEach(event => window.removeEventListener(event, changed));
  } };
}
