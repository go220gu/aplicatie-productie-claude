import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAdmin, FCM_COLLECTION } from '@/lib/firebase-admin';

const APP_ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || 'https://go220gu.com').replace(/\/$/, '');
const POST_HANDLER_TIMEOUT_MS = 10_000;

/** GET: verificare provider (FCM) */
export async function GET() {
  const admin = getFirebaseAdmin();
  return NextResponse.json({
    ok: true,
    route: 'push-send',
    method: 'POST to send',
    provider: admin ? 'fcm' : 'none',
    hint: !admin
      ? 'Setează FIREBASE_SERVICE_ACCOUNT_JSON în env (JSON service account din Firebase Console).'
      : undefined,
  });
}

async function runPostLogic(request: NextRequest): Promise<NextResponse> {
  const body = await request.json();
  const notifications = body?.notifications as Array<{ userId: string; text: string; link?: string }> | undefined;
  if (!Array.isArray(notifications) || notifications.length === 0) {
    return NextResponse.json({ error: 'notifications array required' }, { status: 400 });
  }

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
  const groupKey = (n: { text: string; link?: string }) => `${n.text}|${n.link || '/'}`;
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
      } catch (_) {}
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
      console.log('[Push Send] Trimit la', uniqueTokens.length, 'tokenuri. Message:', JSON.stringify(message, null, 2));
      for (let i = 0; i < uniqueTokens.length; i += batchSize) {
        const chunk = uniqueTokens.slice(i, i + batchSize);
        console.log('[Push Send] Batch', i / batchSize + 1, ':', chunk.length, 'tokenuri');
        const res = await messaging.sendEachForMulticast({
          tokens: chunk,
          notification: message.notification,
          webpush: message.webpush,
          data: message.data,
        });
        console.log('[Push Send] FCM răspuns:', {
          successCount: res.successCount,
          failureCount: res.failureCount,
          responses: res.responses.map((r, idx) => ({
            index: idx,
            success: r.success,
            messageId: r.messageId,
            error: r.error ? {
              code: r.error.code,
              message: r.error.message
            } : null
          }))
        });
        totalSent += res.successCount;
        if (res.failureCount > 0 && res.responses.some((r) => r.error?.message)) {
          const firstError = res.responses.find((r) => r.error?.message)?.error;
          lastError = firstError?.message ?? lastError;
          console.error('[Push Send] ❌ Eroare FCM:', firstError);
        }
      }
    } catch (err: unknown) {
      lastError = (err as Error)?.message ?? String(err);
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

export async function POST(request: NextRequest) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const res = await Promise.race([
      runPostLogic(request),
      new Promise<NextResponse>((_, reject) =>
        setTimeout(() => reject(new Error('SERVER_TIMEOUT')), POST_HANDLER_TIMEOUT_MS)
      ),
    ]).catch((err: Error): NextResponse => {
      if (err?.message === 'SERVER_TIMEOUT') {
        return NextResponse.json({
          ok: true,
          sent: 0,
          subscriptionsFound: 0,
          error: `Timeout (${POST_HANDLER_TIMEOUT_MS / 1000}s).`,
        });
      }
      return NextResponse.json({ ok: false, sent: 0, error: err?.message || 'Server error' }, { status: 500 });
    });
    return res;
  } catch (e: unknown) {
    console.error('Push send error:', e);
    return NextResponse.json({ error: (e as Error)?.message || 'Server error' }, { status: 500 });
  }
}
