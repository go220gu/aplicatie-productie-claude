import jsPDF from "./limba/jspdf";
import QRCode from "qrcode";
import { drawFragileSymbol, drawThisSideUpSymbol } from "@/lib/labelSymbols";

export const A4_W = 210;
export const A4_H = 297;
export const PAGE_MARGIN = 10;
export const LABEL_GAP = 4;

export type LabelSizeId = "small" | "medium" | "large";
export type LabelKind = "text" | "qr" | "fragile" | "this_side_up";

export interface LabelDefinition {
  id: string;
  sizeId: LabelSizeId;
  kind: LabelKind;
  text: string;
  count: number;
  /** Omit for the original size-dependent automatic font. */
  fontPt?: number;
}

export const LABEL_SIZES: Record<
  LabelSizeId,
  { id: LabelSizeId; name: string; w: number; h: number; hint: string }
> = {
  small: { id: "small", name: "Mică", w: 66, h: 33, hint: "~14 / A4" },
  medium: { id: "medium", name: "Medie", w: 93, h: 66, hint: "~6 / A4" },
  large: { id: "large", name: "Mare", w: 190, h: 132, hint: "~2 / A4" },
};

/** px per mm la 96 DPI – folosit în previzualizarea UI. */
export const MM_TO_PX = 96 / 25.4;

/** Scala previzualizare în modal (trebuie sincronizată cu LabelGeneratorModal). */
export const PREVIEW_UI_SCALE = 0.42;

const PT_TO_MM = 0.352778;

/**
 * Înălțime font text (mm), proporțional cu eticheta (~18% din h),
 * cu aceleași cap-uri ca în previzualizare (echivalent 8–12px la PREVIEW_UI_SCALE).
 */
export function getTextFontSizeMm(labelHeightMm: number): number {
  const minMm = 8 / (PREVIEW_UI_SCALE * MM_TO_PX);
  const maxMm = 12 / (PREVIEW_UI_SCALE * MM_TO_PX);
  return Math.max(minMm, Math.min(maxMm, labelHeightMm * 0.18));
}

export function getTextFontSizePt(labelHeightMm: number): number {
  return getTextFontSizeMm(labelHeightMm) / PT_TO_MM;
}

/** Limit a manual size to one complete line inside the label's padding. */
export function getMaxLabelFontPt(heightMm:number):number {
  return Math.min(200,Math.floor((heightMm-LABEL_TEXT_PAD_MM*2)/(PT_TO_MM*1.22)*2)/2);
}
export function getLabelTextFontPt(heightMm:number,fontPt?:number):number {
  return typeof fontPt==='number'&&Number.isFinite(fontPt)?Math.max(4,Math.min(getMaxLabelFontPt(heightMm),fontPt)):getTextFontSizePt(heightMm);
}

export function getTextLineHeightMm(labelHeightMm: number): number {
  return getTextFontSizeMm(labelHeightMm) * 1.22;
}

/** Conversie mm → px la 96 DPI (fără scala UI). */
export function mmToPx(mm: number): number {
  return mm * MM_TO_PX;
}

/** Font pt → px la dimensiune tipărire (fără scala UI). */
export function fontPtToPx(fontPt: number): number {
  return fontPt * PT_TO_MM * MM_TO_PX;
}

/** Font în px pentru previzualizare micșorată (doar când NU folosești ScaledLabelFrame). */
export function getTextFontSizePreviewPx(
  labelHeightMm: number,
  uiScale: number = PREVIEW_UI_SCALE
): number {
  return getTextFontSizeMm(labelHeightMm) * uiScale * MM_TO_PX;
}

export const LABEL_TEXT_PAD_MM = 2;

/** Câte rânduri încap în etichetă la fontul calculat. */
export function getMaxTextLines(labelHeightMm: number, padMm = LABEL_TEXT_PAD_MM): number {
  const lineH = getTextLineHeightMm(labelHeightMm);
  return Math.max(1, Math.floor((labelHeightMm - padMm * 2) / lineH));
}

let measureDoc: jsPDF | null = null;

function getMeasureDoc(): jsPDF {
  if (!measureDoc) {
    measureDoc = new jsPDF({ unit: "mm", format: "a4" });
  }
  return measureDoc;
}

/**
 * Împarte textul pe rânduri după lățimea disponibilă (mm).
 * Aceeași logică pentru previzualizare și PDF; sparge și cuvinte/token-uri foarte lungi.
 */
