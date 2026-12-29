import jsPDF from "./limba/jspdf";
import {
  CALENDAR_MIN_SLOTS,
  CALENDAR_SHELF_DAY,
  CALENDAR_SHELF_LABEL,
  formatWeekRange,
  getWeekDays,
  getWeekendDays,
  getWeekdaysOnly,
  type CalendarEntry,
} from "@/lib/calendarWeek";
import { culoareIntrare, LEGENDA_IMPLICITA, nuante, type CuloareLegenda } from "@/lib/calendarLegenda";

function stripDiacritics(s: string) {
  const map: Record<string, string> = {
    ă: "a",
    â: "a",
    î: "i",
    ș: "s",
    ț: "t",
    Ă: "A",
    Â: "A",
    Î: "I",
    Ș: "S",
    Ț: "T",
  };
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ăâîșțĂÂÎȘȚ]/g, (c) => map[c] ?? c)
    .replace(/ș|ş/gi, "s")
    .replace(/ț|ţ/gi, "t");
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16) || 0,
    parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0,
  ];
}

function entryAtSlot(entries: CalendarEntry[], slot: number) {
  return entries.find((e) => e.slot === slot) || null;
}

function buildCellLines(entry: CalendarEntry, legenda: readonly CuloareLegenda[]): string[] {
  const cmd = entry.expand?.comanda;
  const lines: string[] = [];
  const nume = culoareIntrare(legenda, entry).nume?.toUpperCase();
  if (entry.done) lines.push('[LIVRAT]');
  if (nume && !(entry.done && nume === 'LIVRAT')) lines.push(nume);
  if (cmd) {
    if (cmd.ibee_id || cmd.numar) lines.push(`#${cmd.ibee_id || cmd.numar}`);
    if (cmd.client) lines.push(String(cmd.client));
    if (cmd.titlu) lines.push(String(cmd.titlu));
  } else if (entry.text) {
    lines.push(String(entry.text));
  }
  if (entry.notes) lines.push(`* ${entry.notes}`);
  return lines.map(stripDiacritics).filter(Boolean);
}

type PdfDayCol = {
  key: string;
  label: string;
  short: string;
  entries: CalendarEntry[];
  isShelf?: boolean;
};

export type CalendarPdfWeekendMode = "always" | "never" | "with-entries";

function drawLegend(doc: jsPDF, margin: number, titleH: number, legendH: number, format: "a4" | "a3", legenda: readonly CuloareLegenda[]) {
  const legendFont = format === "a3" ? 6.5 : 5.8;
  const sw = format === "a3" ? 2.8 : 2.4;
  const gapItem = format === "a3" ? 3.2 : 2.6;
  doc.setFontSize(legendFont);
  doc.setFont("helvetica", "normal");
  let lx = margin;
  const ly = margin + titleH + legendH / 2 + 0.3;
  for (const item of legenda) {
    const [fr, fg, fb] = hexToRgb(nuante(item.culoare).fundal);
    const [br, bg, bb] = hexToRgb(item.culoare);
    doc.setFillColor(fr, fg, fb);
    doc.setDrawColor(br, bg, bb);
    doc.setLineWidth(0.25);
    doc.rect(lx, ly - sw / 2, sw, sw, "FD");
    lx += sw + 1;
    const label = stripDiacritics(item.nume);
    doc.setTextColor(226, 232, 240);
    doc.text(label, lx, ly + 0.7);
    const tw = doc.getTextWidth(label);
    lx += tw + gapItem;
  }
}

