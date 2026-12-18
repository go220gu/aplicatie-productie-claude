import type { TypographySnapshot } from './uiTypography';

export const QUICK_ACCESS_EVENT = 'quick-progress-access-updated';
export type RuntimeUiSettings = {
  typography?: TypographySnapshot;
  quickAccess?: { allowed: boolean; revision: number };
  errors: { typography?: string; quickAccess?: string };
};

export function signalQuickAccess() {
  window.dispatchEvent(new Event(QUICK_ACCESS_EVENT));
  try { localStorage.setItem(QUICK_ACCESS_EVENT, crypto.randomUUID()); } catch { /* Periodic reconciliation remains available. */ }
}
