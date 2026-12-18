import pb from './pocketbase';
import { affectedCalendarTargets, CALENDAR_RECONCILE_MS } from './calendarRefresh';
import { notificationRefreshRelevant } from './notificationRealtime';
import type { WorkflowView } from './workflows';

export function watchCalendarRecords(refresh: (ids?: string[]) => void, options: {
  collections: string[]; events: string[];
  targets?: () => string[];
  views?: () => Record<string, WorkflowView>;
}) {
  let alive = true, lastFull = -Infinity, missed = false;
  const parents = new Map<string, Record<string, unknown>>();
  const changed = (ids?: string[]) => {
    if (!alive || ids?.length === 0) return;
    if (document.visibilityState !== 'visible' || !navigator.onLine) { missed = true; return; }
    if (!ids) { lastFull = Date.now(); missed = false; }
    refresh(ids);
  };
  const scope = (ids?: string[]) => {
    if (!ids || !Array.isArray(ids) || !ids.every(id => typeof id === 'string') || !options.targets) { changed(); return; }
    const targets = options.targets(), views = options.views?.();
    const affected = new Set(ids.flatMap(id => affectedCalendarTargets('comenzi', { id }, targets, views) || targets));
    changed([...affected]);
  };
  const event = (e: Event) => { const ids = (e as CustomEvent<{targets?:string[]}>).detail?.targets; scope(Array.isArray(ids) ? ids : undefined); };
  const storage = (e: StorageEvent) => {
    if (!options.events.includes(e.key || '')) return;
    try { const payload = JSON.parse(e.newValue || 'null'); scope(Array.isArray(payload?.targets) ? payload.targets : undefined); }
    catch { changed(); } // Old tabs send a UUID rather than scoped metadata.
  };
  const subscriptions = options.collections.map(name => pb.collection(name).subscribe('*', e => {
    if (name === 'notificari' && !notificationRefreshRelevant(e.record, 'production', undefined, e.action)) return;
    const key = name + ':' + e.record.id, previous = parents.get(key);
    if (name === 'calendar_entries' || name === 'estimari_articole') {
      let root: unknown;
      try { root = JSON.parse(String(e.record.notes || '{}')).workflowRoot; } catch { /* Invalid metadata falls back to known bindings. */ }
      parents.delete(key);
      if (e.action !== 'delete') parents.set(key, { id: e.record.id, comanda: e.record.comanda, comanda_id: e.record.comanda_id, notes: typeof root === 'string' ? JSON.stringify({workflowRoot:root}) : '' });
      if (parents.size > 500) parents.delete(parents.keys().next().value!);
      // Reassigning an entry/article can also change the old order. If its old
      // parent wasn't observed, a complete read is safer than guessing it.
      if ((e.action === 'update' || e.action === 'delete') && !previous) { changed(); return; }
    }
    if (!options.targets) { changed(); return; }
    const targets = options.targets(), views = options.views?.();
    const next = affectedCalendarTargets(name, e.record, targets, views);
    const old = previous ? affectedCalendarTargets(name, previous, targets, views) : [];
    changed(next && old ? [...new Set([...next,...old])] : undefined);
  }).catch(() => null));
  // Private ledger writes have no browser-readable realtime channel. Never remove
  // this reconciliation or weaken collection rules just to expose those writes.
  const reconcile = () => changed();
  const focused = () => { if (missed || Date.now() - lastFull >= 5000) changed(); };
  const online = () => changed();
  const timer = setInterval(reconcile, CALENDAR_RECONCILE_MS);
  window.addEventListener('focus', focused); window.addEventListener('online', online);
  document.addEventListener('visibilitychange', focused); window.addEventListener('storage', storage);
  options.events.forEach(name => window.addEventListener(name, event));
  return () => {
    alive = false; clearInterval(timer); subscriptions.forEach(item => { void item.then(stop => stop?.()).catch(() => {}); });
    window.removeEventListener('focus', focused); window.removeEventListener('online', online);
    document.removeEventListener('visibilitychange', focused); window.removeEventListener('storage', storage);
    options.events.forEach(name => window.removeEventListener(name, event));
  };
}
