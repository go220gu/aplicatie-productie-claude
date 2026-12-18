import type jsPDF from "jspdf";
import { getFragileRaster, getThisSideUpRaster } from "@/lib/labelSymbolAssets";

export async function drawFragileSymbol(
  doc: jsPDF,
  labelX: number,
  labelY: number,
  w: number,
  h: number,
  rasterCache: Map<string, string>
) {
  const pad = Math.min(w, h) * 0.04;
  const dataUrl = await getFragileRaster(w - pad * 2, h - pad * 2, rasterCache);
  doc.addImage(dataUrl, "PNG", labelX + pad, labelY + pad, w - pad * 2, h - pad * 2);
}

export async function drawThisSideUpSymbol(
  doc: jsPDF,
  labelX: number,
  labelY: number,
  w: number,
  h: number,
  rasterCache: Map<string, string>
) {
  const pad = Math.min(w, h) * 0.04;
  const dataUrl = await getThisSideUpRaster(w - pad * 2, h - pad * 2, rasterCache);
  doc.addImage(dataUrl, "PNG", labelX + pad, labelY + pad, w - pad * 2, h - pad * 2);
}
