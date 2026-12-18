/** Short-lived, single-session memory cache. No user data is stored on disk. */
export function createSessionRequest<T>(maxAgeMs = 5000) {
  let owner = '', value: T | undefined, ready = false, until = 0, pending: Promise<T> | null = null;
  return (key: string, load: () => Promise<T>): Promise<T> => {
    if (owner !== key) { owner = key; value = undefined; ready = false; until = 0; pending = null; }
    if (ready && Date.now() < until) return Promise.resolve(value as T);
    if (pending) return pending;
    const request = load().then(result => {
      if (owner === key && pending === request) { value = result; ready = true; until = Date.now() + maxAgeMs; }
      return result;
    }).finally(() => { if (owner === key && pending === request) pending = null; });
    pending = request; return request;
  };
}
