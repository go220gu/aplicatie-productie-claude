import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { FISIER_MAX, TOTAL_MAX, type Atasament } from '@/lib/asistent/tarife';
import { eroare } from '../comercial/nucleu';
import type { FisierAI } from './furnizori';

export const FISIERE_MAX = 12, PAGINI_MAX = 40, MARIME_MAX = TOTAL_MAX, TEXT_MAX = 60000;
const IMAGINI: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const extensie = (n: string) => n.split('.').pop()?.toLowerCase() || '';
export const citibil = (n: string) => ['pdf', 'docx', 'xlsx', 'txt', 'csv', ...Object.keys(IMAGINI)].includes(extensie(n));
const semn = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : '';
const dimensiuni = (b: Buffer, tip: string): [number, number] => {
  try {
    if (tip === 'image/png') return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (tip === 'image/jpeg') for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  } catch { /* Dimensiunea servește numai la estimarea costului. */ } return [0, 0];
};
/** Pregătește un fișier pentru oricare furnizor: PDF și imagini ca atare, Word, Excel și text ca text. */
export async function pregateste(nume: string, date: Buffer): Promise<{ fisier: FisierAI; atasament: Atasament }> {
  const e = extensie(nume), marime = date.length; if (!marime) throw eroare(`„${nume}” este gol.`); if (marime > FISIER_MAX) throw eroare(`„${nume}” depășește 25 MB.`, 413);
  if (e === 'pdf' || IMAGINI[e]) {
    const tip = semn(date); if (!tip || (e === 'pdf') !== (tip === 'application/pdf')) throw eroare(`„${nume}” nu poate fi citit. Verifică dacă se deschide și dacă are extensia corectă.`);
    if (tip === 'application/pdf') { let pagini: number; try { pagini = (await PDFDocument.load(date, { updateMetadata: false })).getPageCount(); } catch { throw eroare(`„${nume}” este deteriorat sau protejat cu parolă.`); } return { fisier: { nume, tip, date: date.toString('base64') }, atasament: { nume, tip, marime, pagini } }; }
    const [latime, inaltime] = dimensiuni(date, tip); return { fisier: { nume, tip, date: date.toString('base64') }, atasament: { nume, tip, marime, ...(latime && inaltime ? { latime, inaltime } : {}) } };
  }
  let text: string;
  if (e === 'txt' || e === 'csv') text = date.toString('utf8');
  else if (e === 'docx') { try { const x = await (await JSZip.loadAsync(date)).file('word/document.xml')!.async('string'); text = x.replace(/<w:tab\/>/g, '\t').replace(/<\/w:(p|tr)>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); } catch { throw eroare(`„${nume}” nu poate fi citit.`); } }
  else if (e === 'xlsx') { try { const X = await import('xlsx'), w = X.read(date, { type: 'buffer', cellFormula: false }); text = w.SheetNames.slice(0, 10).map(n => `Foaia ${n}\n${X.utils.sheet_to_csv(w.Sheets[n], { blankrows: false })}`).join('\n\n'); } catch { throw eroare(`„${nume}” nu poate fi citit.`); } }
  else throw eroare(`„${nume}” nu poate fi trimis asistentului. Folosește PDF, JPG, PNG, WebP, Word, Excel, TXT sau CSV.`);
  text = text.replace(/\u0000/g, '').trim(); if (!text) throw eroare(`„${nume}” nu conține text.`);
  if (text.length > TEXT_MAX) text = `${text.slice(0, TEXT_MAX)}\n[restul fișierului nu a fost trimis]`;
  return { fisier: { nume, tip: 'text/plain', text }, atasament: { nume, tip: 'text/plain', marime: Buffer.byteLength(text) } };
}
