/** Coalesce realtime and browser events without postponing a read indefinitely. */
export function visibleRefresh(read: (signal: AbortSignal) => Promise<void> | void, delay: number) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false, pending = false, busy = false;
  const available = () => document.visibilityState !== 'hidden' && navigator.onLine !== false;

  function schedule() {
    if (signal.aborted || !available()) return;
    pending = true;
    if (!busy && !running && timer === undefined) timer = setTimeout(flush, delay);
  }
  async function flush() {
    timer = undefined;
    if (signal.aborted || !available()) return;
    if (busy) return;
    running = true;
    pending = false;
    try {
      await read(signal);
    } catch {
      if (!signal.aborted) console.warn('[sync] Refresh failed');
    } finally {
      running = false;
      if (pending) schedule();
    }
  }

  window.addEventListener('focus', schedule);
  window.addEventListener('online', schedule);
  document.addEventListener('visibilitychange', schedule);
  return {
    schedule,
    setBusy(value: boolean) {
      busy = value;
      if (!busy && pending) schedule();
    },
    stop() {
      lifetime.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', schedule);
    },
  };
}
