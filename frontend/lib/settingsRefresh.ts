import { createRefreshWork } from './refreshWork';

export const SETTINGS_REFRESH_MS = 60_000;
export const SETTINGS_RETRY_MS = 15_000;

/** One cache per mounted authenticated provider, never persisted across users.
 * Focus/timer checks reuse fresh data; saves/manual retries invalidate immediately. */
export function createSettingsRefresh(deps: {
  read: (isCurrent: () => boolean) => Promise<boolean>;
  isVisible: () => boolean;
  now?: () => number;
}) {
  const now = deps.now || Date.now;
  let busy = false, succeeded = false, lastAttempt = -Infinity;
  const work = createRefreshWork(async isCurrent => {
    busy = true; lastAttempt = now();
    try { succeeded = await deps.read(isCurrent); }
    finally { busy = false; }
  });
  return {
    refresh: work.refresh,
    invalidate: () => { succeeded = false; lastAttempt = -Infinity; return deps.isVisible() ? work.refresh() : Promise.resolve(); },
    check: () => !busy && deps.isVisible() && now() - lastAttempt >= (succeeded ? SETTINGS_REFRESH_MS : SETTINGS_RETRY_MS)
      ? work.refresh() : Promise.resolve(),
    stop: work.stop,
  };
}