function drawWeekGrid(
  doc: jsPDF,
  opts: {
    title: string;
    columns: PdfDayCol[];
    format: "a4" | "a3";
    minSlots?: number;
    legenda?: readonly CuloareLegenda[];
  }
) {
  const { title, columns, format, minSlots = CALENDAR_MIN_SLOTS, legenda = LEGENDA_IMPLICITA } = opts;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = format === "a3" ? 10 : 8;
  const titleH = format === "a3" ? 8 : 7;
  const legendH = format === "a3" ? 7 : 6.5;
  const headerH = titleH + legendH + 1;
  const colCount = columns.length;
  const colGap = colCount >= 7 ? 1.2 : 1.8;
  const usableW = pageW - margin * 2;
  const colW = (usableW - colGap * (colCount - 1)) / colCount;
  const dayHeaderH = 8;
  const bodyTop = margin + headerH + 2 + dayHeaderH;

  const maxSlot = Math.max(
    minSlots - 1,
    ...columns.flatMap((d) => d.entries.map((e) => e.slot)),
    0
  );
  const maxRows = maxSlot + 1;
  const bodyH = pageH - bodyTop - margin;
  const rowGap = 0.8;
  const rowH = (bodyH - rowGap * (maxRows - 1)) / maxRows;
  const padX = 1.2;
  const padY = 1.4;
  const textW = colW - padX * 2;
  const fontSize = Math.max(6.5, Math.min(format === "a3" ? 9 : 8, rowH * 0.28));
  const lineH = Math.max(2.3, fontSize * 0.42);

  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, pageW, margin + headerH, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(format === "a3" ? 13 : 11);
  doc.setFont("helvetica", "bold");
  doc.text(stripDiacritics(title), margin, margin + titleH - 1.5);
  drawLegend(doc, margin, titleH, legendH, format, legenda);

  columns.forEach((day, di) => {
    const x = margin + di * (colW + colGap);
    if (day.isShelf) {
      doc.setFillColor(224, 231, 255);
      doc.setDrawColor(129, 140, 248);
    } else {
      doc.setFillColor(226, 232, 240);
      doc.setDrawColor(148, 163, 184);
    }
    doc.rect(x, bodyTop - dayHeaderH, colW, dayHeaderH - 0.4, "FD");
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(colCount >= 7 ? 7 : 8);
    doc.setFont("helvetica", "bold");
    const header = day.isShelf
      ? stripDiacritics(`${day.label} (${day.entries.length})`)
      : stripDiacritics(`${day.label} ${day.short}`);
    doc.text(header, x + colW / 2, bodyTop - dayHeaderH / 2 + 1.2, {
      align: "center",
      maxWidth: colW - 2,
    });
  });

  for (let r = 0; r < maxRows; r++) {
    const y = bodyTop + r * (rowH + rowGap);
    columns.forEach((day, di) => {
      const x = margin + di * (colW + colGap);
      const entry = entryAtSlot(day.entries, r);
      const isDone = !!entry?.done;
      const nuanta = culoareIntrare(legenda, entry);
      const [rr, gg, bb] = hexToRgb(nuanta.fundal);

      doc.setFillColor(rr, gg, bb);
      doc.setDrawColor(...(isDone ? hexToRgb(nuanta.margine) : [180, 190, 200] as [number, number, number]));
      doc.setLineWidth(isDone ? 0.45 : 0.2);
      doc.rect(x, y, colW, rowH, "FD");

      if (!entry) return;

      const logical = buildCellLines(entry, legenda);
      const drawn: string[] = [];
      doc.setFontSize(fontSize);
      doc.setFont("helvetica", "normal");
      for (const line of logical) {
        const parts = doc.splitTextToSize(line, textW) as string[];
        for (const p of parts) drawn.push(p);
      }

      const maxLines = Math.max(1, Math.floor((rowH - padY * 2) / lineH));
      const visible = drawn.slice(0, maxLines);
      if (drawn.length > maxLines) {
        const last = visible[visible.length - 1] || "";
        visible[visible.length - 1] = (last.length > 3 ? last.slice(0, -3) : last) + "...";
      }

      doc.setTextColor(...(isDone ? hexToRgb(nuanta.text) : [15, 23, 42] as [number, number, number]));
      let ty = y + padY + lineH * 0.85;
      for (let i = 0; i < visible.length; i++) {
        if (i === 0 && (visible[i].startsWith("#") || visible[i].startsWith("["))) {
          doc.setFont("helvetica", "bold");
        } else {
          doc.setFont("helvetica", "normal");
        }
        doc.text(visible[i], x + padX, ty);
        ty += lineH;
        if (ty > y + rowH - 0.8) break;
      }
    });
  }
}

function weekColumns(
  weekStart: Date,
  entriesByDay: Record<string, CalendarEntry[]>,
  includeWeekend: boolean,
  shelfEntries?: CalendarEntry[]
): PdfDayCol[] {
  const daysMetaAll = getWeekDays(weekStart);
  const daysMeta = includeWeekend ? daysMetaAll : getWeekdaysOnly(daysMetaAll);
  const cols: PdfDayCol[] = [];
  if (shelfEntries) {
    cols.push({
      key: "shelf",
      label: CALENDAR_SHELF_LABEL,
      short: "",
      entries: [...shelfEntries].sort((a, b) => a.slot - b.slot),
      isShelf: true,
    });
  }
  for (const d of daysMeta) {
    cols.push({
      key: d.key,
      label: d.label,
      short: d.short,
      entries: [...(entriesByDay[d.key] || [])].sort((a, b) => a.slot - b.slot),
    });
  }
  return cols;
}

