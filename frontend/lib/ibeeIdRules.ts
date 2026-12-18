import pb from '@/lib/pocketbase';

/** Valori IBEE pentru care nu se verifică duplicatul (ex. N/A pe mai multe comenzi). */
export function isIbeeDuplicateCheckSkipped(ibeeId: string): boolean {
  const v = String(ibeeId ?? '').trim().toLowerCase();
  return !v || v === 'n/a' || v === 'na' || v === '-';
}

export function escapePbFilterValue(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function getLivratStatusSlug(statusesList: { slug?: string; nume?: string }[]): string {
  // Preferă „livrata” dacă există în workflow
  const livrata = statusesList.find((s) => s.slug === 'livrata');
  if (livrata?.slug) return livrata.slug;
  const found = statusesList.find(
    (s) =>
      s.slug === 'livrat' ||
      String(s.nume ?? '').toLowerCase().includes('livrat')
  );
  return found?.slug || 'livrata';
}

export function isLivratStatus(slug: string, statusesList: { slug?: string; nume?: string }[]): boolean {
  const s = String(slug ?? '').toLowerCase();
  if (s === 'livrat' || s === 'livrata' || s === 'livrat_partial') return true;
  const def = statusesList.find((st) => st.slug === slug);
  return !!def && String(def.nume ?? '').toLowerCase().includes('livrat');
}

/**
 * Setează statusul comenzii pe livrată / livrat și scoate din Gantt (in_productie=false).
 * Returnează slug-ul folosit, sau null dacă nu s-a schimbat (deja livrată / fără id).
 */
export async function markOrderAsLivrata(orderId: string | null | undefined): Promise<string | null> {
  if (!orderId) return null;
  const statuses = await pb.collection('workflow_statuses').getFullList({
    sort: 'ordine',
    requestKey: null,
  });
  const slug = getLivratStatusSlug(statuses);

  let prevStatus = '';
  let titlu = '';
  let client = '';
  try {
    const order = await pb.collection('comenzi').getOne(orderId, {
      fields: 'id,status,titlu,client',
      requestKey: null,
    });
    prevStatus = String(order.status || '');
    titlu = String(order.titlu || '');
    client = String(order.client || '');
    if (isLivratStatus(prevStatus, statuses)) return null;
  } catch {
    // continuăm cu update; dacă id-ul e invalid, update-ul va eșua
  }

  await pb.collection('comenzi').update(orderId, {
    status: slug,
    in_productie: false,
  });

  const statusNume = statuses.find((s: any) => s.slug === slug)?.nume || slug;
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
  const conflict = existing.items[0] as any;
  return { id: conflict.id, client: conflict.client, titlu: conflict.titlu };
}
