import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  try {
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    
    // 1. Test autentificare admin
    console.log('[Test PB] Încerc autentificare admin...');
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );
    console.log('[Test PB] ✓ Admin auth OK');

    // 2. Test citire colecție push_subscriptions
    console.log('[Test PB] Încerc citire push_subscriptions...');
    const existingSubs = await pb.collection('push_subscriptions').getList(1, 5);
    console.log('[Test PB] ✓ Citire OK, găsite:', existingSubs.items.length, 'subscriptions');

    // 3. Test scriere - creem un record test
    console.log('[Test PB] Încerc scriere test...');
    const testRecord = await pb.collection('push_subscriptions').create({
      user: 'test_user_' + Date.now(),
      endpoint: 'https://test-endpoint-' + Date.now() + '.com',
      p256dh: 'test_p256dh_key',
      auth: 'test_auth_key',
      provider: 'fcm_test'
    });
    console.log('[Test PB] ✓ Scriere OK, record id:', testRecord.id);

    // 4. Test update
    console.log('[Test PB] Încerc update test...');
    await pb.collection('push_subscriptions').update(testRecord.id, {
      endpoint: testRecord.endpoint + '_updated'
    });
    console.log('[Test PB] ✓ Update OK');

    // 5. Test ștergere record test
    console.log('[Test PB] Șterg recordul test...');
    await pb.collection('push_subscriptions').delete(testRecord.id);
    console.log('[Test PB] ✓ Ștergere OK');

    return NextResponse.json({
      success: true,
      message: '✅ Toate operațiunile PocketBase au reușit!',
      details: {
        auth: 'OK',
        read: 'OK - ' + existingSubs.items.length + ' records existente',
        create: 'OK - id: ' + testRecord.id,
        update: 'OK',
        delete: 'OK'
      }
    });

  } catch (error: any) {
    console.error('[Test PB] ❌ Eroare:', error);
    return NextResponse.json({
      success: false,
      message: '❌ Eroare PocketBase',
      error: error?.message || String(error),
      details: error?.data || null
    }, { status: 500 });
  }
}
