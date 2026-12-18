import jsPDF from "jspdf";
import type { AprovRow } from "@/app/comenzi/[id]/estimari/TabAprovizionare";
import { aprovGrandTotal, aprovRowPretTotal, formatAprovPret, formatPretLei, getAprovScreenshots, type AprovMoneda } from "@/lib/aprovizionareExtras";

function stripDiacritics(s: string): string {
  const map: Record<string, string> = {
    ă: "a", â: "a", î: "i", ș: "s", ț: "t",
    Ă: "A", Â: "A", Î: "I", Ș: "S", Ț: "T",
  };
  return s.replace(/[\u0103\u00e2\u00ee\u0219\u021b\u0102\u00c2\u00ce\u0218\u021a]/g, (c) => map[c] ?? c);
}

export type AprovPdfOrder = {
  id: string;
  ibee_id?: string;
  client?: string;
  titlu?: string;
  termen_limita?: string;
};

export function exportAprovizionarePdf(
  cmd: AprovPdfOrder,
  rows: AprovRow[],
  options?: { showPreturi?: boolean; screenshot?: string; screenshots?: string[]; moneda?: AprovMoneda }
) {
  const showPreturi = !!options?.showPreturi;
  const screenshots =
    options?.screenshots?.length
      ? options.screenshots
      : options?.screenshot
        ? [options.screenshot]
        : [];
  const moneda = options?.moneda ?? "EUR";

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const margin = 14;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  const round = 3;
  let y = margin;

  const headerH = 28;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentW, headerH, round, round, "FD");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.text("IBEE:", margin + 6, y + 8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text(stripDiacritics(String(cmd.ibee_id || "-")), margin + 22, y + 8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 85, 105);
  doc.text("Client:", margin + 6, y + 14);
  doc.setFont("helvetica", "bold");
  doc.text(stripDiacritics(String(cmd.client || "-").substring(0, 45)), margin + 22, y + 14);
  doc.setFont("helvetica", "normal");
  doc.text("Denumire:", margin + 6, y + 20);
  doc.setFont("helvetica", "bold");
  doc.text(stripDiacritics(String(cmd.titlu || "-").substring(0, 55)), margin + 28, y + 20);
  const deadlineStr = cmd.termen_limita
    ? new Date(cmd.termen_limita).toLocaleDateString("ro-RO")
    : "-";
  doc.setFont("helvetica", "normal");
  const deadlineLabel = "Deadline productie: ";
  doc.text(deadlineLabel, margin + 6, y + 26);
  doc.setFont("helvetica", "bold");
  doc.text(stripDiacritics(deadlineStr), margin + 6 + doc.getTextWidth(deadlineLabel), y + 26);
  y += headerH + 8;

  if (screenshots.length > 0) {
    const imgH = 36;
    const gap = 4;
    const perRow = screenshots.length >= 3 ? 3 : screenshots.length;
    const imgW = (contentW - gap * (perRow - 1) - 8) / perRow;
    let rowCount = 0;
    for (let i = 0; i < screenshots.length; i += perRow) {
      const chunk = screenshots.slice(i, i + perRow);
      const blockH = imgH + 10;
      if (y + blockH > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage();
        y = margin;
      }
      if (i === 0) {
        doc.setFontSize(7);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(71, 85, 105);
        doc.text("Referinte produs:", margin + 4, y + 5);
        y += 6;
      }
      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, y, contentW, imgH + 4, round, round, "FD");
      chunk.forEach((screenshot, j) => {
        if (!screenshot.startsWith("data:image/")) return;
        try {
          const fmt = screenshot.includes("image/png") ? "PNG" : "JPEG";
          const xOff = margin + 4 + j * (imgW + gap);
          doc.addImage(screenshot, fmt, xOff, y + 2, imgW, imgH);
        } catch {
          /* omit corrupt image */
        }
      });
      y += imgH + 8;
      rowCount++;
    }
    if (rowCount > 0) y += 4;
  }

  const colNr = 8;
  const colFormat = showPreturi ? 20 : 26;
  const colCant = 12;
  const colPretU = showPreturi ? 18 : 0;
  const colPretT = showPreturi ? 18 : 0;
  const colStatus = showPreturi ? 14 : 18;
  const statusCount = 3;
  const fixedW = colNr + colFormat + colCant + colPretU + colPretT + colStatus * statusCount;
  const colMaterial = contentW - fixedW - 8;

  const headers = ["Nr", "Material / Denumire", "Format", "Cant."];
  const colW: number[] = [colNr, colMaterial, colFormat, colCant];
  if (showPreturi) {
    headers.push(`Pret/u (${moneda})`, `Total (${moneda})`);
    colW.push(colPretU, colPretT);
  }
  headers.push("Nec.", "Com.", "Stoc");
  colW.push(colStatus, colStatus, colStatus);

  const rowH = 8;
  const headH = 10;
  const tableTop = y;
  const totalRows = Math.max(rows.length, 1) + (showPreturi && rows.length > 0 ? 1 : 0);
  const tableH = headH + totalRows * rowH + 5;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, tableTop, contentW, tableH, round, round, "FD");

  let x = margin + 2;
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(51, 65, 85);
  headers.forEach((h, i) => {
    doc.text(stripDiacritics(h), x + (i === 0 ? 0 : 1), tableTop + 6);
    x += colW[i];
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, tableTop + headH, margin + contentW, tableTop + headH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  const boxSize = 3.5;

  rows.forEach((row, i) => {
    const rowY = tableTop + headH + (i + 0.5) * rowH + 2;
    let cx = margin + 2;
    doc.text(String(i + 1), cx + 1, rowY);
    cx += colW[0];
    const numeStr = stripDiacritics(String(row.nume || "-"));
    const maxCh = Math.floor(colMaterial / 1.8);
    doc.text(numeStr.length > maxCh ? `${numeStr.substring(0, maxCh)}...` : numeStr, cx + 1, rowY);
    cx += colW[1];
    doc.text(stripDiacritics(String(row.format || "-").substring(0, 12)), cx + 1, rowY);
    cx += colW[2];
    doc.text(stripDiacritics(String(row.cantitate ?? "-")), cx + 1, rowY);
    cx += colW[3];
    if (showPreturi) {
      const pu = formatPretLei(Number(row.pret_unitate) || 0);
      doc.text(pu, cx + 1, rowY);
      cx += colW[4];
      doc.text(formatPretLei(aprovRowPretTotal(row)), cx + 1, rowY);
      cx += colW[5];
    }
    const status = row.status || "necomandat";
    const statusStart = showPreturi ? 6 : 4;
    for (let si = 0; si < 3; si++) {
      const s = ["necomandat", "comandat", "stoc"][si];
      const checked = status === s;
      const boxX = cx + (colStatus - boxSize) / 2;
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.roundedRect(boxX, rowY - boxSize / 2, boxSize, boxSize, 0.8, 0.8, "D");
      if (checked) {
        doc.setFillColor(59, 130, 246);
        doc.roundedRect(boxX + 0.3, rowY - boxSize / 2 + 0.3, boxSize - 0.6, boxSize - 0.6, 0.5, 0.5, "F");
      }
      cx += colStatus;
    }
  });

  if (rows.length === 0) {
    doc.setTextColor(148, 163, 184);
    doc.text("Niciun material in lista.", margin + 8, tableTop + headH + rowH / 2 + 2);
  }

  if (showPreturi && rows.length > 0) {
    const totalY = tableTop + headH + rows.length * rowH + rowH / 2 + 2;
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text("TOTAL", margin + colNr + colMaterial + 2, totalY);
    const totalX = margin + colNr + colMaterial + colFormat + colCant + colPretU + 2;
    doc.text(formatAprovPret(aprovGrandTotal(rows), moneda), totalX, totalY);
  }

  const fileName = `Aprovizionare_${stripDiacritics(String(cmd.ibee_id || cmd.id)).replace(/\s/g, "_")}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}
