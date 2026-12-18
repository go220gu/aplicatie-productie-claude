import { createRefreshWork } from './refreshWork';
import type { WorkflowView } from './workflows';

export const CALENDAR_RECONCILE_MS = 60_000;

/** Undefined means the dependency cannot be narrowed safely: refresh all targets. */
export function affectedCalendarTargets(collection: string, record: Record<string, unknown>, targets: readonly string[], views: Record<string, WorkflowView> = {}): string[] | undefined {
  if (['global_tags', 'materiale', 'formate', 'estimari'].includes(collection)) return undefined;
  const candidates = new Set<string>();
  if (typeof record.id === 'string') candidates.add(record.id);
  if (collection === 'calendar_entries') {
    candidates.add('machine-task:' + record.id);
    if (typeof record.comanda === 'string') candidates.add(record.comanda);
    try { const notes = JSON.parse(String(record.notes || '{}')); if (typeof notes.workflowRoot === 'string') candidates.add(notes.workflowRoot); } catch { /* Existing bindings below still identify deleted/legacy tasks. */ }
  } else if (collection === 'estimari_articole') {
    if (typeof record.comanda_id !== 'string') return undefined;
    candidates.add(record.comanda_id);
  } else if (collection === 'notificari') {
    const order = /^\/comenzi\/([a-z0-9]{15})(?:[/?#]|$)/.exec(String(record.link || ''))?.[1];
    if (!order) return undefined;
    candidates.add(order);
  }
  // Converted standalone tasks keep their original target identity.
  if (record.planificare_resurse && typeof record.planificare_resurse === 'object') {
    for (const raw of Object.values(record.planificare_resurse)) {
      const source = raw && typeof raw === 'object' && (raw as Record<string, unknown>).source_task_id;
      if (typeof source === 'string') candidates.add('machine-task:' + source);
    }
  }
  // Without a workflow index an order could be the converted source of any
  // standalone target. Stay conservative rather than miss a removed binding.
  if (collection === 'comenzi' && targets.some(target => target.startsWith('machine-task:') && !views[target])) return undefined;
  for (const target of targets) {
    const view = views[target];
    if (view && (candidates.has(view.root) || !!view.linkedOrderId && candidates.has(view.linkedOrderId) || view.nodes.some(node => node.binding?.type === 'order' ? candidates.has(node.binding.orderId) : node.binding?.type === 'task' && candidates.has('machine-task:' + node.binding.taskId)))) candidates.add(target);
  }
  // Include all aliases of the same root after a binding identifies one target.
  const roots = new Set(targets.filter(target => candidates.has(target) && views[target]).map(target => views[target].root));
  return targets.filter(target => candidates.has(target) || !!views[target] && roots.has(views[target].root));
}

/** Merge dirty target IDs, serialize requests and replay invalidated reads once.
 * A stopped/old-user instance cannot publish a late response. */
export function createCalendarRefresh(deps: {
  targets: readonly string[];
  read: (targets: string[], isCurrent: () => boolean) => Promise<void>;
  isVisible: () => boolean;
  debounceMs?: number;
}) {
  const active = new Set(deps.targets), dirty = new Set<string>();
  let busy = false, stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
  const work = createRefreshWork(async isCurrent => {
    if (!deps.isVisible() || !dirty.size) return;
    const ids = [...dirty]; dirty.clear(); busy = true;
    try { await deps.read(ids, isCurrent); }
    catch { if (!stopped) ids.forEach(id => dirty.add(id)); }
    finally { busy = false; if (!isCurrent() && !stopped) ids.forEach(id => dirty.add(id)); }
  });
  const flush = () => { clearTimeout(timer); return stopped || !deps.isVisible() ? Promise.resolve() : work.refresh(); };
  const invalidate = (ids?: readonly string[]) => {
    if (stopped) return;
    for (const id of ids || deps.targets) if (active.has(id)) dirty.add(id);
    if (!dirty.size || !deps.isVisible()) return;
    if (busy) { void flush(); return; }
    clearTimeout(timer); timer = setTimeout(() => { void flush(); }, deps.debounceMs ?? 180);
  };
  return { invalidate, flush, stop: () => { stopped = true; clearTimeout(timer); dirty.clear(); work.stop(); } };
}
