import pb from '@/lib/pocketbase';
import { syncCalendarChecks } from './calendarDelivery';
import { isOrderDelivered, isProductionStatus } from './orderDelivery';

/** Valori IBEE pentru care nu se verifică duplicatul (ex. N/A pe mai multe comenzi). */
export function isIbeeDuplicateCheckSkipped(ibeeId: string): boolean {
  const v = String(ibeeId ?? '').trim().toLowerCase();
  return !v || v === 'n/a' || v === 'na' || v === '-';
}

export function escapePbFilterValue(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function getLivratStatusSlug(statusesList: { slug?: string; nume?: string }[]): string {
  return statusesList.find(s => s.slug === 'livrata')?.slug
    || statusesList.find(s => s.slug && isOrderDelivered(s.slug, statusesList))?.slug || 'livrata';
}

export async function setCalendarOrderDelivery(orderId: string, done: boolean): Promise<string | null> {
  const statuses = await pb.collection('workflow_statuses').getFullList<{ slug?: string; nume?: string }>({
    sort: 'ordine',
    requestKey: null,
  });
  const slug = done ? getLivratStatusSlug(statuses)
    : statuses.find(s => s.slug && isProductionStatus(s.slug, statuses))?.slug;
  if (!slug) throw new Error('Lipsește statusul „În producție” din configurare.');
  const order = await pb.collection('comenzi').getOne(orderId, {
    fields: 'id,status,titlu,client', requestKey: null,
  });
  if (done ? isOrderDelivered(order.status, statuses) : isProductionStatus(order.status, statuses)) return null;
  const titlu = String(order.titlu || '');
  const client = String(order.client || '');
  await pb.collection('comenzi').update(orderId, done ? { status: slug, in_productie: false } : { status: slug });
  await syncCalendarChecks(pb, orderId, slug, statuses);
  const statusNume = statuses.find(s => s.slug === slug)?.nume || slug;
  try {
    const { sendFromRule, sendStatusNotificationRules } = await import('@/lib/notifications');
    await sendFromRule(
      'comanda_status',
      { titlu, client, status: statusNume },
      { comandaId: orderId, link: `/comenzi/${orderId}` }
    );
    await sendStatusNotificationRules(orderId, slug, { titlu, client, status: statusNume });
  } catch {
    // notificările nu blochează marcarea ca livrată
  }

  return slug;
}

/**
 * Sincronizează termen_limita și tip_deadline pe o comandă cu ziua din calendar.
 * Dacă tip_deadline nu e "fix", îl schimbă în "fix".
 * Returnează true dacă s-a făcut update, false dacă erau deja sincronizate.
 */
export async function syncOrderDeliveryToCalendarDay(
  orderId: string,
  calendarDayKey: string
): Promise<boolean> {
  if (!orderId || !calendarDayKey) return false;
  const order = await pb.collection('comenzi').getOne(orderId, {
    fields: 'id,termen_limita,tip_deadline',
    requestKey: null,
  });
  const currentDate = order.termen_limita
    ? new Date(order.termen_limita).toISOString().split('T')[0]
    : '';
  const currentTip = String(order.tip_deadline || '').toLowerCase().trim();
  const alreadySynced = currentDate === calendarDayKey && (currentTip === 'fix' || currentTip === '');
  if (alreadySynced) return false;

  await pb.collection('comenzi').update(orderId, {
    termen_limita: `${calendarDayKey} 12:00:00`,
    tip_deadline: 'fix',
  });
  return true;
}

export async function findIbeeDuplicate(
  ibeeId: string,
  excludeId?: string
): Promise<{ id: string; client: string; titlu: string } | null> {
  const trimmed = String(ibeeId ?? '').trim();
  if (isIbeeDuplicateCheckSkipped(trimmed)) return null;
  const esc = escapePbFilterValue(trimmed);
  const filter = excludeId
    ? `ibee_id="${esc}" && id!="${excludeId}"`
    : `ibee_id="${esc}"`;
  const existing = await pb.collection('comenzi').getList(1, 1, { filter });
  if (existing.totalItems === 0) return null;
  const conflict = existing.items[0];
  return { id: conflict.id, client: conflict.client, titlu: conflict.titlu };
}
