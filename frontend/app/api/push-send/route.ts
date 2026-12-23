import { NextResponse } from 'next/server';
import { getFirebaseAdmin } from '@/lib/firebase-admin';
import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { invalid, legacyPost, localLink } from '@/lib/server/legacyNotificationHttp';
import { deliverLegacyPush, type PushItem } from '@/lib/server/legacyPush';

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

function validPush(item: unknown): item is PushItem {
  return !!item && typeof item === 'object' &&
    'userId' in item && typeof item.userId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.userId) &&
    'text' in item && typeof item.text === 'string' && !!item.text.trim() &&
    (!('link' in item) || localLink(item.link));
}

export const POST = legacyPost(async (actor, { notifications }) => {
  if (!Array.isArray(notifications) || !notifications.length || !notifications.every(validPush)) return invalid();
  const others = notifications.filter(n => n.userId !== actor.id);
  if (others.length) {
    // A cross-account push must match an in-app notification already saved for that recipient.
    const pb = await workflowServerAccess.administrator();
    const since = new Date(Date.now() - 5 * 60000).toISOString().replace('T', ' ');
    for (const n of others) {
      const result = await pb.collection('notificari').getList(1, 1, {
        fields: 'id', requestKey: null,
        filter: pb.filter('user_id={:id} && text={:text} && link={:link} && created>={:since}', {
          id: n.userId, text: n.text, link: n.link || '/', since,
        }),
      });
      if (!result.items.length) return invalid(403);
    }
  }
  return deliverLegacyPush(notifications);
});
