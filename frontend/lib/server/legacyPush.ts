import { NextResponse } from 'next/server';
import { getFirebaseAdmin, FCM_COLLECTION } from '@/lib/firebase-admin';

const APP_ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:8080').replace(/\/$/, '');
export type PushItem = { userId: string; text: string; link?: string };

async function deliver(notifications: PushItem[]): Promise<NextResponse> {
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({
      ok: true,
      sent: 0,
      subscriptionsFound: 0,
      error: 'FCM not configured',
      detail: 'Adaugă FIREBASE_SERVICE_ACCOUNT_JSON în env (Vercel / .env.local).',
    });
  }

  const { firestore, messaging } = admin;
  const groupKey = (n: { text: string; link?: string }) => JSON.stringify([n.text, n.link || '/']);
  const byGroup = new Map<string, { text: string; link: string; userIds: string[] }>();
  for (const n of notifications) {
    const key = groupKey(n);
    const link = n.link && n.link.startsWith('http') ? n.link : `${APP_ORIGIN}${(n.link || '/').startsWith('/') ? n.link || '/' : '/' + n.link}`;
    if (!byGroup.has(key)) {
      byGroup.set(key, { text: n.text, link, userIds: [] });
    }
    const g = byGroup.get(key)!;
    if (!g.userIds.includes(n.userId)) g.userIds.push(n.userId);
  }

  let totalSent = 0;
  let lastError: string | null = null;

  for (const { text, link, userIds } of byGroup.values()) {
    if (userIds.length === 0) continue;
    const tokens: string[] = [];
    for (const uid of userIds) {
      try {
        const doc = await firestore.collection(FCM_COLLECTION).doc(uid).get();
        const data = doc?.data();
        const list = Array.isArray(data?.tokens) ? data.tokens : [];
        tokens.push(...list.filter((t: unknown) => typeof t === 'string'));
      } catch {}
    }
    const uniqueTokens = [...new Set(tokens)];
    if (uniqueTokens.length === 0) {
      lastError = 'Niciun token FCM pentru acești useri. În frontend/.env.local setează NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_APP_ID și NEXT_PUBLIC_FIREBASE_VAPID_KEY (din Firebase Console → Project settings + Cloud Messaging → Web Push). Apoi repornește dev, apasă «Permite notificări», așteaptă câteva secunde, apoi Test push.';
      continue;
    }
    try {
      const message = {
        notification: { title: 'Sistem Producție', body: text },
        webpush: {
          fcmOptions: { link },
          notification: { title: 'Sistem Producție', body: text },
        },
        data: { url: link },
      };
      const batchSize = 500;

      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const chunk = uniqueTokens.slice(i, i + batchSize);

        const res = await messaging.sendEachForMulticast({
          tokens: chunk,
          notification: message.notification,
          webpush: message.webpush,
          data: message.data,
        });

        totalSent += res.successCount;
        if (res.failureCount > 0 && res.responses.some((r) => r.error?.message)) {
          const firstError = res.responses.find((r) => r.error?.message)?.error;
          lastError = 'FCM nu a acceptat mesajul.';
          console.error('[Push Send] ❌ Eroare FCM:', firstError);
        }
      }
    } catch {
      lastError = 'Livrarea push a eșuat.';
    }
  }

  const payload: Record<string, unknown> = {
    ok: true,
    sent: totalSent,
    subscriptionsFound: totalSent,
    provider: 'fcm',
  };
  if (totalSent === 0 && lastError) payload.error = lastError;
  return NextResponse.json(payload);
}

export async function deliverLegacyPush(notifications: PushItem[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      deliver(notifications),
      new Promise<NextResponse>(resolve => {
        timer = setTimeout(() => resolve(NextResponse.json({ ok: true, sent: 0, subscriptionsFound: 0, error: 'Timeout (10s).' })), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
