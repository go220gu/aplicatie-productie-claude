import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { invalid, legacyPost, localLink } from '@/lib/server/legacyNotificationHttp';
import { deliverLegacyPush } from '@/lib/server/legacyPush';
import { loadLegacyRule, ruleRecipients } from '@/lib/server/legacyNotificationRule';
import { NOTIFICATION_SLUGS } from '@/lib/notificationEvents';

export const POST = legacyPost(async (actor, { slug, payload, context }) => {
  if (typeof slug !== 'string' || !Object.hasOwn(NOTIFICATION_SLUGS, slug)) return invalid();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return invalid();
  if (!context || typeof context !== 'object' || !('comandaId' in context)) return invalid();
  const { comandaId } = context;
  if (typeof comandaId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(comandaId)) return invalid();
  if ('extraUserIds' in context) return invalid();
  const link = 'link' in context && context.link ? context.link : '/comenzi/' + comandaId;
  if (!localLink(link)) return invalid();

  await actor.client.collection('comenzi').getOne(comandaId, { fields: 'id', requestKey: null });
  const pb = await workflowServerAccess.administrator();
  const rule = await loadLegacyRule(pb, slug);
  if (!rule?.active) return Response.json({ ok: false, error: 'Rule not found or inactive' });
  const ids = await ruleRecipients(pb, comandaId, rule);
  if (!ids.length) return Response.json({ ok: false, error: 'No recipients found' });
  const fields = new Map(Object.entries(payload));
  const message = (rule.template || '').replace(/\{(\w+)\}/g, (original, key: string) =>
    fields.has(key) ? String(fields.get(key) ?? '?') : original
  );
  const text = getIconForSlug(slug) + ' ' + message;
  await Promise.all(ids.map(user_id => pb.collection('notificari').create({
    user_id, text, link, citit: false, tip: 'info',
  }, { requestKey: null })));
  await deliverLegacyPush(ids.map(userId => ({ userId, text, link }))).catch(() => undefined);
  return Response.json({ ok: true, recipientCount: ids.length });
});

function getIconForSlug(slug: string): string {
  const icons: Record<string, string> = {
    comanda_noua: '📋',
    comanda_status: '🔄',
    comanda_prioritate: '⚠️',
    comanda_in_productie: '▶️',
    comanda_iesit_productie: '⏹️',
    flux_led: '🚦',
    chat_mesaj: '💬',
    chat_fisiere: '📎',
    chat_mesaj_rapid: '✉️',
    gantt_suplimentare: '📅',
    gantt_perioada_modificata: '📆',
    gantt_comanda_mutata: '🔀',
    gantt_job_zi_curenta: '🆕',
    operator_activitate: '🔧',
    estimari_modificate: '📐',
    aprovizionare_modificata: '📦',
    comanda_tag_modificat: '🏷️',
    logistica_modificata: '🚚',
    detalii_modificate: '📝',
    comanda_mention: '👤',
    deadline_mutat: '⏰',
  };
  return icons[slug] || '🔔';
}
