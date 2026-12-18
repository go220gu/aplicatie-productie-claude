import { withRequestTimeout } from '@/lib/requestTimeout';
import pb from '@/lib/pocketbase';
import { WORKFLOW_EVENT } from './workflows';
export async function workflowRequest<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return withRequestTimeout(25000, signal, async requestSignal => {
    const response = await fetch('/api/workflows', { method: 'POST', cache: 'no-store', signal: requestSignal, headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json(); if (!response.ok) throw Error(data.error || 'Workflow indisponibil.'); return data;
  });
}
export function signalWorkflow(targets?: string[]) {
  const detail = targets ? { targets } : undefined;
  window.dispatchEvent(new CustomEvent(WORKFLOW_EVENT, { detail }));
  window.dispatchEvent(new CustomEvent('operation-dependencies-updated', { detail }));
  try { localStorage.setItem(WORKFLOW_EVENT, JSON.stringify({ ...detail, nonce: crypto.randomUUID() })); } catch { /* Focus and reconciliation also refresh. */ }
}
