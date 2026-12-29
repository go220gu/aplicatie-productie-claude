import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { PDFDocument, PDFDict, PDFName, PDFString } from 'pdf-lib';

const root = new URL('../', import.meta.url);
const fontData = Object.fromEntries(['Regular', 'Bold'].map(style => [style.toLowerCase(), fs.readFileSync(new URL(`public/fonts/open-sans/OpenSans-${style}.ttf`, root)).toString('base64')]));
function load(record = {}) {
  const exports = {};
  function Document(options) {
    const doc = new jsPDF(options);
    for (const method of ['text', 'line']) {
      const original = doc[method];
      doc[method] = (...args) => { (record[method] ||= []).push(args); return original.apply(doc, args); };
    }
    return doc;
  }
  const imports = { './limba/jspdf': { default: Document }, qrcode: { default: QRCode } };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('lib/warehouseInventoryPdf.ts', root), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require: name => { assert(name in imports); return imports[name]; }, URL, Date, Uint8Array });
  return exports;
}
const materials = count => Array.from({ length: count }, (_, index) => ({ id: `material${String(index).padStart(7, '0')}`, nume: `Placă rigidă ${index + 1}`, unitate_masura: 'mp' }));
const input = count => ({ categoryName: 'Plăci și materiale rigide', materials: materials(count), baseUrl: 'https://example.test', date: new Date('2026-11-25T12:00:00Z') });

test('QR links use the existing receiving route and reject invalid IDs or schemes', () => {
  const { inventoryMaterialUrl } = load();
  assert.equal(inventoryMaterialUrl('https://example.test/calendar', 'material0000000'), 'https://example.test/magazie/adauga?id=material0000000');
  assert.throws(() => inventoryMaterialUrl('javascript:alert(1)', 'material0000000'));
  assert.throws(() => inventoryMaterialUrl('https://example.test', '../bad'));
});

test('a printed page contains four complete ledgers with five blank rows and matching QR links', async () => {
  const record = {}, source = input(4), before = JSON.stringify(source);
  const doc = await load(record).buildWarehouseInventoryPdf(source, fontData);
  const pdf = await PDFDocument.load(doc.output('arraybuffer'));
  assert.equal(pdf.getPageCount(), 1);
  const links = pdf.getPage(0).node.Annots().asArray().map(ref => {
    const annotation = pdf.context.lookup(ref, PDFDict);
    return annotation.lookup(PDFName.of('A'), PDFDict).lookup(PDFName.of('URI'), PDFString).decodeText();
  });
  assert.deepEqual(links, source.materials.map(material => `https://example.test/magazie/adauga?id=${material.id}`));
  assert.equal(record.line.filter(([x1, y1, x2, y2]) => y1 === y2 && x2 - x1 === 144).length, 20);
  for (const label of ['Data', 'Lucrare', 'Cantitate']) assert.equal(record.text.filter(([text]) => text === label).length, 4);
  assert(record.text.some(([text]) => text === 'Fișă de inventar'));
  assert(record.text.some(([text]) => text.includes('25.11.2026')));
  assert.equal(JSON.stringify(source), before, 'Printing must not mutate material data');
});

test('larger categories paginate without splitting a material table', async () => {
  const doc = await load().buildWarehouseInventoryPdf(input(9), fontData);
  const pdf = await PDFDocument.load(doc.output('arraybuffer'));
  assert.equal(pdf.getPageCount(), 3);
  assert.deepEqual(pdf.getPages().map(page => page.node.Annots().size()), [4, 4, 1]);
});

test('long material names wrap and reduce entries per page instead of overlapping tables', async () => {
  const record = {}, source = input(5);
  source.materials[0].nume = 'Material cu denumire foarte lungă, grosime și finisaj. '.repeat(8);
  const doc = await load(record).buildWarehouseInventoryPdf(source, fontData);
  const pdf = await PDFDocument.load(doc.output('arraybuffer'));
  assert(pdf.getPageCount() > 1);
  assert(record.text.some(([text]) => Array.isArray(text) && text.length > 1));
  assert.equal(pdf.getPages().reduce((count, page) => count + (page.node.Annots()?.size() || 0), 0), 5);
});

test('an empty category returns an actionable error', async () => {
  await assert.rejects(load().buildWarehouseInventoryPdf(input(0), fontData), /nu conține materiale/);
});
