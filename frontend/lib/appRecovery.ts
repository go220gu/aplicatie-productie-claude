/** A new document URL avoids reusing an obsolete application shell. */
export function freshAppUrl(href: string) {
  const url = new URL(href); url.searchParams.set('_app_reload', String(Date.now())); return url.toString();
}
export async function reloadAppFresh() {
  // Only application resources in CacheStorage; drafts and local preferences stay intact.
  if ('caches' in window) { try { for (const key of await caches.keys()) await caches.delete(key); } catch { /* Reload still works without cache access. */ } }
  window.location.replace(freshAppUrl(window.location.href));
}
export function repairAppSession() {
  // Do not clear localStorage: order drafts and personalization can live there.
  for (const name of ['localStorage', 'sessionStorage'] as const) { try { window[name].removeItem('pocketbase_auth'); } catch { /* Cookies are cleared below as well. */ } }
  document.cookie = 'pb_auth=; Path=/; Max-Age=0; SameSite=Lax';
  const login = new URL('/login', location.origin); login.searchParams.set('returnUrl', location.pathname + location.search); login.searchParams.set('_app_reload', String(Date.now()));
  location.replace(login.toString());
}
export function isStaleApplicationError(value: unknown) {
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|Failed to find Server Action/i.test(String(value));
}
