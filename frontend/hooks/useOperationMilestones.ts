"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { workflowRequest } from '@/lib/workflowClient';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { MILESTONES_EVENT, type MilestoneOperation } from '@/lib/progressMilestones';
type Result = { root: string; operations: MilestoneOperation[] };
const cache = new Map<string, { expires: number; promise: Promise<Result> }>();
export function signalMilestones() {
  cache.clear(); window.dispatchEvent(new Event(MILESTONES_EVENT));
  try { localStorage.setItem(MILESTONES_EVENT, crypto.randomUUID()); } catch { /* Focus also refreshes. */ }
}
export function useOperationMilestones(target?: string, operationKey?: string, nodeId?: string) {
  const enabled = useAppFeature('progressMilestones'), userId = pb.authStore.record?.id;
  const [state, setState] = useState<{ identity: string; operation?: MilestoneOperation; error?: string; busy?: boolean }>({ identity: '' });
  const [attempt, setAttempt] = useState(0), identity = `${userId}:${target}:${operationKey}:${nodeId}`;
  useEffect(() => {
    const refresh = () => { cache.clear(); setAttempt(value => value + 1); };
    const storage = (event: StorageEvent) => { if (event.key === MILESTONES_EVENT) refresh(); };
    window.addEventListener(MILESTONES_EVENT, refresh); window.addEventListener('focus', refresh); window.addEventListener('storage', storage);
    return () => { window.removeEventListener(MILESTONES_EVENT, refresh); window.removeEventListener('focus', refresh); window.removeEventListener('storage', storage); };
  }, []);
  useEffect(() => {
    if (!enabled || !target) return;
    let canceled = false;
    const key = `${userId}:${target}`, previous = cache.get(key);
    const item = previous && previous.expires > Date.now() ? previous : { expires: Date.now() + 5000, promise: workflowRequest<Result>({ action: 'milestonesRead', target }) };
    cache.set(key, item);
    if (cache.size > 100) cache.delete(cache.keys().next().value!);
    item.promise.then(result => {
      if (canceled) return;
      const operation = nodeId ? result.operations.find(item => item.nodeId === nodeId) : target.startsWith('machine-task:') ? result.operations.find(item => item.taskId === target.slice(13)) : result.operations.find(item => item.operationKey === operationKey);
      setState({ identity, operation });
    }).catch(error => { cache.delete(key); if (!canceled) setState({ identity, error: error.message }); });
    return () => { canceled = true; };
  }, [enabled, target, operationKey, nodeId, userId, identity, attempt]);
  const current = state.identity === identity ? state : { identity };
  const toggleSkip = async (pointId: string) => {
    if (!current.operation?.canEdit || current.busy) return;
    setState({ ...current, busy: true, error: undefined });
    try {
      const operation = await workflowRequest<MilestoneOperation>({ action: 'milestonesSkip', target, nodeId: current.operation.nodeId, revision: current.operation.revision, pointId, skipped: !current.operation.skipped.includes(pointId) });
      setState({ identity, operation }); signalMilestones();
    } catch (error) { setState({ ...current, error: error instanceof Error ? error.message : 'Modificarea reperului a eșuat.' }); }
  };
  const refreshDefinition = async () => {
    if (!current.operation?.canRefresh || current.busy || !window.confirm('Preiei reperele actuale definite pentru acest departament? Procentul de progres se păstrează.')) return;
    setState({ ...current, busy: true, error: undefined });
    try {
      const operation = await workflowRequest<MilestoneOperation>({ action: 'milestonesRefresh', target, nodeId: current.operation.nodeId, revision: current.operation.revision });
      setState({ identity, operation }); signalMilestones();
    } catch (error) { setState({ ...current, error: error instanceof Error ? error.message : 'Actualizarea reperelor a eșuat.' }); }
  };
  return { operation: enabled && target ? current.operation : undefined, busy: !!current.busy, error: enabled && target ? current.error : undefined, toggleSkip, refreshDefinition, retry: () => { cache.delete(`${userId}:${target}`); setAttempt(value => value + 1); } };
}
