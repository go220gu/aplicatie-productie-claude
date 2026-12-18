import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAdmin, FCM_COLLECTION } from '@/lib/firebase-admin';

/**
 * GET { userId } - listează tokenurile FCM pentru user
 * DELETE { userId, token? } - șterge un token specific sau toate tokenurile user-ului
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body.action; // 'list' sau 'delete'
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    
    if (!userId) {
      return NextResponse.json({ error: 'userId required' }, { status: 400 });
    }

    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'FCM not configured' }, { status: 503 });
    }

    const { firestore } = admin;
    const docRef = firestore.collection(FCM_COLLECTION).doc(userId);

    if (action === 'delete') {
      const tokenToDelete = body.token; // optional - dacă lipsește, șterge toate
      
      if (tokenToDelete) {
        // Șterge un token specific
        const doc = await docRef.get();
        const data = doc.data();
        const tokens = Array.isArray(data?.tokens) ? data.tokens : [];
        const newTokens = tokens.filter((t: string) => t !== tokenToDelete);
        
        await docRef.update({ tokens: newTokens });
        console.log('[FCM Manage] Șters token pentru userId:', userId);
        return NextResponse.json({ ok: true, deleted: 1, remaining: newTokens.length });
      } else {
        // Șterge toate tokenurile
        await docRef.delete();
        console.log('[FCM Manage] Șters documentul pentru userId:', userId);
        return NextResponse.json({ ok: true, deleted: 'all' });
      }
    }

    // Default: list
    const doc = await docRef.get();
    const data = doc.data();
    const tokens = Array.isArray(data?.tokens) ? data.tokens : [];
    
    return NextResponse.json({
      ok: true,
      userId,
      tokensCount: tokens.length,
      tokens: tokens.map((t: string, idx: number) => ({
        index: idx + 1,
        preview: t.substring(0, 30) + '...' + t.substring(t.length - 15),
        full: t
      })),
      details: 'Fiecare token = 1 device. Dacă vezi duplicate (aceleași caractere), șterge-le cu Reset.'
    });

  } catch (e: unknown) {
    console.error('FCM tokens manage error:', e);
    return NextResponse.json(
      { error: (e as Error)?.message || 'Server error' },
      { status: 500 }
    );
  }
}
