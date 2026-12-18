import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function GET() {
  try {
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    const rules = await pb.collection('notification_rules').getFullList();
    
    return NextResponse.json({
      ok: true,
      totalRules: rules.length,
      rules: rules.map((r: any) => ({
        slug: r.slug,
        active: r.active,
        template: r.template,
        recipients: r.recipients,
        category: r.category
      }))
    });
  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
}
