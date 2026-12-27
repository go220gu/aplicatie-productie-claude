import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getFirebaseAdmin, FCM_COLLECTION } from '@/lib/firebase-admin';
import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';

/**
 * POST { token: string } - înregistrează token FCM pentru utilizatorul autentificat.
 * Tokenul e salvat în Firestore (Vercel poate citi/scrie Firestore).
 */
export async function POST(request: NextRequest) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const body = await request.json();
    const actor = await workflowServerAccess.authenticate(request).catch(() => null);
    if (!actor) return NextResponse.json({ error: 'Autentificarea este necesară.' }, { status: 401 });
    const userId = actor.id;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'token required' }, { status: 400 });
    }

    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: 'FCM not configured', detail: 'Setează FIREBASE_SERVICE_ACCOUNT_JSON în env.' },
        { status: 503 }
      );
    }

    const { firestore } = admin;
    const docRef = firestore.collection(FCM_COLLECTION).doc(userId);
    
    console.log('[Push Register] Înregistrez token pentru userId:', userId, 'token preview:', token.substring(0, 30) + '...');
    
    // Verifică dacă tokenul deja există
    const doc = await docRef.get();
    const existingTokens = doc.exists && Array.isArray(doc.data()?.tokens) ? doc.data()!.tokens : [];
    
    if (existingTokens.includes(token)) {
      console.log('[Push Register] ⚠️ Token deja există, skip adăugare');
      return NextResponse.json({ ok: true, registered: false, message: 'Token already exists' });
    }
    
    await docRef.set(
      {
        tokens: FieldValue.arrayUnion(token),
        updated: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    
    console.log('[Push Register] ✓ Token nou adăugat. Total tokenuri acum:', existingTokens.length + 1);
    return NextResponse.json({ ok: true, registered: true, tokensCount: existingTokens.length + 1 });
  } catch (e: unknown) {
    console.error('Push register error:', e);
    return NextResponse.json(
      { error: (e as Error)?.message || 'Server error' },
      { status: 500 }
    );
  }
}
