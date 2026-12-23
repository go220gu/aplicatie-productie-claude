import type { CalendarEntry } from './calendarWeek';
import type PocketBase from 'pocketbase';
import { isOrderDelivered, isProductionStatus, type DeliveryStatus } from './orderDelivery';
import { isSurveyJob } from './surveyJobs';

export function linkedOrder(id?: string | null): id is string {
  return !!id && !isSurveyJob(id) && !id.startsWith('machine-task:');
}

// Reports also read the stored flag, including entries outside the visible week.
export async function syncCalendarChecks(pb: PocketBase, id: string, status: string, definitions: DeliveryStatus[]) {
  if (!linkedOrder(id)) return;
  const done = isOrderDelivered(status, definitions);
  if (!done && !isProductionStatus(status, definitions)) return;
  try {
    const records = pb.collection('calendar_entries');
    const rows = await records.getFullList<{ id: string }>({
      filter: pb.filter('comanda={:id} && comanda.status={:status} && done!={:done} && group_id !~ "machine-task:"', { id, status, done }),
      fields: 'id', requestKey: null,
    });
    const results = await Promise.allSettled(rows.map(row => records.update(row.id, { done }, { requestKey: null })));
    if (results.some(result => result.status === 'rejected')) throw new Error('Actualizare incompletă');
  } catch {
    window.alert('Statusul comenzii a fost salvat, dar nu am putut sincroniza toate bifele din calendar.');
  }
}

// Use the order as the source of truth across days, copies and windows.
// Never persist the colour overlay over the planner's original colour.
export function calendarDeliveryRows(rows: CalendarEntry[], definitions: DeliveryStatus[]) {
  return rows.map(row => {
    const order = row.expand?.comanda;
    if (!order?.status || !linkedOrder(row.comanda) || order.id !== row.comanda) return row;
    const done = isOrderDelivered(order.status, definitions);
    return { ...row, done, orderInProduction: !done && isProductionStatus(order.status, definitions) };
  });
}