export function wrapLabelTextLines(
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  maxLines: number
): string[] {
  const doc = getMeasureDoc();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSizePt);

  const fits = (s: string) => doc.getTextWidth(s) <= maxWidthMm;

  const breakToken = (token: string): string[] => {
    const parts: string[] = [];
    let chunk = "";
    for (const ch of token) {
      const test = chunk + ch;
      if (fits(test)) chunk = test;
      else {
        if (chunk) parts.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) parts.push(chunk);
    return parts.length ? parts : [token];
  };

  const raw = String(text || "").replace(/\r\n/g, "\n");
  if (!raw.trim()) return [""];

  const lines: string[] = [];
  const pushLine = (value: string) => {
    if (lines.length >= maxLines) return;
    lines.push(value);
  };

  const wrapParagraph = (paragraph: string) => {
    const tokens: string[] = [];
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (fits(word)) tokens.push(word);
      else tokens.push(...breakToken(word));
    }

    let line = "";
    for (const token of tokens) {
      if (lines.length >= maxLines) break;
      const test = line ? `${line} ${token}` : token;
      if (fits(test)) {
        line = test;
        continue;
      }
      if (line) {
        pushLine(line);
        line = "";
        if (lines.length >= maxLines) break;
      }
      if (fits(token)) {
        line = token;
      } else {
        const parts = breakToken(token);
        for (let i = 0; i < parts.length; i++) {
          if (lines.length >= maxLines) break;
          if (i === 0 && !line) line = parts[i];
          else {
            if (line) pushLine(line);
            line = parts[i];
          }
        }
      }
    }
    if (line && lines.length < maxLines) pushLine(line);
  };

  // Enter-ul separat in textarea devine separator explicit de rand.
  const manualRows = raw.split("\n");
  for (const row of manualRows) {
    if (lines.length >= maxLines) break;
    const trimmed = row.trim();
    if (!trimmed) {
      pushLine("");
      continue;
    }
    wrapParagraph(trimmed);
  }

  return lines.length ? lines : [""];
}

/** Layout text comun: lățime + înălțime etichetă → rânduri identice UI/PDF. */
export function layoutLabelTextLines(
  text: string,
  labelWidthMm: number,
  labelHeightMm: number,
  padMm = LABEL_TEXT_PAD_MM,
  fontSizePt?: number
): string[] {
  const fontPt = fontSizePt ?? getTextFontSizePt(labelHeightMm);
  const maxW = Math.max(4, labelWidthMm - padMm * 2);
  const lineH = fontPt * PT_TO_MM * 1.22;
  const maxLines = Math.max(1, Math.floor((labelHeightMm - padMm * 2) / lineH));
  return wrapLabelTextLines(text, maxW, fontPt, maxLines);
}

export function getQrCaptionFontPt(labelHeightMm: number): number {
  return Math.max(5, getTextFontSizePt(labelHeightMm) * 0.65);
}

export function fontPtToPreviewPx(fontPt: number, uiScale: number = PREVIEW_UI_SCALE): number {
  return fontPtToPx(fontPt) * uiScale;
}

