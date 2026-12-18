"use client";
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { mapBatches, mergeViewBatch } from '@/lib/refreshWork';
import { useAppFeature } from '@/context/AppFeaturesProvider';

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import type { CalendarProductionStatus } from '@/lib/calendarProduction';
import { productionTargetValid } from '@/lib/productionTaskTargets';
import { REVISION_UPDATE_EVENT } from '@/lib/productionRevisions';

const CalendarProductionDialog = lazy(() => import('@/components/CalendarProductionDialog'));
type Context = { statuses: Record<string, CalendarProductionStatus>; register: (id: string) => () => void; open: (id: string) => void; activeOrderId: string };
const ProductionContext = createContext<Context | null>(null);
export const useCalendarProductionContext = () => useContext(ProductionContext);
export function useCalendarProduction(orderId?: string | null) {
  const context = useContext(ProductionContext), register = context?.register;
  useEffect(() => { if (register && orderId) return register(orderId); }, [orderId, register]);
  return context;
}

export default function CalendarProductionProvider({ children }: { children: ReactNode }) {
  const featureEnabled = useAppFeature('productionReadiness');
  const { user } = useAuth(); const userId = user?.id || '';
  const refs = useRef(new Map<string, number>());
  const [visible, setVisible] = useState<string[]>([]), [selection, setSelection] = useState({ owner: '', id: '' });
  const [result, setResult] = useState<{ owner: string; statuses: Record<string, CalendarProductionStatus> }>({ owner: '', statuses: {} });
  const selected = selection.owner === userId ? selection.id : '';
  const statuses = useMemo(() => result.owner === userId ? result.statuses : {}, [result, userId]);
  const register = useCallback((id: string) => {
    if (!productionTargetValid(id)) return () => {};
    const count = refs.current.get(id) || 0; refs.current.set(id, count+1); if (!count) setVisible(ids => [...ids, id]);
    return () => { const next = (refs.current.get(id) || 1)-1; if (next) refs.current.set(id, next); else { refs.current.delete(id); setVisible(ids => ids.filter(value => value !== id)); } };
  }, []);
  const scope = [...new Set([...visible, selected].filter(Boolean))].sort().join('|');
  useEffect(() => {
    if (!featureEnabled || !scope || !userId) return;
    const controller = new AbortController(), ids = scope.split('|');
    const unknown = (dirty: string[]) => Object.fromEntries(dirty.map(orderId => [orderId, { orderId, active: false, state: 'unknown' as const, pendingReceipts: 0, outdated: [] }]));
    const commit = (dirty: string[], statuses: Record<string, CalendarProductionStatus>) => setResult(old => {
      const shared = mergeViewBatch(old.owner === userId ? old.statuses : {}, dirty, statuses, ids);
      return old.owner === userId && shared === old.statuses ? old : { owner: userId, statuses: shared };
    });
    const work = createCalendarRefresh({ targets: ids, isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (dirty, isCurrent) => {
      try {
        const result = await mapBatches(dirty, 50, async orderIds => {
          const response = await fetch('/api/production-revisions/calendar-status', { method: 'POST', cache: 'no-store', signal: controller.signal, headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ orderIds }) });
          if (!response.ok) throw Error('Calendar status unavailable'); return await response.json() as CalendarProductionStatus[];
        });
        if (isCurrent()) commit(dirty, { ...unknown(dirty), ...Object.fromEntries(result.map(status => [status.orderId, status])) });
      } catch { if (isCurrent()) commit(dirty, unknown(dirty)); }
    } });
    const stop = watchCalendarRecords(work.invalidate, { collections: ['comenzi','calendar_entries','estimari_articole','estimari','notificari'], events: [REVISION_UPDATE_EVENT,'production-confirmation-updated'], targets: () => ids });
    work.invalidate();
    return () => { work.stop(); controller.abort(); stop(); };

  }, [scope,userId,featureEnabled]);
  const open = useCallback((id: string) => setSelection({ owner: userId, id }), [userId]);
  const value = useMemo(() => featureEnabled ? { statuses, register, open, activeOrderId: selected } : null, [featureEnabled, statuses, register, open, selected]);
  return <ProductionContext.Provider value={value}>
    {children}
    {featureEnabled && selected && <Suspense fallback={null}><CalendarProductionDialog key={`${userId}:${selected}`} orderId={selected} onClose={() => open('')} /></Suspense>}
  </ProductionContext.Provider>;
}
