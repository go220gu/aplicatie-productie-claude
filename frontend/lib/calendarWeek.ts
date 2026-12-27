/** Zi rezervată PocketBase pentru intrările din coloana „În așteptare” (shelf). */
export const CALENDAR_SHELF_DAY = "0000-00-00";
export const CALENDAR_SHELF_LABEL = "În așteptare";

export function isShelfDay(day?: string | null) {
  return day === CALENDAR_SHELF_DAY;
}

/** Primul index de slot liber pe o zi (0-based). */
export function firstFreeSlot(
  dayKey: string,
  entriesByDay: Record<string, CalendarEntry[]>
): number {
  const occupied = new Set((entriesByDay[dayKey] || []).map((e) => e.slot));
  let slot = 0;
  while (occupied.has(slot)) slot += 1;
  return slot;
}

/** După mutarea în altă zi, ridică intrările de sub slotul eliberat cu un rând. */
export function calendarSlotUpdatesAfterRemoval(
  removed: CalendarEntry,
  entries: CalendarEntry[]
): { id: string; slot: number }[] {
  return entries
    .filter((entry) => entry.id !== removed.id && entry.day === removed.day && entry.slot > removed.slot)
    .sort((a, b) => a.slot - b.slot)
    .map((entry) => ({ id: entry.id, slot: entry.slot - 1 }));
}

/** Normalizează id-uri de culori salvate în PocketBase (case/spații/diacritice). */
export function normalizeColorId(id?: string | null): string {
  return String(id || "")
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");
}

/** Minim sloturi afișate (single week). */
export const CALENDAR_MIN_SLOTS = 8;
/** Minim sloturi în multi-week (compact). */
export const CALENDAR_MIN_SLOTS_MULTI = 6;

/**
 * Câte rânduri de sloturi afișăm.
 * - cel puțin `minSlots`
 * - acoperă ultimul slot ocupat (maxSlotIndex)
 * - +1 slot gol mereu după ultimul ocupat, ca să poți adăuga comenzi noi
 */
export function slotsForDay(maxSlotIndex: number, minSlots = CALENDAR_MIN_SLOTS): number {
  // maxSlotIndex = -1 → nicio comandă; vrem totuși minSlots goale
  const lastOccupied = Math.max(-1, maxSlotIndex);
  const withSpare = lastOccupied + 2; // index 0..lastOccupied + încă un gol
  return Math.max(minSlots, withSpare);
}

// Keep actual slot IDs for drops and edits, without mounting thousands of empty rows.
export function calendarVisibleSlots(entries: Pick<CalendarEntry, "slot">[], minimum: number) {
  const occupied = new Set(entries.map(e => e.slot));
  let last = -1;
  for (const slot of occupied) last = Math.max(last, slot);
  const count = Math.min(slotsForDay(last, minimum), Math.max(minimum, occupied.size + 16));
  const rows = Array.from({ length: count }, (_, i) => i);
  for (const slot of occupied) if (slot >= count) rows.push(slot);
  return rows.sort((a, b) => a - b);
}

export function calendarPinMoves(entry: CalendarEntry, entries: CalendarEntry[]) {
  const group = entry.group_id ? entries.filter(e => e.group_id === entry.group_id) : [entry];
  const members = new Set(group.map(e => e.id));
  const reserved = new Set(entries.filter(e => e.pinned && !members.has(e.id)).map(e => e.slot));
  const moves: { id: string; slot: number; pinned?: boolean }[] = [];
  const days = new Set<string>();
  for (const member of group) {
    if (days.has(member.day)) throw new Error("Grupul are mai multe poziții pe aceeași zi. Separă-le înainte de fixare.");
    days.add(member.day);
    let target = 0;
    while (reserved.has(target)) target++;
    const rows = entries.filter(e => e.day === member.day);
    const occupant = rows.find(e => e.slot === target && e.id !== member.id);
    if (occupant) {
      const used = new Set(rows.map(e => e.slot));
      let free = 0;
      while (used.has(free) || reserved.has(free)) free++;
      moves.push({ id: occupant.id, slot: free });
    }
    moves.push({ id: member.id, slot: target, pinned: true });
  }
  return moves;
}

