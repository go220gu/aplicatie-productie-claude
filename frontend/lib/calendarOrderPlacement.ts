import pb from './pocketbase';
import { CALENDAR_SHELF_DAY, escapePbFilter } from './calendarWeek';
import { reportCalendarProductionStatus } from './calendarOrderStatus';

/** Place a list order without ever overwriting a calendar card. The operation ID
 * makes a retry after a lost response safe within the same drag operation. */
export async function placeCalendarOrder(input: { orderId: string; day: string; slot: number; userId: string; canEdit: boolean; requestId: string }) {
  const { orderId, day, userId, requestId } = input;
  if (!input.canEdit || !userId || pb.authStore.record?.id !== userId) throw new Error('Nu ai permisiunea de a programa această comandă.');
  if (!/^[a-z0-9]{15}$/.test(orderId) || !/^[a-z0-9]{15}$/.test(requestId)) throw new Error('Comanda sau operația nu este validă.');
  const parsedDay = new Date(`${day}T12:00:00Z`);
  if ((day !== CALENDAR_SHELF_DAY && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsedDay.getTime()) || parsedDay.toISOString().slice(0, 10) !== day)) || !Number.isInteger(input.slot) || input.slot < 0 || input.slot > 10000) throw new Error('Poziția aleasă nu este validă.');
  await pb.collection('comenzi').getOne(orderId, { fields: 'id', requestKey: null });
  const api = pb.collection('calendar_entries');
  const previous = await api.getOne(requestId, { requestKey: null }).catch(error => { if (error.status === 404) return null; throw error; });
  if (previous) {
    if (previous.comanda !== orderId || previous.day !== day || previous.created_by !== userId) throw new Error('Operația este deja folosită. Reia tragerea.');
    return previous;
  }
  const rows = await api.getFullList({ filter: `day="${escapePbFilter(day)}" && group_id !~ "machine-task:"`, fields: 'slot', requestKey: null });
  const occupied = new Set(rows.map(row => Number(row.slot)));
  let slot = input.slot;
  while (occupied.has(slot) && slot <= 10000) slot++;
  if (slot > 10000) throw new Error('Nu mai există un slot liber în această zi.');
  const body = { id: requestId, comanda: orderId, day, slot, created_by: userId, text: '', notes: '', color: '', group_id: '', done: false, pinned: false };
  let saved;
  try { saved = await api.create(body, { requestKey: null }); }
  catch (error) {
    const committed = await api.getOne(requestId, { requestKey: null }).catch(() => null);
    if (!committed || !Object.entries(body).every(([key, value]) => committed[key] === value)) throw error;
    saved = committed;
  }
  await reportCalendarProductionStatus(orderId);
  return saved;
}