function weekTitle(weekStart: Date, includeWeekend: boolean) {
  const daysMetaAll = getWeekDays(weekStart);
  const daysMeta = includeWeekend ? daysMetaAll : getWeekdaysOnly(daysMetaAll);
  const rangeLabel = includeWeekend
    ? formatWeekRange(weekStart)
    : (() => {
        const a = daysMeta[0].date.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
        const b = daysMeta[daysMeta.length - 1].date.toLocaleDateString("ro-RO", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
        return `${a} – ${b}`;
      })();
  return `Calendar — ${rangeLabel}`;
}

export function exportCalendarWeekPdf(opts: {
  weekStart: Date;
  entriesByDay: Record<string, CalendarEntry[]>;
  format: "a4" | "a3";
  includeWeekend?: boolean;
  includeShelf?: boolean;
  shelfEntries?: CalendarEntry[];
  legenda?: readonly CuloareLegenda[];
}) {
  const {
    weekStart,
    entriesByDay,
    format,
    includeWeekend = true,
    includeShelf = true,
    shelfEntries,
    legenda,
  } = opts;
  const shelf = includeShelf ? shelfEntries || entriesByDay[CALENDAR_SHELF_DAY] || [] : undefined;
  const columns = weekColumns(weekStart, entriesByDay, includeWeekend, shelf && shelf.length ? shelf : undefined);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format });
  drawWeekGrid(doc, {
    title: weekTitle(weekStart, includeWeekend),
    columns,
    format,
    legenda,
  });

  const daysMeta = includeWeekend ? getWeekDays(weekStart) : getWeekdaysOnly(getWeekDays(weekStart));
  const fname = `calendar_${daysMeta[0].key}_${daysMeta[daysMeta.length - 1].key}_${format}.pdf`;
  doc.save(fname);
}

export function exportCalendarRangePdf(opts: {
  weekStarts: Date[];
  entriesByDay: Record<string, CalendarEntry[]>;
  format: "a4" | "a3";
  weekendMode?: CalendarPdfWeekendMode;
  includeShelf?: boolean;
  shelfEntries?: CalendarEntry[];
  legenda?: readonly CuloareLegenda[];
}) {
  const {
    weekStarts,
    entriesByDay,
    format,
    weekendMode = "always",
    includeShelf = true,
    shelfEntries,
    legenda,
  } = opts;
  if (!weekStarts.length) return;

  const shelf = includeShelf ? shelfEntries || entriesByDay[CALENDAR_SHELF_DAY] || [] : [];
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format });

  weekStarts.forEach((ws, i) => {
    if (i > 0) doc.addPage(format, "landscape");
    const includeWeekend = weekendMode === "always" || (
      weekendMode === "with-entries" &&
      getWeekendDays(getWeekDays(ws)).some((day) => (entriesByDay[day.key]?.length || 0) > 0)
    );
    const columns = weekColumns(ws, entriesByDay, includeWeekend, undefined);
    drawWeekGrid(doc, {
      title: weekTitle(ws, includeWeekend) + (weekStarts.length > 1 ? `  (${i + 1}/${weekStarts.length})` : ""),
      columns,
      format,
      legenda,
    });
  });

  if (shelf.length) {
    doc.addPage(format, "landscape");
    const sorted = [...shelf].sort((a, b) => a.slot - b.slot);
    const colCount = Math.min(6, Math.max(3, Math.ceil(sorted.length / 8)));
    const perCol = Math.ceil(sorted.length / colCount) || 1;
    const shelfCols: PdfDayCol[] = Array.from({ length: colCount }, (_, i) => ({
      key: `shelf-${i}`,
      label: i === 0 ? CALENDAR_SHELF_LABEL : " ",
      short: sorted.length
        ? `${i * perCol + 1}–${Math.min((i + 1) * perCol, sorted.length)}`
        : "",
      entries: sorted.slice(i * perCol, (i + 1) * perCol).map((e, idx) => ({ ...e, slot: idx })),
      isShelf: true,
    }));
    drawWeekGrid(doc, {
      title: `Calendar — ${CALENDAR_SHELF_LABEL} (${sorted.length})`,
      columns: shelfCols,
      format,
      legenda,
      minSlots: Math.max(CALENDAR_MIN_SLOTS, perCol),
    });
  }

  const firstDays = getWeekDays(weekStarts[0]);
  const lastDays = getWeekDays(weekStarts[weekStarts.length - 1]);
  const fname = `calendar_${firstDays[0].key}_${lastDays[6].key}_${format}.pdf`;
  doc.save(fname);
}
