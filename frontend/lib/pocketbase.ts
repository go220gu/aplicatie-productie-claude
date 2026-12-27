import PocketBase, { BaseAuthStore } from 'pocketbase';
import { installProductionRevisionTracking } from './productionRevisionTracking';
import {installOrderDeliveryTracking} from './orderDeliveryTracking';

import { pocketbaseAddress } from './pocketbaseAddress';

const pb = new PocketBase(pocketbaseAddress());
pb.autoCancellation(false);
if (typeof document !== 'undefined') {
    // Când suntem în browser, citim cookie-ul imediat ce se încarcă fișierul
    // A stale or empty cookie must not erase a valid local session.
    try { const cookieAuth = new BaseAuthStore(); cookieAuth.loadFromCookie(document.cookie); if (!pb.authStore.isValid && cookieAuth.isValid) pb.authStore.save(cookieAuth.token, cookieAuth.record); } catch { /* A malformed cookie can be repaired from the local session. */ }

    // La fiecare schimbare de auth, rescriem cookie-ul păstrând "Ține-mă minte" (Max-Age 1 an dacă e bifat)
    const syncAuthCookie = () => {
        let remember = false;
        try { remember = localStorage.getItem('pb_remember_me') === '1'; } catch { /* Session only */ }
        document.cookie = pb.authStore.exportToCookie({
            httpOnly: false, secure: window.location.protocol === 'https:', sameSite: 'lax',
            ...(pb.authStore.isValid && !remember ? { expires: undefined } : {}),
        });
    };
    pb.authStore.onChange(syncAuthCookie);
    syncAuthCookie();
}

/** Apelează unsubscribe fără a arunca 403 când auth-ul s-a schimbat (ex. după login). */
export function safeUnsubscribe(collection: string, topic?: string) {
  const report = (error: unknown) => {
    if (error && typeof error === "object" && "status" in error && error.status === 403) return;
    console.error("unsubscribe", error);
  };
  try {
    void Promise.resolve(pb.collection(collection).unsubscribe(topic)).catch(report);
  } catch (error) { report(error); }
}

installProductionRevisionTracking(pb);
installOrderDeliveryTracking(pb);
export default pb;
