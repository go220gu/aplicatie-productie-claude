"use client";
import { mapBatches, mergeViewBatch } from '@/lib/refreshWork';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import pb from '@/lib/pocketbase';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { productionTargetValid } from '@/lib/productionTaskTargets';
import { PROCUREMENT_RECEIPTS_EVENT } from '@/lib/procurementReceipts';
import { STOCK_RESERVATIONS_EVENT } from '@/lib/stockReservations';
import { unknownMaterialAvailability, type MaterialAvailability } from '@/lib/materialAvailability';
const MaterialAvailabilityDialog = lazy(() => import('@/components/MaterialAvailability').then(value => ({ default: value.MaterialAvailabilityDialog })));
type Context = { views: Record<string, MaterialAvailability>; register: (id: string) => () => void; open: (id: string) => void; activeOrderId: string };
const AvailabilityContext = createContext<Context | null>(null);
export const useMaterialAvailabilityContext = () => useContext(AvailabilityContext);
export function useMaterialAvailability(id?: string | null) {
  const context = useContext(AvailabilityContext), register = context?.register;
  useEffect(() => { if (id && register) return register(id); }, [id, register]);
  return context;
}
export async function requestMaterialAvailability(ids: string[], detail = false, signal?: AbortSignal): Promise<MaterialAvailability[]> {
  return withRequestTimeout(20000, signal, async requestSignal => {
    const response = await fetch('/api/material-availability', { method: 'POST', cache: 'no-store', signal: requestSignal, headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ orderIds: ids, detail }) });
    const data = await response.json(); if (!response.ok) throw Error(data.error || 'Materialele nu au putut fi verificate.'); return data;
  });
}
/** Private ledger changes retain a visible fallback; public sources use scoped realtime. */
export function watchMaterialAvailability(refresh: (ids?: string[]) => void, targets?: () => string[]) {
  return watchCalendarRecords(refresh, { collections: ['comenzi', 'calendar_entries', 'materiale', 'formate'], events: [PROCUREMENT_RECEIPTS_EVENT, STOCK_RESERVATIONS_EVENT], targets });
}
export default function MaterialAvailabilityProvider({ children }: { children: ReactNode }) {
  const enabled = useAppFeature('materialAvailability'), { user } = useAuth(), actor = String(user?.id || '');
  const refs = useRef(new Map<string, number>());
  const [visible, setVisible] = useState<string[]>([]), [selection, setSelection] = useState({ owner: '', id: '' });
  const selected = selection.owner === actor ? selection.id : '';
  const [result, setResult] = useState<{ owner: string; views: Record<string, MaterialAvailability> }>({ owner: '', views: {} });
  const register = useCallback((id: string) => {
    if (!productionTargetValid(id)) return () => {};
    const count = refs.current.get(id) || 0; refs.current.set(id, count + 1); if (!count) setVisible(old => [...old, id]);
    return () => { const next = (refs.current.get(id) || 1) - 1; if (next) refs.current.set(id, next); else { refs.current.delete(id); setVisible(old => old.filter(value => value !== id)); } };
  }, []);
  const scope = [...new Set(visible)].sort().join('|');
  useEffect(() => {
    if (!enabled || !actor || !scope) return;
    const controller = new AbortController(), ids = scope.split('|');
    const commit = (dirty: string[], views: Record<string, MaterialAvailability>) => setResult(old => {
      const shared = mergeViewBatch(old.owner === actor ? old.views : {}, dirty, views, ids);
      return old.owner === actor && shared === old.views ? old : { owner: actor, views: shared };
    });
    const work = createCalendarRefresh({ targets: ids, isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (dirty, isCurrent) => {
      const unknown = () => Object.fromEntries(dirty.map(id => [id, unknownMaterialAvailability(id)]));
      try {
        const values = await mapBatches(dirty, 50, batch => requestMaterialAvailability(batch, false, controller.signal));
        if (isCurrent()) commit(dirty, { ...unknown(), ...Object.fromEntries(values.map(view => [view.orderId, view])) });
      } catch { if (isCurrent()) commit(dirty, unknown()); }
    } });
    const stop = watchMaterialAvailability(work.invalidate, () => ids); work.invalidate();
    return () => { work.stop(); controller.abort(); stop(); };
  }, [scope, actor, enabled]);
  const open = useCallback((id: string) => setSelection({ owner: actor, id }), [actor]);
  const value = useMemo(() => enabled ? { views: result.owner === actor ? result.views : {}, register, open, activeOrderId: selected } : null, [enabled, result, actor, register, open, selected]);
  return <AvailabilityContext.Provider value={value}>
    {children}{enabled && selected && <Suspense fallback={null}><MaterialAvailabilityDialog key={`${actor}:${selected}`} orderId={selected} onClose={() => setSelection({ owner: actor, id: '' })} /></Suspense>}
  </AvailabilityContext.Provider>;
}
