const STORAGE_PREFIX = "hala_recent_orders_";
const MAX_STORED = 8;

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

/** Returnează ID-urile comenzilor deschise recent (cele mai noi primele). */
export function getHalaRecentOrderIds(userId: string): string[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string" && id.length > 0);
  } catch {
    return [];
  }
}

/** Înregistrează o comandă ca deschisă recent (mută ID-ul în față). */
export function trackHalaRecentOrder(userId: string, comandaId: string) {
  if (typeof window === "undefined" || !userId || !comandaId) return;
  try {
    const prev = getHalaRecentOrderIds(userId).filter((id) => id !== comandaId);
    const next = [comandaId, ...prev].slice(0, MAX_STORED);
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // ignore quota / private mode
  }
}
