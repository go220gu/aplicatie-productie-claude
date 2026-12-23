import { diagnosticRoute, type DiagnosticOrder } from '@/lib/server/diagnosticRoute';
import { loadLegacyRule, ruleRecipients } from '@/lib/server/legacyNotificationRule';

export const POST = diagnosticRoute('test-chat-notification', async (pb, { comandaId }) => {
  const rule = await loadLegacyRule(pb, 'chat_mesaj');
  if (!rule) throw Object.assign(new Error('Regulă lipsă'), { status: 404 });
  const order = await pb.collection('comenzi').getOne<DiagnosticOrder>(comandaId, {
    fields: 'titlu,agent_vanzari_ref,tags_persoane',
  });
  const recipients = rule.active ? await ruleRecipients(pb, comandaId, rule) : [];
  return {
    ok: true,
    rule: { active: rule.active, recipients_config: rule.recipients_config, template: rule.template },
    order: { titlu: order.titlu, agent: order.agent_vanzari_ref, tags_persoane: order.tags_persoane },
    recipients, recipientCount: recipients.length,
  };
});
