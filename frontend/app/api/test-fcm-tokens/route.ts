import { NextResponse } from 'next/server';
import { getFirebaseAdmin } from '@/lib/firebase-admin';

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({
        success: false,
        error: 'Lipsește userId'
      }, { status: 400 });
    }

    console.log('[Test FCM] Verific tokenuri pentru userId:', userId);

    // 1. Verifică dacă Firebase Admin e configurat
    const firebase = getFirebaseAdmin();
    if (!firebase) {
      return NextResponse.json({
        success: false,
        error: '❌ Firebase Admin nu e configurat (lipsește FIREBASE_SERVICE_ACCOUNT_PATH sau JSON)'
      }, { status: 500 });
    }
    console.log('[Test FCM] ✓ Firebase Admin OK');

    // 2. Citește din Firestore
    const docRef = firebase.firestore.collection('fcm_tokens').doc(userId);
    const doc = await docRef.get();

    if (!doc.exists) {
      console.log('[Test FCM] Document inexistent pentru userId:', userId);
      return NextResponse.json({
        success: true,
        message: '⚠️ Niciun token FCM salvat pentru acest user',
        details: {
          userId,
          docExists: false,
          tokens: []
        }
      });
    }

    const data = doc.data();
    const tokens = data?.tokens || [];
    console.log('[Test FCM] ✓ Găsite', tokens.length, 'tokenuri');

    return NextResponse.json({
      success: true,
      message: `✅ Găsite ${tokens.length} token(uri) FCM în Firestore`,
      details: {
        userId,
        docExists: true,
        tokensCount: tokens.length,
        tokens: tokens.map((t: string) => t.substring(0, 20) + '...' + t.substring(t.length - 10)) // Afișează parțial pentru securitate
      }
    });

  } catch (error: any) {
    console.error('[Test FCM] ❌ Eroare:', error);
    return NextResponse.json({
      success: false,
      message: '❌ Eroare la citirea tokenurilor FCM',
      error: error?.message || String(error)
    }, { status: 500 });
  }
}
