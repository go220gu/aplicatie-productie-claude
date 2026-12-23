"use client";
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { mapBatches, mergeViewBatch } from '@/lib/refreshWork';
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { workflowRequest } from '@/lib/workflowClient';
import { WORKFLOW_EVENT, workflowTargetValid, type WorkflowView } from '@/lib/workflows';
const Editor = lazy(() => import('@/components/WorkflowEditor'));
type Context = { views: Record<string, WorkflowView>; register: (target: string) => () => void; open: (target: string, templates?: boolean) => void; activeTarget: string; publish: (view: WorkflowView) => void };
const WorkflowContext = createContext<Context | null>(null);
export const useWorkflowContext = () => useContext(WorkflowContext);
export function useWorkflow(target?: string) {
  const context = useContext(WorkflowContext), register = context?.register;
  useEffect(() => { if (target && register) return register(target); }, [target, register]);
  return { context, view: target ? context?.views[target] : undefined };
}
export function watchWorkflow(refresh: (ids?: string[]) => void, targets?: () => string[], views?: () => Record<string, WorkflowView>) {
  return watchCalendarRecords(refresh, { collections: ['comenzi', 'calendar_entries', 'global_tags'], events: [WORKFLOW_EVENT], targets, views });
}
export default function WorkflowProvider({ children }: { children: ReactNode }) {
  const enabled = useAppFeature('operationDependencies'), { user } = useAuth(), actor = String(user?.id || '');
  const generation = useRef(0);
  const refs = useRef(new Map<string, number>()), [visible, setVisible] = useState<string[]>([]);
  const [result, setResult] = useState<{ actor: string; views: Record<string, WorkflowView> }>({ actor: '', views: {} });
  const resultRef = useRef(result);
  useLayoutEffect(() => { resultRef.current = result; }, [result]);
  const [selection, setSelection] = useState({ actor: '', target: '', templates: false });
  const register = useCallback((target: string) => {
    if (!workflowTargetValid(target)) return () => {};
    const count = refs.current.get(target) || 0; refs.current.set(target, count + 1); if (!count) setVisible(old => [...old, target]);
    return () => { const next = (refs.current.get(target) || 1) - 1; if (next) refs.current.set(target, next); else { refs.current.delete(target); setVisible(old => old.filter(id => id !== target)); } };
  }, []);
  const scope = [...new Set(visible)].sort().join('|');
  useEffect(() => {
    if (!enabled || !actor || !scope) return;
    const controller = new AbortController(), targets = scope.split('|');
    const work = createCalendarRefresh({ targets, isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (dirty, isCurrent) => {
      const issued = generation.current;
      try {
        await mapBatches(dirty, 50, async batch => {
          const views = await workflowRequest<WorkflowView[]>({ action: 'read', targets: batch }, controller.signal);
          if (generation.current !== issued) { work.invalidate(batch); return views; }
          if (isCurrent()) setResult(old => {
            const previous = old.actor === actor ? old.views : {};
            const next = mergeViewBatch(previous, batch, Object.fromEntries(views.map(view => [view.target, view])), targets);
            return old.actor === actor && next === old.views ? old : { actor, views: next };
          });
          return views;
        });
      } catch { /* Keep last successful views during a transient background failure. */ }
    } });
    const stop = watchWorkflow(work.invalidate, () => targets, () => resultRef.current.actor === actor ? resultRef.current.views : {}); work.invalidate();
    return () => { work.stop(); controller.abort(); stop(); };
  }, [enabled, actor, scope]);
  const publish = useCallback((view: WorkflowView) => { generation.current++; setResult(old => ({ actor, views: { ...(old.actor === actor ? Object.fromEntries(Object.entries(old.views).map(([target, previous]) => [target, previous.root === view.root ? { ...view, target } : previous])) : {}), [view.target]: view } })); }, [actor]);
  const selected = selection.actor === actor && enabled ? selection : null;
  const open = useCallback((target: string, templates = false) => setSelection({ actor, target, templates }), [actor]);
  const value = useMemo(() => enabled ? { register, publish, views: result.actor === actor ? result.views : {}, open, activeTarget: selected?.target || '' } : null, [enabled, register, publish, result, actor, open, selected?.target]);
  return <WorkflowContext.Provider value={value}>
    {children}{selected?.target && <Suspense fallback={null}><Editor key={`${actor}:${selected.target}`} target={selected.target} showTemplates={selected.templates} onClose={() => setSelection({ actor, target: '', templates: false })} /></Suspense>}
  </WorkflowContext.Provider>;
}
