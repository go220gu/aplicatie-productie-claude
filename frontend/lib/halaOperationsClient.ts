import pb from './pocketbase';
import { withRequestTimeout } from './requestTimeout';

export function halaOperationRequest<T>(input: unknown, signal?: AbortSignal, token = pb.authStore.token): Promise<T> {
  return withRequestTimeout(30000, signal, async requestSignal => {
    const response = await fetch('/api/hala-operations', { method: 'POST', cache: 'no-store', signal: requestSignal, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    const result = await response.json();
    if (!response.ok) throw Object.assign(Error(result.error || 'Operația nu a putut fi salvată.'), { status: response.status, code: result.code });
    return result as T;
  });
}
