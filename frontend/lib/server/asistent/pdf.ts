import zlib from 'node:zlib';

/** PNG din pixelii unei pagini; scris aici ca să nu depindem de o bibliotecă nativă pentru fiecare sistem. */
export function png(date: Uint8Array, latime: number, inaltime: number): Buffer {
  const randuri = Buffer.alloc(inaltime * (1 + latime * 3)); let q = 0;
  for (let y = 0; y < inaltime; y++) { randuri[q++] = 0; for (let x = 0; x < latime; x++) { const k = (y * latime + x) * 4; randuri[q++] = date[k]; randuri[q++] = date[k + 1]; randuri[q++] = date[k + 2]; } }
  const bucata = (tip: string, d: Buffer) => { const t = Buffer.concat([Buffer.from(tip, 'latin1'), d]), b = Buffer.alloc(8 + t.length); b.writeUInt32BE(d.length, 0); t.copy(b, 4); b.writeUInt32BE(zlib.crc32(t) >>> 0, 4 + t.length); return b; };
  const cap = Buffer.alloc(13); cap.writeUInt32BE(latime, 0); cap.writeUInt32BE(inaltime, 4); cap[8] = 8; cap[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bucata('IHDR', cap), bucata('IDAT', zlib.deflateSync(randuri, { level: 6 })), bucata('IEND', Buffer.alloc(0))]);
}
type Biblioteca = Awaited<ReturnType<typeof import('@hyzyla/pdfium/inline')['PDFiumLibrary']['init']>>;
let biblioteca: Promise<Biblioteca> | null = null;
/** Modelele locale nu citesc PDF: le dăm textul fiecărei pagini și, pentru primele pagini, imaginea ei. */
export async function paginiPdf(date: Buffer, imagini: number, latura = 1400): Promise<{ text: string; imagine: string }[]> {
  biblioteca ||= import('@hyzyla/pdfium/inline').then(m => m.PDFiumLibrary.init()).catch(e => { biblioteca = null; throw e; });
  const d = await (await biblioteca).loadDocument(new Uint8Array(date)), r: { text: string; imagine: string }[] = [];
  try {
    for (const p of d.pages()) {
      const text = p.getText().replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/(\r?\n\s*){2,}/g, '\n').trim(); let imagine = '';
      if (r.length < imagini) { const m = p.getOriginalSize(), x = await p.render({ scale: Math.min(4, latura / Math.max(m.originalWidth, m.originalHeight, 1)), render: async o => png(o.data, o.width, o.height) }); imagine = Buffer.from(x.data).toString('base64'); }
      p.close(); r.push({ text, imagine });
    }
  } finally { d.destroy(); } return r;
}
