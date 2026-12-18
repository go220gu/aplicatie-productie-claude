import type { ConfirmationSection, ConfirmationEvent } from './productionConfirmations';

type Data = Record<string, unknown>;
export type CalendarProductionStatus = { orderId: string; active: boolean; state: 'unreviewed' | 'confirmed' | 'attention' | 'unknown'; pendingReceipts: number; outdated: ConfirmationSection[]; latestRevisionId?: string; pendingRevisionId?: string };
export function validCalendarDay(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false;
  const parsed = new Date(value+'T00:00:00Z'); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}
export function activeCalendarEntry(entry: Data) { return entry.done !== true && validCalendarDay(entry.day); }
export function activeMachinePlan(plans: unknown) {
  if (!plans || typeof plans !== 'object' || Array.isArray(plans)) return false;
  const day = (value: unknown) => typeof value === 'string' ? value.slice(0,10) : value;
  return Object.values(plans).some(plan => plan && typeof plan === 'object' && plan.status !== 'finished' && (validCalendarDay(day(plan.start)) || validCalendarDay(day(plan.end))));
}
export function terminalProductionOrder(order: Data) { return ['livrat','anulata'].includes(String(order.status || '')); }
export function calendarProductionStatus(input: { orderId: string; active: boolean; signatures: Record<ConfirmationSection,string>; confirmations: Partial<Record<ConfirmationSection,ConfirmationEvent>>; pendingReceipts: number; revisions: { id: string; at: string; sections: ConfirmationSection[] }[] }): CalendarProductionStatus {
  const sections: ConfirmationSection[] = ['files','technical','materials'];
  const valid = (section: ConfirmationSection) => { const event = input.confirmations[section]; return !!event && ['confirmed','not_required'].includes(event.status) && event.signature === input.signatures[section]; };
  const outdated = sections.filter(section => { const event = input.confirmations[section]; return !!event && event.status !== 'pending' && event.signature !== input.signatures[section]; });
  const changedUnreviewed = input.revisions.some(revision => revision.sections.some(section => !valid(section)));
  const latest = [...input.revisions].sort((a,b) => b.at.localeCompare(a.at))[0];
  return { orderId: input.orderId, active: input.active, state: input.pendingReceipts || outdated.length || changedUnreviewed ? 'attention' : sections.every(valid) ? 'confirmed' : 'unreviewed', pendingReceipts: input.pendingReceipts, outdated, latestRevisionId: latest?.id };
}
