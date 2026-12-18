"use client";
import { mapBatches, mergeViewBatch } from '@/lib/refreshWork';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { operationDependencyRequest } from '@/lib/operationDependencyClient';
import { OPERATION_DEPENDENCIES_EVENT, type OperationDependencyView } from '@/lib/operationDependencies';
const DependencyDialog = lazy(() => import('@/components/OperationDependencies').then(module => ({ default: module.DependencyDialog })));
type Context = { views: Record<string, OperationDependencyView>; register: (id: string) => () => void; open: (orderId: string, key: string) => void; activeOrderId: string };
const DependenciesContext = createContext<Context | null>(null);
export const useOperationDependenciesContext = () => useContext(DependenciesContext);
export function useOperationDependencies(orderId?: string) {
  const context = useContext(DependenciesContext), register = context?.register;
  useEffect(() => { if (orderId && register) return register(orderId); }, [orderId, register]);
  return context;
}
export function watchOperationDependencies(refresh: (ids?: string[]) => void, targets?: () => string[]) {
  return watchCalendarRecords(refresh, { collections: ['comenzi', 'global_tags'], events: [OPERATION_DEPENDENCIES_EVENT], targets });
}
export default function OperationDependenciesProvider({ children }: { children: ReactNode }) {
  const enabled = useAppFeature('operationDependencies'), { user } = useAuth(), actor = String(user?.id || '');
  const refs = useRef(new Map<string, number>());
  const [visible, setVisible] = useState<string[]>([]), [selection, setSelection] = useState({ actor: '', id: '', key: '' });
  const [result, setResult] = useState<{ actor: string; views: Record<string, OperationDependencyView> }>({ actor: '', views: {} });
  const register = useCallback((id: string) => {
    if (!/^[a-z0-9]{15}$/.test(id)) return () => {};
    const count = refs.current.get(id) || 0; refs.current.set(id, count + 1); if (!count) setVisible(old => [...old, id]);
    return () => { const next = (refs.current.get(id) || 1) - 1; if (next) refs.current.set(id, next); else { refs.current.delete(id); setVisible(old => old.filter(item => item !== id)); } };
  }, []);
  const scope = [...new Set(visible)].sort().join('|');
  useEffect(() => {
    if (!enabled || !actor || !scope) return;
    const controller = new AbortController(), ids = scope.split('|');
    const commit = (dirty: string[], views: Record<string, OperationDependencyView>) => setResult(old => {
      const shared = mergeViewBatch(old.actor === actor ? old.views : {}, dirty, views, ids);
      return old.actor === actor && shared === old.views ? old : { actor, views: shared };
    });
    const work = createCalendarRefresh({ targets: ids, isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (dirty, isCurrent) => {
      try {
        const views = await mapBatches(dirty, 50, batch => operationDependencyRequest<OperationDependencyView[]>({ action: 'read', orderIds: batch }, controller.signal));
        if (isCurrent()) commit(dirty, Object.fromEntries(views.map(view => [view.orderId, view])));
      } catch { if (isCurrent()) commit(dirty, {}); }
    } });
    const stop = watchOperationDependencies(work.invalidate, () => ids); work.invalidate();
    return () => { work.stop(); controller.abort(); stop(); };
  }, [enabled, actor, scope]);
  const selected = selection.actor === actor && enabled ? selection : null;
  const open = useCallback((id: string, key: string) => setSelection({ actor, id, key }), [actor]);
  const value = useMemo(() => enabled ? { views: result.actor === actor ? result.views : {}, register, open, activeOrderId: selected?.id || '' } : null, [enabled, result, actor, register, open, selected?.id]);
  return <DependenciesContext.Provider value={value}>
    {children}{selected?.id && <Suspense fallback={null}><DependencyDialog key={`${actor}:${selected.id}:${selected.key}`} orderId={selected.id} operationKey={selected.key} onClose={() => setSelection({ actor, id: '', key: '' })} /></Suspense>}
  </DependenciesContext.Provider>;
}
