import pb from './pocketbase';
import { calendarSlotUpdatesAfterRemoval, escapePbFilter, type CalendarEntry } from './calendarWeek';
import { isCalendarDestination, type CalendarWindowDrag } from './calendarWindows';

export type CalendarWindowTransferResult = { day: string; slot: number; cloned: boolean; changed: boolean; warning?: string };
/** Read fresh records, never delete an occupant, and commit the move in one write.
 * Slot compaction is secondary: a failure there must not report the saved move as lost.
 */
export async function transferCalendarEntry(input: {
  payload: CalendarWindowDrag; day: string; slot: number; clone: boolean; userId: string; canEdit: boolean;
}): Promise<CalendarWindowTransferResult> {
  const { payload, day, userId, canEdit } = input;
  if (!canEdit || !userId || payload.userId !== userId || pb.authStore.record?.id !== userId) throw new Error('Nu ai permisiunea de a muta această comandă.');
  if (!/^[a-z0-9]{15}$/.test(payload.transferId) || !isCalendarDestination(payload.sourceDay) || !Number.isInteger(payload.sourceSlot)) throw new Error('Transferul nu este valid. Reia tragerea.');
  if (!isCalendarDestination(day) || !Number.isInteger(input.slot) || input.slot < 0 || input.slot > 10000) throw new Error('Poziția aleasă nu este validă.');
  const api = pb.collection('calendar_entries');
  const source = await api.getOne(payload.entryId, { requestKey: null }) as unknown as CalendarEntry;
  if (source.group_id?.startsWith('machine-task:')) throw new Error('Acest transfer este pentru cartonașele calendarului principal.');
  if (!source.id || !isCalendarDestination(source.day) || !Number.isInteger(source.slot)) throw new Error('Cartonașul sursă nu mai este disponibil.');
  const clone = input.clone || payload.clone;
  const payloadFor = (slot: number) => ({
    id: payload.transferId, day, slot, comanda: source.comanda || null, text: source.text || '', notes: source.notes || '', color: source.color || '',
    pinned: !!source.pinned, done: !!source.done, group_id: source.group_id || '', created_by: userId,
  });
  const previousClone = async () => {
    try {
      const record = await api.getOne(payload.transferId, { requestKey: null });
      const expected = payloadFor(Number(record.slot));
      if (Object.entries(expected).every(([key, value]) => (key === 'comanda' ? record[key] || null : record[key]) === value)) return record;
      throw new Error('Identificatorul transferului este deja folosit. Reia tragerea.');
    } catch (error) { if ((error as { status?: number }).status === 404) return null; throw error; }
  };
  if (clone) {
    const existing = await previousClone();
    if (existing) return { day, slot: Number(existing.slot), cloned: true, changed: false };
  }
  if (source.day !== payload.sourceDay || source.slot !== payload.sourceSlot) throw new Error('Cartonașul a fost mutat între timp. Reia tragerea din poziția actuală.');
  if (!clone && source.day === day && source.slot === input.slot) return { day, slot: input.slot, cloned: false, changed: false };
  const rows = await api.getFullList({ filter: `day="${escapePbFilter(day)}" && group_id !~ "machine-task:"`, requestKey: null });
  const used = new Set(rows.filter(r => clone || r.id !== source.id).map(r => Number(r.slot)));
  let slot = input.slot;
  while (used.has(slot) && slot <= 10000) slot++;
  if (slot > 10000) throw new Error('Nu mai există un slot liber în această zi.');
  if (clone) {
    try { await api.create(payloadFor(slot), { requestKey: null }); }
    catch (error) {
      // A timed-out response can follow a successful commit. The drag token is
      // also the new record ID, so retries cannot create a second clone.
      try { if (!await previousClone()) throw error; } catch { throw error; }
    }
  } else {
    try { await api.update(source.id, { day, slot }, { requestKey: null }); }
    catch (error) {
      const latest = await api.getOne(source.id, { requestKey: null }).catch(() => null);
      if (!latest || latest.day !== day || Number(latest.slot) !== slot) throw error;
    }
  }
  let warning: string | undefined;
  if (!clone && source.day !== day) {
    try {
      const remaining = await api.getFullList({ filter: `day="${escapePbFilter(source.day)}" && group_id !~ "machine-task:"`, requestKey: null });
      for (const update of calendarSlotUpdatesAfterRemoval(source, remaining as unknown as CalendarEntry[])) {
        const original = remaining.find(row => row.id === update.id)!;
        const latest = await api.getOne(update.id, { requestKey: null });
        if (latest.day !== source.day || Number(latest.slot) !== Number(original.slot)) continue;
        await api.update(update.id, { slot: update.slot }, { requestKey: null });
      }
    } catch { warning = 'Cartonașul a fost mutat, dar rândurile zilei inițiale nu au putut fi compactate complet.'; }
  }
  return { day, slot, cloned: clone, changed: true, warning };
}
