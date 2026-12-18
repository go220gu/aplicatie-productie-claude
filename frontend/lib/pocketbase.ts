import PocketBase, { BaseAuthStore } from 'pocketbase';
import { installProductionRevisionTracking } from './productionRevisionTracking';
import {installOrderDeliveryTracking} from './orderDeliveryTracking';

// URL PocketBase: din env; fallback pentru local = Pikapod.
const defaultPbUrl = "https://tough-scallop.pikapod.net";
let url = ((typeof process !== "undefined" && process.env?.NEXT_PUBLIC_POCKETBASE_URL) || defaultPbUrl).trim();
if (!url.startsWith("http://") && !url.startsWith("https://")) {
  url = "https://" + url.replace(/^\/+/, "");
}

const pb = new PocketBase(url);
pb.autoCancellation(false);
// --- FIX PENTRU NGROK (ca să nu apară pagina de avertizare pe telefon) ---
pb.beforeSend = function (url, options) {
    options.headers = Object.assign({}, options.headers, {
        'ngrok-skip-browser-warning': 'true',
    });
    return { url, options };
};
if (typeof document !== 'undefined') {
    // Când suntem în browser, citim cookie-ul imediat ce se încarcă fișierul
    // A stale or empty cookie must not erase a valid local session.
    try { const cookieAuth = new BaseAuthStore(); cookieAuth.loadFromCookie(document.cookie); if (!pb.authStore.isValid && cookieAuth.isValid) pb.authStore.save(cookieAuth.token, cookieAuth.record); } catch { /* A malformed cookie can be repaired from the local session. */ }

    // La fiecare schimbare de auth, rescriem cookie-ul păstrând "Ține-mă minte" (Max-Age 1 an dacă e bifat)
    const syncAuthCookie = () => {
        const cookieString = pb.authStore.exportToCookie({ httpOnly: false });
        let remember = false; try { remember = localStorage.getItem('pb_remember_me') === '1'; } catch { /* Session cookie when storage is unavailable. */ }
        const isSecure = window.location?.protocol === 'https:';
        const opts = `Path=/; SameSite=Lax${isSecure ? '; Secure' : ''}`;
        document.cookie = remember
            ? `${cookieString}; Max-Age=31536000; ${opts}`
            : `${cookieString}; ${opts}`;
    };
    pb.authStore.onChange(syncAuthCookie);
    syncAuthCookie();
}

/** Apelează unsubscribe fără a arunca 403 când auth-ul s-a schimbat (ex. după login). */
export function safeUnsubscribe(collection: string, topic?: string) {
  try {
    const result = topic !== undefined
      ? (pb.collection(collection as any).unsubscribe as (t: string) => void | Promise<void>)(topic)
      : (pb.collection(collection as any).unsubscribe as () => void | Promise<void>)();
    if (result && typeof (result as Promise<void>).then === "function")
      (result as Promise<void>).catch((e: any) => { if (e?.status !== 403) console.error("unsubscribe", e); });
  } catch (e: any) {
    if (e?.status !== 403) console.error("unsubscribe", e);
  }
}

installProductionRevisionTracking(pb);
installOrderDeliveryTracking(pb);
export default pb;
