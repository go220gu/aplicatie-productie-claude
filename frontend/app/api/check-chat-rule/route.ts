import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function GET() {
  try {
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // Încearcă să găsești regula chat_mesaj
    const chatMesajRule = await pb.collection('notification_rules')
      .getFirstListItem('slug="chat_mesaj"')
      .catch(() => null);

    if (!chatMesajRule) {
      return NextResponse.json({
        ok: false,
        problem: '❌ Regula chat_mesaj NU EXISTĂ în PocketBase!',
        solution: 'Trebuie adăugată manual sau prin seed.'
      });
    }

    if (!chatMesajRule.active) {
      return NextResponse.json({
        ok: false,
        problem: `⚠️ Regula chat_mesaj EXISTĂ dar e DEZACTIVATĂ (active: ${chatMesajRule.active})`,
        rule: chatMesajRule,
        solution: 'Activează regula din PocketBase Admin → notification_rules → chat_mesaj → active = true'
      });
    }

    return NextResponse.json({
      ok: true,
      message: '✅ Regula chat_mesaj există și e ACTIVĂ!',
      rule: chatMesajRule
    });

  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
}
