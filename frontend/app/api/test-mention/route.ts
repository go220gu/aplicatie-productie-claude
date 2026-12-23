import { diagnosticRoute, type DiagnosticUser } from '@/lib/server/diagnosticRoute';
import type { NotificationRule } from '@/lib/notifications';

export const POST = diagnosticRoute('test-mention', async (pb, { body }) => {
  const mesaj = String(body.mesaj);
  const users = await pb.collection('users').getFullList<DiagnosticUser>({ fields: 'id,email,name,nume_complet' });
  const mentionedUsers = users.flatMap(user => {
    const matchedWith = user.name || user.nume_complet || user.email;
    return matchedWith && mesaj.includes('@' + matchedWith) ? [{ ...user, matchedWith }] : [];
  });
  const { items } = await pb.collection('notification_rules').getList<NotificationRule>(1, 1, {
    filter: 'slug="comanda_mention"', fields: 'active,template,recipients',
  });
  const rule = items[0] ?? null;
  return {
    ok: true, mesaj, totalUsers: users.length, mentionedUsers, totalMentioned: mentionedUsers.length,
    rule, ruleExists: !!rule, ruleActive: rule?.active ?? false,
  };
});
