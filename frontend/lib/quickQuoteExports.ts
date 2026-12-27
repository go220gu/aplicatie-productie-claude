import type ExcelJS from 'exceljs';
import { convertCurrency, money, pricingExpression, priceByFormula, restoreQuotePricing, type Currency, type ConsumptionKind } from './standardProducts';
import { formatsFor, quickItemErrors, quickProducts, rowFromCatalog, type QuickDraft, type QuickItem, type QuoteCatalog } from './quickQuotes';

const categories: Record<ConsumptionKind, string> = { materiale: 'Materiale', procese: 'Procese tehnologice', ambalare: 'Ambalare & Logistică' };
const quantity = (value: number | null) => value !== null && Number.isFinite(value) ? new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 6 }).format(value) : 'de confirmat';
export function quickItemText(item: QuickItem, catalog: QuoteCatalog, includeCosts = false): string {
  const lines = [`${item.name || 'Produs de completat'} — ${quantity(item.quantity)} ${item.unit}`, item.description].filter(Boolean);
  for (const kind of Object.keys(categories) as ConsumptionKind[]) {
    const rows = item.rows.filter(row => row.kind === kind); if (!rows.length) continue;
    lines.push('', categories[kind] + ':');
    for (const row of rows) {
      const format = catalog.formats.find(format => format.id === row.formatId)?.nume;
      const proposal = !row.catalogId && !row.validated ? ' [propunere de verificat]' : '';
      lines.push(`• ${row.name || 'Denumire de completat'}${format ? ` (${format})` : ''}: ${quantity(row.quantity)} ${row.unit}${proposal}${includeCosts ? ` · cost intern / ${row.unit}: ${row.price === null ? 'de completat' : money(row.price, row.currency)}` : ''}`);
    }
  }
  return lines.join('\n');
}
export function quickQuoteText(draft: QuickDraft, catalog: QuoteCatalog, includeCosts = false): string {
  return [draft.client ? `Pentru: ${draft.client}` : '', draft.description || '', ...draft.items.map(item => quickItemText(item, catalog, includeCosts)),
    ...(draft.assumptions.length ? ['De confirmat / observații:', ...draft.assumptions.map(value => `• ${value}`)] : [])].filter(Boolean).join('\n\n');
}
export function quickQuoteExportProducts(draft: QuickDraft, catalog: QuoteCatalog, currency: Currency, rate: number) {
  return quickProducts(draft, currency, rate).map((product, index) => ({ ...product, description: quickItemText(draft.items[index], catalog) }));
}