/** Cel puțin o celulă din rândul `slot` are observații (pe oricare zi). */
export function slotRowHasNotes(
  dayKeys: string[],
  slot: number,
  entriesByDay: Record<string, CalendarEntry[]>
): boolean {
  for (const dayKey of dayKeys) {
    const entry = entriesByDay[dayKey]?.find((e) => e.slot === slot);
    if (entry?.notes?.trim()) return true;
  }
  return false;
}

export const CALENDAR_DAY_NAMES_RO = [
  "Luni",
  "Marți",
  "Miercuri",
  "Joi",
  "Vineri",
  "Sâmbătă",
  "Duminică",
] as const;

export const CALENDAR_COLORS: {
  id: string;
  label: string;
  bg: string;
  border: string;
  text: string;
  pdf: string;
}[] = [
  { id: "", label: "Fără culoare", bg: "bg-white", border: "border-slate-200", text: "text-slate-800", pdf: "#ffffff" },
  { id: "blue", label: "Albastru", bg: "bg-blue-100", border: "border-blue-300", text: "text-blue-900", pdf: "#dbeafe" },
  { id: "green", label: "Verde", bg: "bg-emerald-100", border: "border-emerald-300", text: "text-emerald-900", pdf: "#d1fae5" },
  { id: "amber", label: "Galben", bg: "bg-amber-100", border: "border-amber-300", text: "text-amber-900", pdf: "#fef3c7" },
  { id: "red", label: "Roșu", bg: "bg-red-100", border: "border-red-300", text: "text-red-900", pdf: "#fee2e2" },
  { id: "purple", label: "Mov", bg: "bg-purple-100", border: "border-purple-300", text: "text-purple-900", pdf: "#f3e8ff" },
  { id: "pink", label: "Roz", bg: "bg-pink-100", border: "border-pink-300", text: "text-pink-900", pdf: "#fce7f3" },
  { id: "externalizat", label: "Externalizat", bg: "bg-fuchsia-100", border: "border-fuchsia-300", text: "text-fuchsia-900", pdf: "#f5d0fe" },
  { id: "lipsa_comanda", label: "Lipsa comandă", bg: "bg-orange-100", border: "border-orange-400", text: "text-orange-950", pdf: "#ffedd5" },
  { id: "slate", label: "Gri", bg: "bg-slate-200", border: "border-slate-400", text: "text-slate-900", pdf: "#e2e8f0" },
];

export function getCalendarColor(id?: string | null) {
  const nid = normalizeColorId(id);
  return (
    CALENDAR_COLORS.find((c) => normalizeColorId(c.id) === nid) || CALENDAR_COLORS[0]
  );
}

