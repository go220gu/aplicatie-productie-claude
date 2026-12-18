/** Collapse overlapping refresh events into one active read and one follow-up.
 * A read invalidated while in flight must not replace newer UI state. */
export function createRefreshWork(work: (isCurrent: () => boolean) => Promise<void>) {
  let requested = 0, stopped = false, running: Promise<void> | null = null;
  const refresh = () => {
    if (stopped) return Promise.resolve();
    requested++;
    if (!running) running = (async () => {
      let issued: number;
      do {
        issued = requested;
        await work(() => !stopped && issued === requested);
      } while (!stopped && issued !== requested);
    })().finally(() => { running = null; });
    return running;
  };
  return { refresh, stop: () => { stopped = true; } };
}

/** Bounded concurrency, stable result order, and no abandoned background workers. */
export async function mapBatches<T, R>(values: readonly T[], size: number, read: (batch: T[]) => Promise<R[]>, concurrency = 2): Promise<R[]> {
  if (!Number.isInteger(size) || size < 1 || !Number.isInteger(concurrency) || concurrency < 1) throw Error('Invalid batch limits');
  const batches: T[][] = []; for (let i = 0; i < values.length; i += size) batches.push(values.slice(i, i + size));
  const results: R[][] = new Array(batches.length); let next = 0, failed = false, failure: unknown;
  await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, async () => {
    while (!failed && next < batches.length) {
      const index = next++;
      try { results[index] = await read(batches[index]); }
      catch (error) { failed = true; failure = error; }
    }
  }));
  if (failed) throw failure;
  return results.flat();
}

/** Keep equal views referentially stable so periodic polls do not redraw cards. */
export function shareViewMap<T>(previous: Record<string, T>, next: Record<string, T>): Record<string, T> {
  let changed = Object.keys(previous).length !== Object.keys(next).length;
  const result = Object.fromEntries(Object.entries(next).map(([key, value]) => {
    if (Object.hasOwn(previous, key) && JSON.stringify(previous[key]) === JSON.stringify(value)) return [key, previous[key]];
    changed = true; return [key, value];
  }));
  return changed ? result : previous;
}

export function mergeViewBatch<T>(previous: Record<string, T>, requested: string[], values: Record<string, T>, active: string[], capacity = 200) {
  const next = { ...previous }; for (const id of requested) delete next[id]; Object.assign(next, values);
  const keep = new Set(active), limit = Math.max(capacity, keep.size);
  let count = Object.keys(next).length;
  for (const id of Object.keys(next)) if (count > limit && !keep.has(id)) { delete next[id]; count--; }
  return shareViewMap(previous, next);
}
