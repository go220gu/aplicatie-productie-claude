import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function GET() {
  try {
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    const rules = await pb.collection('notification_rules').getFullList({
      sort: 'slug',
      requestKey: null
    });

    const analysis = rules.map((rule: any) => {
      const hasNewConfig = rule.recipients_config && typeof rule.recipients_config === 'object' && Object.keys(rule.recipients_config).length > 0;
      const hasOldRecipients = !!rule.recipients;
      
      return {
        slug: rule.slug,
        active: rule.active,
        hasNewConfig: hasNewConfig,
        hasOldRecipients: hasOldRecipients,
        recipients_config: rule.recipients_config,
        recipients: rule.recipients,
        status: hasNewConfig ? '✅ Nou format' : (hasOldRecipients ? '⚠️ Format vechi' : '❌ Fără config')
      };
    });

    return NextResponse.json({
      ok: true,
      total: rules.length,
      active: rules.filter((r: any) => r.active).length,
      withNewConfig: analysis.filter(a => a.hasNewConfig).length,
      withOldConfig: analysis.filter(a => !a.hasNewConfig && a.hasOldRecipients).length,
      withoutConfig: analysis.filter(a => !a.hasNewConfig && !a.hasOldRecipients).length,
      rules: analysis
    });

  } catch (error: any) {
    console.error('[Check All Rules] EROARE:', error);
    return NextResponse.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
}
