import { diagnosticRoute } from '@/lib/server/diagnosticRoute';
import { getFirebaseAdmin, FCM_COLLECTION } from '@/lib/firebase-admin';

export const POST = diagnosticRoute('test-fcm-tokens', async (_, { body }) => {
  const firebase = getFirebaseAdmin();
  if (!firebase) throw Object.assign(new Error('Firebase indisponibil'), { status: 503 });
  const userId = String(body.userId);
  const doc = await firebase.firestore.collection(FCM_COLLECTION).doc(userId).get();
  const tokens: unknown = doc.data()?.tokens;
  const tokensCount = Array.isArray(tokens) ? tokens.filter(t => typeof t === 'string' && t.length > 0).length : 0;
  return { success: true, details: { userId, docExists: doc.exists, tokensCount } };
});
