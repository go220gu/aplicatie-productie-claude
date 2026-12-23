/**
 * Pontaj – nume colecții PocketBase (creează-le în Admin PB dacă lipsesc).
 *
 * departments: name (text), code (text, opțional), active (bool)
 * department_members: department (relation), user (relation), active (bool)
 * department_schedules: department (relation), weekday (number 1=Luni … 7=Duminică), time_start (text HH:mm), time_end (text HH:mm)
 * pontaj_entries: user (relation), event_type (select: sosire | plecare), exception_note (text), lat/lng/accuracy_m (number, opțional), device_id (text), server_ip (text, opțional), client_ts (text ISO, opțional)
 * pontaj_alerts: user (relation – cine a declanșat), other_user (relation, opțional), device_id (text), message (text), resolved (bool)
 * pontaj_overtime_rules: department (relation, opțional), label (text), applies_to (select: weekday | weekend), multiplier (number), threshold_minutes_after_schedule (number, opțional)
 *
 * Reguli recomandate:
 * - pontaj_entries: list/view @request.auth.id = user.id; create doar prin API cu admin SAU create cu @request.auth.id != "" && @request.data.user = @request.auth.id (fără IP de încredere).
 * - Pentru IP + alertă device: setează POCKETBASE_ADMIN_EMAIL și POCKETBASE_ADMIN_PASSWORD în env (server-only); API-ul /api/pontaj/submit creează înregistrările ca admin.
 */

export const COL_DEPARTMENTS = "departments";
export const COL_DEPARTMENT_MEMBERS = "department_members";
export const COL_DEPARTMENT_SCHEDULES = "department_schedules";
export const COL_PONTAJ_ENTRIES = "pontaj_entries";
export const COL_PONTAJ_ALERTS = "pontaj_alerts";
export const COL_PONTAJ_OVERTIME_RULES = "pontaj_overtime_rules";

export type PontajEventType = "sosire" | "plecare";

export type Department = { id: string; name: string; code?: string; active?: boolean };
export type DepartmentMember = { id: string; department: string; user: string; active?: boolean };
export type DepartmentSchedule = {
  id: string; department: string; weekday: number; time_start: string; time_end: string;
};
export type OvertimeRule = {
  id: string; department?: string; label: string; applies_to: "weekday" | "weekend";
  multiplier: number; threshold_minutes_after_schedule: number;
};
export type PontajUser = { id: string; name?: string; email: string };
export type PontajEntry = {
  id: string; user: string; created: string; event_type: PontajEventType;
  device_id?: string; exception_note?: string; lat?: number | null; lng?: number | null;
  expand?: { user?: PontajUser };
};
export type PontajAlert = { id: string; message: string; device_id?: string };

/** Fus folosit pentru „ziua de pontaj” (început/sfârșit calendaristic), indiferent de fusul serverului. */
export const PONTAJ_TIMEZONE = "Europe/Bucharest";

/** Cheie YYYY-MM-DD în calendarul Europe/Bucharest. */
export function bucharestCalendarDayKey(d: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PONTAJ_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function bucharestDayKeyFromRecordCreated(createdIso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PONTAJ_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(createdIso));
}

export function escapePbFilterValue(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
