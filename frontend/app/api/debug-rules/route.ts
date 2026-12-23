import { diagnosticRoute } from '@/lib/server/diagnosticRoute';
import type { NotificationRule } from '@/lib/notifications';

export const GET = diagnosticRoute('rules', async (pb) => {
  const rules = await pb.collection('notification_rules').getFullList<NotificationRule>({ fields: 'slug,active,template,recipients,category' });

  return {
    ok: true,
    totalRules: rules.length,
    rules: rules.map((r) => ({
      slug: r.slug,
      active: r.active,
      template: r.template,
      recipients: r.recipients,
      category: r.category
    }))
  };
});
