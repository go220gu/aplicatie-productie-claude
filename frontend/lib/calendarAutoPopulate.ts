import { reportCalendarProductionStatus } from './calendarOrderStatus';
import pb from "@/lib/pocketbase";
import {
  getWeekDays,
  toLocalDateStr,
  type CalendarEntry,
} from "@/lib/calendarWeek";

/** Statusuri excluse de la auto-populare (slug + variante). */
const EXCLUDED_STATUS_SLUGS = new Set([
  "anulata",
  "anulat",
  "livrat",
  "livrata",
  "livrat_partial",
  "livratpartial",
  "on_hold",
  "onhold",
  "necesar_cotatie",
  "necesarcotatie",
]);

function normalizeStatusKey(status: string): string {
  return String(status || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/[\s-]+/g, "_");
}

/** true = nu includem comanda în auto-populare */
export function isAutoPopulateExcludedStatus(status: string): boolean {
  const key = normalizeStatusKey(status);
  if (!key) return false;
  if (EXCLUDED_STATUS_SLUGS.has(key)) return true;

  const raw = String(status || "").toLowerCase();
  if (raw.includes("on hold") || raw.includes("on_hold")) return true;
  if (raw.includes("necesar") && raw.includes("cotat")) return true;
  return false;
}

/** Doar deadline fix (sau lipsă tip → tratat ca fix, ca în restul app). */
export function isFixedDeadline(tip?: string | null): boolean {
  const t = String(tip ?? "").trim().toLowerCase();
  return !t || t === "fix";
}

export function deadlineDayKey(termenLimita: string): string | null {
  if (!termenLimita) return null;
  const d = new Date(termenLimita);
  if (Number.isNaN(d.getTime())) return null;
  return toLocalDateStr(d);
}

export type AutoPopulateOrder = {
  id: string;
  ibee_id?: string; numar?: string;
  client?: string;
  titlu?: string;
  termen_limita?: string;
  tip_deadline?: string;
  status?: string;
};

export type AutoPopulateResult = {
  added: number;
  skippedExisting: number;
  skippedStatus: number;
  skippedTip: number;
  skippedOutOfWeek: number;
  candidates: number;
};

/**
 * Populează calendarul pentru săptămâna `weekStart` (Luni–Duminică)
 * cu comenzile care au tip_deadline=fix și termen_limita în acea săptămână.
 */
export async function autoPopulateCalendarWeek(opts: {
  weekStart: Date;
  existingEntries: CalendarEntry[];
  userId?: string;
}): Promise<AutoPopulateResult> {
  const days = getWeekDays(opts.weekStart);
  const fromKey = days[0].key;
  const toKey = days[6].key;
  const weekKeys = new Set(days.map((d) => d.key));

  // Interval mai larg pentru timezone; filtrăm exact pe zi locală client-side.
  const filterFrom = `${fromKey} 00:00:00`;
  const filterTo = `${toKey} 23:59:59`;

  const orders = (await pb.collection("comenzi").getFullList({
    filter: `status != "cerere" && termen_limita >= "${filterFrom}" && termen_limita <= "${filterTo}"`,
    fields: "id,ibee_id,numar,client,titlu,termen_limita,tip_deadline,status",
    sort: "termen_limita,ibee_id",
    requestKey: null,
  })) as AutoPopulateOrder[];

  const alreadyInWeek = new Set(
    opts.existingEntries
      .filter((e) => weekKeys.has(e.day) && e.comanda)
      .map((e) => e.comanda as string)
  );

  // Sloturi ocupate per zi (mutabile pe măsură ce creăm)
  const occupied = new Map<string, Set<number>>();
  for (const d of days) occupied.set(d.key, new Set());
  for (const e of opts.existingEntries) {
    if (!weekKeys.has(e.day)) continue;
    occupied.get(e.day)?.add(e.slot);
  }

  const nextFreeSlot = (dayKey: string): number => {
    const set = occupied.get(dayKey) || new Set();
    let s = 0;
    while (set.has(s)) s += 1;
    set.add(s);
    occupied.set(dayKey, set);
    return s;
  };

  const result: AutoPopulateResult = {
    added: 0,
    skippedExisting: 0,
    skippedStatus: 0,
    skippedTip: 0,
    skippedOutOfWeek: 0,
    candidates: orders.length,
  };

  const toCreate: { day: string; slot: number; comanda: string }[] = [];

  for (const order of orders) {
    if (!isFixedDeadline(order.tip_deadline)) {
      result.skippedTip += 1;
      continue;
    }
    if (isAutoPopulateExcludedStatus(order.status || "")) {
      result.skippedStatus += 1;
      continue;
    }
    const dayKey = deadlineDayKey(order.termen_limita || "");
    if (!dayKey || !weekKeys.has(dayKey)) {
      result.skippedOutOfWeek += 1;
      continue;
    }
    if (alreadyInWeek.has(order.id)) {
      result.skippedExisting += 1;
      continue;
    }

    const slot = nextFreeSlot(dayKey);
    alreadyInWeek.add(order.id);
    toCreate.push({ day: dayKey, slot, comanda: order.id });
  }

  for (const item of toCreate) {
    await pb.collection("calendar_entries").create({
      day: item.day,
      slot: item.slot,
      comanda: item.comanda,
      text: "",
      notes: "",
      color: "",
      pinned: false,
      done: false,
      group_id: "",
      created_by: opts.userId || undefined,
    });
    await reportCalendarProductionStatus(item.comanda);
    result.added += 1;
  }

  return result;
}

/** Label scurt pentru confirmare UI */
export function autoPopulateWeekLabel(weekStart: Date): string {
  const days = getWeekDays(weekStart);
  const a = days[0].date.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
  const b = days[6].date.toLocaleDateString("ro-RO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${a} – ${b}`;
}
