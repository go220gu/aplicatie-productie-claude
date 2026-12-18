import { withRequestTimeout } from '@/lib/requestTimeout';
import pb from '@/lib/pocketbase';
import { dependencyStatusText, OPERATION_DEPENDENCIES_EVENT, type DependencyStatus } from './operationDependencies';
export class DependencyRequestError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}
export async function operationDependencyRequest<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return withRequestTimeout(15000, signal, async requestSignal => {
    const response = await fetch('/api/operation-dependencies', { method: 'POST', cache: 'no-store', signal: requestSignal, headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new DependencyRequestError(data.error || 'Etapele nu au putut fi verificate.', response.status, data.code);
    return data;
  });
}
export function signalOperationDependencies() {
  window.dispatchEvent(new Event(OPERATION_DEPENDENCIES_EVENT));
  try { localStorage.setItem(OPERATION_DEPENDENCIES_EVENT, crypto.randomUUID()); } catch { /* Focus and visible polling remain available. */ }
}
/** Advisory check happens before pausing other work or writing the requested start. */
export async function confirmDependencyStart(orderId: string, key: string): Promise<{ allowed: boolean; note?: string }> {
  try {
    const status = await operationDependencyRequest<DependencyStatus>({ action: 'check', orderId, key });
    if (status.state === 'none' || status.state === 'ready') return { allowed: true };
    const note = dependencyStatusText(status);
    return { allowed: window.confirm(`${note}.\n\nPornești totuși această operație?`), note: `Pornire confirmată înaintea etapelor: ${note}` };
  } catch (error) {
    if (error instanceof DependencyRequestError && error.code === 'FEATURE_DISABLED') return { allowed: true };
    if (error instanceof DependencyRequestError && [401, 403, 409].includes(error.status)) throw error;
    return { allowed: window.confirm('Etapele anterioare nu au putut fi verificate.\n\nPornești totuși această operație?'), note: 'Pornire confirmată cu etapele anterioare neverificate' };
  }
}
