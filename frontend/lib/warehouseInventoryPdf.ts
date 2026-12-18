import jsPDF from 'jspdf';
import QRCode from 'qrcode';

export type InventoryMaterial = { id: string; nume: string; unitate_masura: string; stock?: number };
type Fonts = { regular: string; bold: string };
type Input = { categoryName: string; materials: InventoryMaterial[]; baseUrl: string; date?: Date };
let fontRequest: Promise<Fonts> | null = null;

function base64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer); let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
async function fonts(): Promise<Fonts> {
  if (!fontRequest) fontRequest = Promise.all(['Regular', 'Bold'].map(async style => {
    const response = await fetch(`/fonts/open-sans/OpenSans-${style}.ttf`);
    if (!response.ok) throw Error('Fonturile fișei nu au putut fi încărcate. Reîncearcă exportul.');
    return base64(await response.arrayBuffer());
  })).then(([regular, bold]) => ({ regular, bold })).catch(error => { fontRequest = null; throw error; });
  return fontRequest;
}

export function inventoryMaterialUrl(baseUrl: string, materialId: string) {
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || !/^[a-z0-9]{15}$/.test(materialId)) throw Error('Adresa QR sau materialul nu este valid.');
  return new URL(`/magazie/adauga?id=${encodeURIComponent(materialId)}`, base).toString();
}

/** Printable blank ledger. Generating it never changes stock or movement history. */
export async function buildWarehouseInventoryPdf(input: Input, fontData: Fonts) {
  if (!input.materials.length) throw Error('Categoria nu conține materiale pentru fișa de inventar.');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', putOnlyUsedFonts: true });
  doc.addFileToVFS('Inventory-Regular.ttf', fontData.regular); doc.addFont('Inventory-Regular.ttf', 'Inventory', 'normal');
  doc.addFileToVFS('Inventory-Bold.ttf', fontData.bold); doc.addFont('Inventory-Bold.ttf', 'Inventory', 'bold');
  doc.setProperties({ title: `Fișă de inventar — ${input.categoryName}`, subject: 'Tabele de intrări pentru completare manuală' });
  const margin = 12, width = 186, tableWidth = 144, rowHeight = 7, tableHeight = rowHeight * 6, bottom = 284;
  const date = (input.date || new Date()).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' });
  let y = 0;
  const pageHeader = () => {
    doc.setFont('Inventory', 'bold'); doc.setFontSize(17); doc.setTextColor(23, 43, 69);
    doc.text('Fișă de inventar', margin, 15);
    doc.setFontSize(11);
    const lines: string[] = doc.splitTextToSize(input.categoryName, width);
    doc.text(lines, margin, 22);
    const lastLine = 22 + (lines.length - 1) * 5;
    doc.setFont('Inventory', 'normal'); doc.setFontSize(8); doc.setTextColor(100, 116, 139);
    doc.text(`Generată: ${date}  ·  ${input.materials.length} materiale`, margin, lastLine + 6);
    y = lastLine + 12;
  };
  pageHeader();
  for (const [index, material] of input.materials.entries()) {
    const url = inventoryMaterialUrl(input.baseUrl, material.id);
    const qr = await QRCode.toDataURL(url, { width: 320, margin: 4, errorCorrectionLevel: 'M' });
    doc.setFont('Inventory', 'bold'); doc.setFontSize(11);
    const name: string[] = doc.splitTextToSize(`${index + 1}. ${material.nume}`, width - 8);
    const headingHeight = name.length * 5 + 8, height = headingHeight + tableHeight + 4;
    if (height > bottom - 40) throw Error(`Denumirea materialului „${material.nume.slice(0, 80)}” este prea lungă pentru fișă.`);
    if (y + height > bottom) { doc.addPage(); pageHeader(); }
    doc.setDrawColor(203, 213, 225); doc.setLineWidth(.25); doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, width, headingHeight, 'FD');
    doc.setTextColor(23, 43, 69); doc.setFontSize(11); doc.setFont('Inventory', 'bold');
    doc.text(name, margin + 4, y + 5);
    doc.setFont('Inventory', 'normal'); doc.setFontSize(8); doc.setTextColor(71, 85, 105);
    doc.text(`Stoc: ${material.stock === undefined ? '—' : material.stock.toLocaleString('ro-RO', { maximumFractionDigits: 6 })} ${material.unitate_masura || ''}  ·  La data: ${date}`, margin + 4, y + name.length * 5 + 4);
    const top = y + headingHeight;
    doc.setFillColor(255, 255, 255); doc.rect(margin, top, width, tableHeight + 4, 'FD');
    doc.setFillColor(241, 245, 249); doc.rect(margin, top, tableWidth, rowHeight, 'FD');
    doc.rect(margin, top, tableWidth, tableHeight);
    const columns = [margin + 27, margin + tableWidth - 31];
    for (const x of columns) doc.line(x, top, x, top + tableHeight);
    for (let row = 1; row <= 5; row++) doc.line(margin, top + row * rowHeight, margin + tableWidth, top + row * rowHeight);
    doc.setFont('Inventory', 'bold'); doc.setFontSize(10); doc.setTextColor(23, 43, 69);
    doc.text('Data', margin + 3, top + 4.8); doc.text('Lucrare', columns[0] + 3, top + 4.8); doc.text('Cantitate', columns[1] + 3, top + 4.8);
    const qrX = margin + tableWidth + 11, qrY = top + 2;
    doc.addImage(qr, 'PNG', qrX, qrY, 28, 28); doc.link(qrX, qrY, 28, 28, { url });
    doc.setFont('Inventory', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139);
    doc.text('Scanează pentru stoc', qrX + 14, top + 34, { align: 'center' });
    doc.setFontSize(6); doc.text(material.id, qrX + 14, top + 38, { align: 'center' });
    y += height + 4;
  }
  const total = doc.internal.getNumberOfPages();
  for (let page = 1; page <= total; page++) {
    doc.setPage(page); doc.setFont('Inventory', 'normal'); doc.setFontSize(8); doc.setTextColor(100, 116, 139);
    doc.text('Înregistrare manuală a intrărilor', margin, 290);
    doc.text(`Pagina ${page} / ${total}`, 198, 290, { align: 'right' });
  }
  return doc;
}

export async function exportWarehouseInventoryPdf(input: Input) {
  const doc = await buildWarehouseInventoryPdf(input, await fonts());
  const name = input.categoryName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'Categorie';
  doc.save(`Fisa_inventar_${name}.pdf`);
}