/** Uses the existing Estimare/Nomenclator template and the A:G import layout. */
export async function quickQuoteWorkbook(template: ArrayBuffer, draft: QuickDraft, catalog: QuoteCatalog, currency: Currency, rate: number): Promise<ExcelJS.Workbook> {
  if (!draft.items.length) throw new Error('Adaugă cel puțin un produs înainte de export.');
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Completează cursul EUR/RON.');
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(template as ExcelJS.Buffer);
  const base = workbook.getWorksheet('Estimare'), reference = workbook.getWorksheet('Nomenclator');
  if (!base || !reference) throw new Error('Template-ul de estimări este invalid.');
  workbook.creator = 'Craftelis · Cotații rapide'; workbook.calcProperties.fullCalcOnLoad = true;
  // Remove merged instruction cells and shared formulas before populating dynamic sections.
  for (const range of [...base.model.merges]) base.unMergeCells(range);
  base.eachRow({ includeEmpty: true }, row => row.eachCell({ includeEmpty: true }, cell => { cell.value = null; cell.dataValidation = { type: 'custom', formulae: ['TRUE'], allowBlank: true }; }));
  reference.eachRow({ includeEmpty: true }, row => row.eachCell({ includeEmpty: true }, cell => { cell.value = null; }));
  reference.getRow(1).values = ['Tip', 'Denumire', 'Preț', 'Monedă', 'Factor', 'UM', 'Listă formate'];
  const named = (name: string, column: string, start: number, end: number) => workbook.definedNames.add(`'Nomenclator'!$${column}$${start}:$${column}$${Math.max(start, end)}`, name);
  let refRow = 2, formatRow = 2;
  for (const [index, material] of catalog.materials.entries()) {
    const allowed = formatsFor(material, catalog.formats), rangeName = `Quote_Format_${index}`;
    const start = formatRow;
    for (const name of [...new Set([material.unitate_masura || 'buc', ...allowed.map(format => format.nume)])]) reference.getCell(`J${formatRow++}`).value = name;
    named(rangeName, 'J', start, formatRow - 1);
    reference.getRow(refRow++).values = ['Material', material.nume, material.pret_unitar || null, material.moneda || 'EUR', 1, material.unitate_masura || 'buc', rangeName];
  }
  const materialEnd = Math.max(2, refRow - 1); named('Quote_Materials', 'B', 2, materialEnd);
  refRow = materialEnd + 1; const processStart = refRow;
  for (const process of catalog.processes) reference.getRow(refRow++).values = ['Proces', process.nume, process.pret_implicit || null, process.moneda || catalog.processCurrency || 'RON', 1, process.um || 'op'];
  named('Quote_Processes', 'B', processStart, refRow - 1);
  const allFormats = [...new Set([...catalog.materials.map(material => material.unitate_masura || 'buc'), ...catalog.formats.map(format => format.nume)])];
  const allUnits = [...new Set(['buc', 'mp', 'ml', 'kg', 'l', 'op', ...catalog.processes.map(process => process.um || 'op')])];
  allFormats.forEach((name, index) => { reference.getCell(`K${index + 2}`).value = name; }); named('Quote_Formats', 'K', 2, allFormats.length + 1);
  allUnits.forEach((name, index) => { reference.getCell(`L${index + 2}`).value = name; }); named('Quote_Units', 'L', 2, allUnits.length + 1);

  const prices = workbook.addWorksheet('Preturi autocomplete'); prices.addRow(['Cheie', 'Preț / UM sau format', 'Monedă']);
  for (const material of catalog.materials) {
    const formatOptions = [null, ...formatsFor(material, catalog.formats)];
    for (const format of formatOptions) {
      const resolved = rowFromCatalog({ id: '', kind: 'materiale', catalogId: material.id, formatId: format?.id || null, name: material.nume, unit: '', price: null, quantity: null, currency: 'EUR', priceSource: 'missing', fixed: false, layout: null }, catalog);
      prices.addRow([`material|${material.nume}|${format?.nume || material.unitate_masura || 'buc'}`, resolved.price, resolved.currency]);
    }
  }
  for (const process of catalog.processes) prices.addRow([`proces|${process.nume}|${process.um || 'op'}`, process.pret_implicit && process.pret_implicit > 0 ? process.pret_implicit : null, process.moneda || catalog.processCurrency || 'RON']);
  const priceEnd = Math.max(2, prices.rowCount), priceKeys = `'Preturi autocomplete'!$A$2:$A$${priceEnd}`;
  prices.state = 'hidden'; reference.state = 'hidden';
  const thin = { style: 'thin' as const, color: { argb: 'FFE2E8F0' } };
  const lookup = (column: 'B' | 'C', key: string) => `INDEX('Preturi autocomplete'!$${column}$2:$${column}$${priceEnd},MATCH(${key},${priceKeys},0))`;
  for (const [index, item] of draft.items.entries()) {
    const sheet = index === 0 ? base : workbook.addWorksheet(`Estimare ${index + 1}`);
    sheet.properties.defaultRowHeight = 21; sheet.views = [{ state: 'frozen', ySplit: 6 }];
    [12, 55, 24, 15, 17, 10, 18, 18, 12].forEach((width, col) => { sheet.getColumn(col + 1).width = width; });
    sheet.getColumn(1).hidden = true;
    sheet.mergeCells('B1:I1'); sheet.getCell('B1').value = quickItemErrors(item).length ? 'FIȘĂ ESTIMARE · DE COMPLETAT / VERIFICAT' : 'FIȘĂ ESTIMARE COSTURI';
    sheet.getCell('B1').font = { bold: true, size: 14, color: { argb: 'FF1E40AF' } };
    sheet.getCell('A2').value = 'Client'; sheet.getCell('B2').value = draft.client;
    sheet.getCell('A3').value = 'Titlu'; sheet.getCell('B3').value = item.name;
    sheet.getCell('A4').value = 'Data'; sheet.getCell('B4').value = new Date().toLocaleDateString('ro-RO');
    sheet.getCell('A5').value = 'Curs EUR'; sheet.getCell('B5').value = rate;
    // Header labels remain visible even though column A is hidden for compatible imports.
    sheet.getCell('C2').value = 'Client'; sheet.getCell('D2').value = draft.client;
    sheet.getCell('C3').value = 'Produs'; sheet.getCell('D3').value = item.name;
    sheet.getCell('C5').value = 'Curs EUR/RON'; sheet.getCell('D5').value = { formula: 'B5', result: rate };
    sheet.getCell('F2').value = 'Lot'; sheet.getCell('G2').value = item.quantity;
    sheet.getCell('F3').value = 'UM produs'; sheet.getCell('G3').value = item.unit;
    sheet.getCell('F4').value = 'Monedă total'; sheet.getCell('H4').value = currency;
    sheet.getCell('H4').dataValidation = { type: 'list', allowBlank: false, formulae: ['"EUR,RON"'] };
    if (draft.pricing) restoreQuotePricing(draft.pricing);
    sheet.getCell('F5').value = draft.pricing ? 'Multiplicator' : 'Adaos %'; sheet.getCell('G5').value = draft.pricing?.multiplier ?? item.markup;
    if (draft.pricing) { sheet.getCell('I3').value = 'Discount %'; sheet.getCell('I4').value = draft.pricing.discount; sheet.getCell('G5').note = 'Multiplicatorul este aplicat doar unde apare în formula de vânzare.'; }
    sheet.getCell('B5').note = 'Cursul de conversie EUR/RON. Modifică această celulă pentru recalcularea totalurilor.';
    const totalCells: string[] = []; const categoryCells: Record<string, string> = {}, categoryTotals = { materiale: 0, procese: 0, ambalare: 0 }; let cursor = 6; let knownTotal = 0;
    for (const kind of Object.keys(categories) as ConsumptionKind[]) {
      const rows = item.rows.filter(row => row.kind === kind), process = kind === 'procese', count = rows.length <= 20 ? 20 : rows.length + 5;
      if (cursor > 6) { sheet.mergeCells(`B${cursor - 1}:I${cursor - 1}`); sheet.getCell(`B${cursor - 1}`).value = categories[kind]; }
      sheet.getRow(cursor).values = ['Tip (Ascuns)', categories[kind], process ? 'UM' : 'Format / UM', 'Cantitate lot', 'Preț / UM', 'Monedă', 'Total sursă', `Total ${currency}`, 'Fix / lot'];
      const color = kind === 'materiale' ? 'FFDBEAFE' : kind === 'procese' ? 'FFFFEDD5' : 'FFE2E8F0';
      sheet.getRow(cursor).font = { bold: true, color: { argb: 'FF334155' } }; sheet.getRow(cursor).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      const start = cursor + 1, end = start + count - 1;
      let groupTotal = 0;
      for (let rowNumber = start; rowNumber <= end; rowNumber++) {
        const row = rows[rowNumber - start], format = row ? catalog.formats.find(format => format.id === row.formatId)?.nume || row.unit : '';
        const key = `"${process ? 'proces' : 'material'}|"&B${rowNumber}&"|"&C${rowNumber}`, priceLookup = lookup('B', key);
        sheet.getCell(`A${rowNumber}`).value = process ? 'proces' : kind === 'ambalare' ? 'ambalare' : 'material';
        sheet.getCell(`B${rowNumber}`).value = row?.name || null; sheet.getCell(`C${rowNumber}`).value = format || null;
        sheet.getCell(`D${rowNumber}`).value = row?.quantity ?? null;
        sheet.getCell(`E${rowNumber}`).value = row && (row.priceSource === 'manual' || row.priceSource === 'web') ? row.price : { formula: `IFERROR(IF(${priceLookup}="","",${priceLookup}),"")`, result: row?.price ?? '' };
        if (row?.webPrice) sheet.getCell(`E${rowNumber}`).note = `Referință online: ${row.webPrice.url}\n${row.webPrice.price} ${row.webPrice.currency} / ${row.webPrice.unit}\nTVA: ${row.webPrice.vat}; verificat: ${row.webPrice.checkedAt}\nPreț orientativ, de verificat la furnizor.`;
        sheet.getCell(`F${rowNumber}`).value = row && row.priceSource !== 'catalog' ? row.currency : { formula: `IFERROR(${lookup('C', key)},"${process ? catalog.processCurrency || 'RON' : 'EUR'}")`, result: row?.currency || (process ? catalog.processCurrency || 'RON' : 'EUR') };
        sheet.getCell(`I${rowNumber}`).value = !!row?.fixed;
        const cost = row && row.quantity !== null && row.price !== null ? row.quantity * row.price : null;
        const converted = cost === null || !row ? null : convertCurrency(cost, row.currency, currency, rate);
        if (converted !== null) groupTotal += converted;
        sheet.getCell(`G${rowNumber}`).value = { formula: `IF(OR(D${rowNumber}="",E${rowNumber}=""),"",D${rowNumber}*E${rowNumber})`, result: cost ?? '' };
        sheet.getCell(`H${rowNumber}`).value = { formula: `IF(G${rowNumber}="","",IF(F${rowNumber}=$H$4,G${rowNumber},IF(F${rowNumber}="EUR",G${rowNumber}*$B$5,G${rowNumber}/$B$5)))`, result: converted ?? '' };
        sheet.getCell(`B${rowNumber}`).dataValidation = { type: 'list', allowBlank: true, formulae: [process ? 'Quote_Processes' : 'Quote_Materials'], showErrorMessage: false };
        sheet.getCell(`C${rowNumber}`).dataValidation = { type: 'list', allowBlank: true, formulae: [process ? 'Quote_Units' : `IFERROR(INDIRECT(VLOOKUP(B${rowNumber},'Nomenclator'!$B$2:$G$${materialEnd},6,FALSE)),Quote_Formats)`], showErrorMessage: false };
        sheet.getCell(`F${rowNumber}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"EUR,RON"'] };
        sheet.getRow(rowNumber).eachCell({ includeEmpty: true }, cell => { cell.border = { bottom: thin }; cell.alignment = { vertical: 'middle', wrapText: true }; });
        sheet.getRow(rowNumber).height = row ? Math.max(23, Math.ceil(row.name.length / 45) * 16) : 21;
        for (const col of ['D', 'E', 'G', 'H']) sheet.getCell(`${col}${rowNumber}`).numFmt = '#,##0.00####';
      }
      const totalRow = end + 1; totalCells.push(`G${totalRow}`); knownTotal += groupTotal;
      categoryCells[kind] = `G${totalRow}`; categoryTotals[kind] = groupTotal;
      sheet.getCell(`B${totalRow}`).value = 'Total categorie'; sheet.getCell(`G${totalRow}`).value = { formula: `SUM(H${start}:H${end})`, result: groupTotal }; sheet.getCell(`H${totalRow}`).value = { formula: '$H$4', result: currency };
      sheet.getRow(totalRow).font = { bold: true }; sheet.getRow(totalRow).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      cursor = totalRow + 3;
    }
    const finalRow = cursor - 1;
    sheet.getCell(`B${finalRow}`).value = 'TOTAL COST INTERN'; sheet.getCell(`G${finalRow}`).value = { formula: totalCells.join('+'), result: knownTotal }; sheet.getCell(`H${finalRow}`).value = { formula: '$H$4', result: currency };
    sheet.getRow(finalRow).font = { bold: true, color: { argb: 'FF1E40AF' } };
    sheet.getCell(`B${finalRow + 1}`).value = `PREȚ VÂNZARE / ${item.unit}`;
    const pricing = draft.pricing;
    const salesFormula = pricing ? `${pricingExpression(pricing.expression, { ...categoryCells, multiplicator: '$G$5' })}*(1-$I$4/100)` : `G${finalRow}*(1+G5/100)`;
    const sales = pricing ? priceByFormula(pricing, categoryTotals) : knownTotal * (1 + item.markup / 100);
    sheet.getCell(`G${finalRow + 1}`).value = { formula: `IF(OR(G2="",G2=0),"",ROUND((${salesFormula})/G2,2))`, result: item.quantity ? Math.round((sales / item.quantity + Number.EPSILON) * 100) / 100 : '' };
    sheet.getCell(`H${finalRow + 1}`).value = { formula: '$H$4', result: currency };
    let descriptionRow = finalRow + 3;
    for (const [label, value] of [['Descrierea lucrării', draft.description], ['Descriere produs', item.description], ['Observații / de confirmat', draft.assumptions.join('\n')]] as const) {
      if (!value) continue;
      sheet.getCell(`B${descriptionRow}`).value = label; sheet.getCell(`B${descriptionRow}`).font = { bold: true };
      const first = descriptionRow + 1, last = first + Math.max(2, Math.ceil(value.length / 350));
      sheet.mergeCells(`B${first}:I${last}`); sheet.getCell(`B${first}`).value = value; sheet.getCell(`B${first}`).alignment = { wrapText: true, vertical: 'top' };
      for (let row = first; row <= last; row++) sheet.getRow(row).height = 55;
      descriptionRow = last + 2;
    }
    sheet.getCell(`B${descriptionRow}`).value = 'Selectează denumirea și formatul din liste. Rândurile goale completează prețul din nomenclator; prețurile manuale rămân valori editabile. Prețurile lipsă rămân goale. Totalurile convertesc costurile în moneda din H4, la cursul din B5.';
    sheet.mergeCells(`B${descriptionRow}:I${descriptionRow + 2}`); sheet.getCell(`B${descriptionRow}`).alignment = { wrapText: true, vertical: 'top' };
    sheet.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: `B1:I${descriptionRow + 2}` };
  }
  return workbook;
}
export async function downloadQuickQuoteExcel(draft: QuickDraft, catalog: QuoteCatalog, currency: Currency, rate: number): Promise<void> {
  const response = await fetch('/template_estimari.xlsx?v=2'); if (!response.ok) throw new Error('Template-ul Excel de estimări nu a putut fi încărcat.');
  const workbook = await quickQuoteWorkbook(await response.arrayBuffer(), draft, catalog, currency, rate), buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([new Uint8Array(buffer as ArrayBuffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a'); link.href = url; link.download = `Estimare-${(draft.client || 'cotatie').replace(/[^\p{L}\p{N}_-]/gu, '_')}.xlsx`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