export interface PlacedLabel {
  def: LabelDefinition;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelPage {
  items: PlacedLabel[];
}

function expandDefinitions(defs: LabelDefinition[]): LabelDefinition[] {
  const out: LabelDefinition[] = [];
  for (const d of defs) {
    const n = Math.max(1, Math.min(500, Math.round(d.count || 1)));
    for (let i = 0; i < n; i++) {
      out.push({ ...d, id: `${d.id}__${i}`, count: 1 });
    }
  }
  return out;
}

/** Aranjare etichete mixte pe pagini A4 (shelf packing simplu). */
export function packLabelsOnA4(defs: LabelDefinition[]): LabelPage[] {
  const flat = expandDefinitions(defs);
  if (!flat.length) return [];

  const pages: LabelPage[] = [{ items: [] }];
  let x = PAGE_MARGIN;
  let y = PAGE_MARGIN;
  let rowH = 0;

  const newPage = () => {
    pages.push({ items: [] });
    x = PAGE_MARGIN;
    y = PAGE_MARGIN;
    rowH = 0;
  };

  const current = () => pages[pages.length - 1];

  for (const def of flat) {
    const size = LABEL_SIZES[def.sizeId];
    const w = size.w;
    const h = size.h;

    if (x + w > A4_W - PAGE_MARGIN && x > PAGE_MARGIN) {
      x = PAGE_MARGIN;
      y += rowH + LABEL_GAP;
      rowH = 0;
    }

    if (y + h > A4_H - PAGE_MARGIN) {
      newPage();
    }

    if (x + w > A4_W - PAGE_MARGIN) {
      x = PAGE_MARGIN;
      y += rowH + LABEL_GAP;
      rowH = 0;
      if (y + h > A4_H - PAGE_MARGIN) {
        newPage();
      }
    }

    current().items.push({ def, x, y, w, h });
    x += w + LABEL_GAP;
    rowH = Math.max(rowH, h);
  }

  return pages.filter((p) => p.items.length > 0);
}

async function drawTextLabel(doc: jsPDF, item: PlacedLabel) {
  const { x, y, w, h, def } = item;
  const pad = LABEL_TEXT_PAD_MM;
  const fontSizePt = getLabelTextFontPt(h,def.fontPt);
  const fontMm = fontSizePt * PT_TO_MM;
  const lines = layoutLabelTextLines(def.text, w, h, pad,fontSizePt);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSizePt);
  doc.setTextColor(0, 0, 0);
  const lineH = fontMm * 1.22;
  const blockH = lines.length * lineH;
  let ty = y + (h - blockH) / 2 + fontMm * 0.85;
  for (const line of lines) {
    doc.text(line, x + w / 2, ty, { align: "center" });
    ty += lineH;
  }
}

async function drawQrLabel(doc: jsPDF, item: PlacedLabel, cache: Map<string, string>) {
  const { x, y, w, h, def } = item;
  const key = def.text || " ";
  let dataUrl = cache.get(key);
  if (!dataUrl) {
    dataUrl = await QRCode.toDataURL(key, { width: 280, margin: 1, errorCorrectionLevel: "M" });
    cache.set(key, dataUrl);
  }
  const pad = Math.min(w, h) * 0.08;
  const qrSide = Math.min(w, h) - pad * 2;
  const qx = x + (w - qrSide) / 2;
  const qy = y + pad;
  doc.addImage(dataUrl, "PNG", qx, qy, qrSide, qrSide);

  const captionHmm = h - qrSide - pad * 2;
  if (captionHmm >= 4) {
    const captionPt = getQrCaptionFontPt(h);
    const captionLines = layoutLabelTextLines(def.text || "", w, captionHmm, pad, captionPt);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(captionPt);
    doc.setTextColor(60, 60, 60);
    const lineH = captionPt * PT_TO_MM * 1.22;
    let cy = y + h - pad - (captionLines.length - 1) * lineH;
    for (const line of captionLines) {
      doc.text(line, x + w / 2, cy, { align: "center" });
      cy -= lineH;
    }
  }
}

export async function drawLabelOnPdf(
  doc: jsPDF,
  item: PlacedLabel,
  qrCache: Map<string, string>,
  symbolRasterCache: Map<string, string>
) {
  const { x, y, w, h, def } = item;
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.2);
  doc.rect(x, y, w, h);

  switch (def.kind) {
    case "text":
      await drawTextLabel(doc, item);
      break;
    case "qr":
      await drawQrLabel(doc, item, qrCache);
      break;
    case "fragile":
      await drawFragileSymbol(doc, x, y, w, h, symbolRasterCache);
      break;
    case "this_side_up":
      await drawThisSideUpSymbol(doc, x, y, w, h, symbolRasterCache);
      break;
    default:
      break;
  }
}

export async function exportLabelsPdf(defs: LabelDefinition[], fileName?: string) {
  const pages = packLabelsOnA4(defs);
  if (!pages.length) return false;

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const qrCache = new Map<string, string>();
  const symbolRasterCache = new Map<string, string>();

  for (let p = 0; p < pages.length; p++) {
    if (p > 0) doc.addPage();
    for (const item of pages[p].items) {
      await drawLabelOnPdf(doc, item, qrCache, symbolRasterCache);
    }
  }

  doc.save(fileName || `etichete_${new Date().toISOString().slice(0, 10)}.pdf`);
  return true;
}

export function newLabelId() {
  return `lbl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Data URL PNG pentru previzualizare QR în UI. */
export async function getQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text || " ", {
    width: 280,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}
