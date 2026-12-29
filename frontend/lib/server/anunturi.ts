import type PocketBase from 'pocketbase';
import { centerTransport } from './notificationCenterHttp';
import { NotificationCenterService } from './notificationCenterService';

/** Anunțurile scrise în aceeași tranzacție cu operația ajung imediat în aplicație; telefonul și e-mailul nu țin pe loc răspunsul. Ce nu reușește rămâne în coadă, pentru verificarea de la fiecare minut. */
export async function proceseazaAnunturi(db: PocketBase) {
  try {
    const nou = () => new NotificationCenterService(db, centerTransport, process.env.VAPID_PRIVATE_KEY || process.env.CRON_SECRET || ''), s = nou(), { anunturi } = await s.notices();
    if (!anunturi) return;
    await s.drain(undefined, 'inapp'); void nou().drain().catch(() => {});
  } catch (e) { console.error('[anunturi]', e instanceof Error ? e.message : 'eroare'); }
}
