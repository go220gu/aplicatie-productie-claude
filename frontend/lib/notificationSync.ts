import { createRefreshWork } from './refreshWork';

export const NOTIFICATION_RECONCILE_MS = 60_000;
export const NOTIFICATION_CRON_STALE_MS = 180_000;

export function notificationCronHealthy(at: unknown, now = Date.now()) {
  if (typeof at !== 'string') return false;
  const timestamp = Date.parse(at);
  return Number.isFinite(timestamp) && timestamp <= now + 5_000 && now - timestamp < NOTIFICATION_CRON_STALE_MS;
}

export type NotificationSyncStatus = { enabled: boolean; paused?: boolean; cronHealthy?: boolean };

/** Realtime/manual refreshes read the inbox, never start a background worker.
 * Only the slower reconciliation may recover an absent/stale cron. */
export function createNotificationSync(deps: {
  read: (isCurrent: () => boolean) => Promise<NotificationSyncStatus | undefined>;
  pulse: () => Promise<{ processed?: number; scanned?: number; scheduled?: number }>;
  isVisible: () => boolean;
  now?: () => number;
}) {
  const now = deps.now || Date.now;
  let stopped = false, lastCheck = -Infinity;
  let status: NotificationSyncStatus | undefined, checking: Promise<void> | null = null;
  const work = createRefreshWork(async isCurrent => {
    const next = await deps.read(isCurrent);
    if (isCurrent()) status = next;
  });
  const reconcile = () => {
    if (stopped || !deps.isVisible()) return Promise.resolve();
    if (checking) return checking;
    if (now() - lastCheck < NOTIFICATION_RECONCILE_MS) return Promise.resolve();
    lastCheck = now();
    checking = (async () => {
      await work.refresh();
      if (stopped || !deps.isVisible() || !status?.enabled || status.paused || status.cronHealthy) return;
      const result = await deps.pulse();
      if (!stopped && (result.processed || result.scanned || result.scheduled)) await work.refresh();
    })().catch(() => { /* The next visible reconciliation retries; cron remains independent. */ })
      .finally(() => { checking = null; });
    return checking;
  };
  return { refresh: work.refresh, reconcile, stop: () => { stopped = true; work.stop(); } };
}