/** Legendă culori sloturi (UI + PDF). */
export const CALENDAR_COLOR_LEGEND: {
  id: string;
  label: string;
  swatch: string;
  border: string;
  /** hex pentru PDF */
  pdf: string;
  /** culoare bordură PDF (hex) */
  pdfBorder: string;
}[] = [
  { id: "done", label: "Livrat", swatch: "bg-emerald-50", border: "border-emerald-500", pdf: "#ecfdf5", pdfBorder: "#10b981" },
  { id: "blue", label: "Montaj", swatch: "bg-blue-100", border: "border-blue-300", pdf: "#dbeafe", pdfBorder: "#93c5fd" },
  { id: "amber", label: "În lucru", swatch: "bg-amber-100", border: "border-amber-300", pdf: "#fef3c7", pdfBorder: "#fcd34d" },
  { id: "purple", label: "Gata de livrare", swatch: "bg-purple-100", border: "border-purple-300", pdf: "#f3e8ff", pdfBorder: "#d8b4fe" },
  { id: "red", label: "Neintrată în producție", swatch: "bg-red-100", border: "border-red-300", pdf: "#fee2e2", pdfBorder: "#fca5a5" },
  { id: "pink", label: "Termen flexibil", swatch: "bg-pink-100", border: "border-pink-300", pdf: "#fce7f3", pdfBorder: "#f9a8d4" },
  { id: "externalizat", label: "Externalizat", swatch: "bg-fuchsia-100", border: "border-fuchsia-300", pdf: "#f5d0fe", pdfBorder: "#c084fc" },
  { id: "lipsa_comanda", label: "Lipsa comandă", swatch: "bg-orange-100", border: "border-orange-400", pdf: "#ffedd5", pdfBorder: "#fb923c" },
  { id: "slate", label: "Comandă sistată", swatch: "bg-slate-200", border: "border-slate-400", pdf: "#e2e8f0", pdfBorder: "#94a3b8" },
];

export function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Luni ca început de săptămână (Europe). */
export function startOfWeekMonday(date: Date): Date {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay(); // 0=Sun ... 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function getWeekDays(weekStart: Date): { date: Date; key: string; label: string; short: string }[] {
  const start = startOfWeekMonday(weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      key: toLocalDateStr(date),
      label: CALENDAR_DAY_NAMES_RO[i],
      short: date.toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit" }),
    };
  });
}

/** Luni–Vineri (index 0..4). */
export function getWeekdaysOnly<T>(days: T[]): T[] {
  return days.slice(0, 5);
}

/** Sâmbătă–Duminică (index 5..6). */
export function getWeekendDays<T>(days: T[]): T[] {
  return days.slice(5, 7);
}

export function formatWeekRange(weekStart: Date): string {
  const days = getWeekDays(weekStart);
  const a = days[0].date.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
  const b = days[6].date.toLocaleDateString("ro-RO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${a} – ${b}`;
}

export type OrderPreview = {
  status?: string;
  id: string; ibee_id?: string; numar?: string; client?: string; titlu?: string; descriere?: string; termen_limita?: string;
  elemente_oferta?: { denumire?: string; articol?: string; cantitate?: number; um?: string; descriere?: string }[];
};

export type CalendarEntry = {
  id: string;
  day: string;
  slot: number;
  comanda?: string;
  text?: string;
  notes?: string;
  color?: string;
  pinned?: boolean;
  done?: boolean;
  orderInProduction?: boolean;
  group_id?: string;
  expand?: {
    comanda?: OrderPreview;
  };
};

export const mapPbCalendarRows = (list: CalendarEntry[]): CalendarEntry[] =>
  list.map((r) => ({
    id: r.id,
    day: r.day,
    slot: Number(r.slot) || 0,
    comanda: typeof r.comanda === "string" ? r.comanda : r.comanda || undefined,
    text: r.text || "",
    notes: r.notes || "",
    color: r.color || "",
    pinned: !!r.pinned,
    done: !!r.done,
    group_id: r.group_id || "",
    expand: r.expand,
  }));

export function newCalendarGroupId() {
  return `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Diferență în zile calendaristice (YYYY-MM-DD), pozitiv = b după a. */
export function dayKeyDiff(a: string, b: string): number {
  const da = new Date(a + "T12:00:00").getTime();
  const db = new Date(b + "T12:00:00").getTime();
  return Math.round((db - da) / (24 * 60 * 60 * 1000));
}

export function escapePbFilter(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Filtre PocketBase: interval săptămână + shelf (mereu încărcat). */
export function calendarEntriesLoadFilter(from: string, to: string) {
  const shelf = escapePbFilter(CALENDAR_SHELF_DAY);
  return `((day >= "${from}" && day <= "${to}") || day = "${shelf}") && group_id !~ "machine-task:"`;
}
