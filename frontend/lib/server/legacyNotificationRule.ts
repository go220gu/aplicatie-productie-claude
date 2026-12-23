import type PocketBase from 'pocketbase';
import { getRecipientIdsForOrder, usersWithRole, type NotificationRule, type RecipientsConfig } from '../notifications';

type StoredRule = Omit<NotificationRule, 'recipients_config'> & { recipients_config?: RecipientsConfig | string };

export async function loadLegacyRule(pb: PocketBase, slug: string) {
  const { items } = await pb.collection('notification_rules').getList<StoredRule>(1, 1, {
    filter: pb.filter('slug={:slug}', { slug }), requestKey: null,
  });
  return items[0] ?? null;
}

export async function ruleRecipients(pb: PocketBase, orderId: string, rule: StoredRule) {
  const raw = rule.recipients_config;
  const config: RecipientsConfig | undefined = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (typeof raw === 'string' && (!config || typeof config !== 'object' || Array.isArray(config))) return [];
  if (!config || !Object.keys(config).length) {
    return rule.recipients ? getRecipientIdsForOrder(orderId, rule.recipients, pb) : [];
  }
  const ids = new Set<string>();
  const add = async (type: string) => {
    for (const id of await getRecipientIdsForOrder(orderId, type, pb)) ids.add(id);
  };
  if (config.toti_userii === true) {
    await add('toti_userii');
  } else {
    const agent = config.agent === true || config.toti_din_comanda === true;
    const operators = config.operators === true || config.toti_din_comanda === true;
    if (agent || operators) await add(agent && operators ? 'agent_si_operators' : agent ? 'agent' : 'operators');
    if (config.admins === true) await add('admins');
    if (config.aprovizionare === true) {
      for (const user of await usersWithRole('aprovizionare', pb)) ids.add(user.id);
    }
  }
  if (Array.isArray(config.custom_users)) {
    for (const id of config.custom_users) if (typeof id === 'string' && id) ids.add(id);
  }
  return [...ids];
}
