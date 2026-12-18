export function saveFingerprint(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
export function allowAppNavigation(): boolean {
  if (typeof window === 'undefined') return true;
  return window.dispatchEvent(new CustomEvent('app-before-navigation', { cancelable: true }));
}
