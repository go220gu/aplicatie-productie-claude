import { CALENDAR_SHELF_DAY, startOfWeekMonday, toLocalDateStr } from '@/lib/calendarWeek';

export const CALENDAR_WINDOW_MIME = 'application/x-production-calendar-entry';
export const CALENDAR_WINDOW_CHANNEL = 'production-calendar-windows-v1';
export const CALENDAR_WINDOW_REFRESH_KEY = 'production-calendar-refresh-v1';
export const CALENDAR_WINDOW_DRAG_KEY = 'production-calendar-active-drag-v1';
export type CalendarWindowDrag = {
  version: 1; transferId: string; origin: string; userId: string;
  entryId: string; sourceDay: string; sourceSlot: number; clone: boolean; startedAt: number;
};
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(date.getTime()) && toLocalDateStr(date) === value && date.getFullYear() >= 1900;
}
export function isCalendarDestination(value: unknown): value is string { return value === CALENDAR_SHELF_DAY || isCalendarDate(value); }
export function calendarWindowView(search: string) {
  const params = new URLSearchParams(search), value = params.get('week');
  return { detached: params.get('detached') === '1', week: isCalendarDate(value) ? startOfWeekMonday(new Date(value + 'T12:00:00')) : null };
}
export function calendarWindowUrl(week: Date, detached = true) {
  return `/calendar?week=${toLocalDateStr(startOfWeekMonday(week))}${detached ? '&detached=1' : ''}`;
}
export function calendarTransferId() {
  const bytes = new Uint8Array(15);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, n => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
}
export function readCalendarWindowDrag(raw: string, userId: string, origin: string, now = Date.now()): CalendarWindowDrag | null {
  if (!raw || raw.length > 2000 || !userId) return null;
  try {
    const p = JSON.parse(raw) as CalendarWindowDrag;
    if (p.version !== 1 || p.userId !== userId || p.origin !== origin || !/^[a-z0-9]{15}$/.test(p.transferId)
      || typeof p.entryId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(p.entryId)
      || !isCalendarDestination(p.sourceDay) || !Number.isInteger(p.sourceSlot) || p.sourceSlot < 0 || p.sourceSlot > 10000
      || typeof p.clone !== 'boolean' || !Number.isFinite(p.startedAt) || now - p.startedAt > 10 * 60 * 1000 || p.startedAt > now + 5000) return null;
    return p;
  } catch { return null; }
}
/** Origin/user fields in dragged text alone are not proof of its source. The
 * same-origin registry also prevents another website from forging a drag that
 * would perform an authenticated calendar write. Only the last drag is kept.
 */
export function registerCalendarWindowDrag(payload: CalendarWindowDrag, storage?: Pick<Storage, 'setItem'>) {
  try { (storage ?? window.localStorage).setItem(CALENDAR_WINDOW_DRAG_KEY, JSON.stringify(payload)); return true; }
  catch { return false; }
}
export function readTrustedCalendarWindowDrag(raw: string, userId: string, origin: string, storage?: Pick<Storage, 'getItem'>) {
  const payload = readCalendarWindowDrag(raw, userId, origin);
  if (!payload) return null;
  try { return (storage ?? window.localStorage).getItem(CALENDAR_WINDOW_DRAG_KEY) === raw ? payload : null; }
  catch { return null; }
}
