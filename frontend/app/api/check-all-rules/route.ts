import { diagnosticRoute } from '@/lib/server/diagnosticRoute';

export const GET = diagnosticRoute('rules', async pb => {
  const rules = await pb.collection('notification_rules').getFullList({
    sort: 'slug',
    requestKey: null
  });

  const analysis = rules.map((rule) => {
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

  return {
    ok: true,
    total: rules.length,
    active: rules.filter((r) => r.active).length,
    withNewConfig: analysis.filter(a => a.hasNewConfig).length,
    withOldConfig: analysis.filter(a => !a.hasNewConfig && a.hasOldRecipients).length,
    withoutConfig: analysis.filter(a => !a.hasNewConfig && !a.hasOldRecipients).length,
    rules: analysis
  };
});
