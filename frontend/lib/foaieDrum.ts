import jsPDF from './limba/jspdf';
import QRCode from 'qrcode';
import { linkNavigare } from './hartaText';
import type { Fonts } from './warehouseInventoryPdf';

export type OprireFoaie = { titlu: string; adresa: string; continut: string };
export type AntetFoaie = { masina: string; numar?: string; sofer?: string; data: string; plecare: string; distanta?: string; durata?: string };
/** Foaia șoferului: opririle în ordine, fiecare cu un cod care deschide navigația telefonului. */
export async function foaieDrumPdf(a: AntetFoaie, opriri: OprireFoaie[], f: Fonts) {
  const d = new jsPDF({ unit: 'mm', format: 'a4', putOnlyUsedFonts: true }); d.addFileToVFS('E-R.ttf', f.regular); d.addFont('E-R.ttf', 'E', 'normal'); d.addFileToVFS('E-B.ttf', f.bold); d.addFont('E-B.ttf', 'E', 'bold');
  const x = 15, L = 180, scrie = (t: string, y: number, m: number, gros = false, gri = false, latime = L, px = x) => { d.setFont('E', gros ? 'bold' : 'normal'); d.setFontSize(m); d.setTextColor(gri ? 100 : 15, gri ? 116 : 23, gri ? 139 : 42); const r: string[] = d.splitTextToSize(t, latime); d.text(r, px, y); return y + r.length * m * .43; };
  let y = scrie(`Foaie de drum · ${a.masina}`, 20, 16, true); y = scrie([a.data, a.numar, a.sofer && `Șofer: ${a.sofer}`, a.distanta && a.distanta !== '—' && `${a.distanta}, ${a.durata}`].filter(Boolean).join('  ·  '), y + 1, 10, false, true); if (a.plecare) y = scrie(`Plecare: ${a.plecare}`, y + 1.5, 10); y += 3;
  for (const [i, o] of opriri.entries()) {
    d.setFont('E', 'bold'); d.setFontSize(11); const latime = L - 48, h = Math.max(30, 13 + (d.splitTextToSize(o.titlu, latime).length * 11 + d.splitTextToSize(o.adresa || '-', latime).length * 10 + (o.continut ? d.splitTextToSize(o.continut, latime).length * 9 : 0)) * .46); if (y + h > 285) { d.addPage(); y = 15; }
    d.setDrawColor(203, 213, 225); d.setLineWidth(.2); d.roundedRect(x, y, L, h, 2, 2, 'S'); scrie(String(i + 1), y + 9, 16, true, false, 12, x + 5);
    let t = scrie(o.titlu, y + 8, 11, true, false, latime, x + 17); t = scrie(o.adresa || 'Fără adresă', t + 1, 10, false, !o.adresa, latime, x + 17); if (o.continut) scrie(o.continut, t + 1, 9, false, true, latime, x + 17);
    if (o.adresa) { const url = linkNavigare(o.adresa); d.addImage(await QRCode.toDataURL(url, { width: 300, margin: 0 }), 'PNG', x + L - 27, y + 3, 24, 24); d.link(x + L - 27, y + 3, 24, 24, { url }); } y += h + 3;
  }
  return d;
}
