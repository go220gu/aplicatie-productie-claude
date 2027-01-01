import { apel } from '@/lib/apel';
import { FISIER_MAX, LATURA_MAX, type Atasament } from '@/lib/asistent/tarife';
import pb from '@/lib/pocketbase';

export const ACCEPTATE = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.txt,.csv';
export type FisierNou = { cheie: string; fisier: File; info: Atasament };
const ext = (n: string) => n.split('.').pop()?.toLowerCase() || '';
export const eImagine = (n: string) => ['jpg', 'jpeg', 'png', 'webp'].includes(ext(n));
/** Pozele se micșorează înainte de trimitere: asistentul oricum nu vede mai fin, iar costul și timpul scad. */
export async function pregatesteFisier(f: File): Promise<FisierNou> {
  if (!ACCEPTATE.split(',').includes(`.${ext(f.name)}`)) throw new Error(`„${f.name}” nu poate fi trimis asistentului. Folosește PDF, JPG, PNG, WebP, Word, Excel, TXT sau CSV.`);
  if (f.size > FISIER_MAX && !eImagine(f.name)) throw new Error(`„${f.name}” depășește 25 MB.`);
  const cheie = `${f.name}:${f.size}:${f.lastModified}`, tip = eImagine(f.name) ? 'image/jpeg' : ext(f.name) === 'pdf' ? 'application/pdf' : 'text/plain';
  if (tip === 'image/jpeg') {
    const b = await createImageBitmap(f).catch(() => { throw new Error(`„${f.name}” nu poate fi citit ca imagine.`); }), k = Math.min(1, LATURA_MAX / Math.max(b.width, b.height)), latime = Math.max(1, Math.round(b.width * k)), inaltime = Math.max(1, Math.round(b.height * k)), c = document.createElement('canvas'); c.width = latime; c.height = inaltime;
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, latime, inaltime); x.drawImage(b, 0, 0, latime, inaltime); b.close(); const mic = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', .9)); if (!mic) throw new Error(`„${f.name}” nu poate fi pregătit.`);
    return { cheie, fisier: new File([mic], f.name.replace(/\.[^.]+$/, '.jpg'), { type: tip }), info: { nume: f.name, tip, marime: mic.size, latime, inaltime } };
  }
  let pagini: number | undefined; if (tip === 'application/pdf') try { pagini = (await (await import('pdf-lib')).PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false })).getPageCount(); } catch { throw new Error(`„${f.name}” este deteriorat sau protejat cu parolă.`); }
  return { cheie, fisier: f, info: { nume: f.name, tip, marime: f.size, ...(pagini ? { pagini } : {}) } };
}
/** Capturile lipite se numesc toate „image.png”; cu ora în nume se deosebesc în listă, în discuție și pentru asistent. */
export const numesteLipite = (f: File[], acum = new Date()) => f.map((x, i) => /^image\.\w+$/i.test(x.name) ? new File([x], `Imagine lipită ${[acum.getHours(), acum.getMinutes(), acum.getSeconds()].map(n => String(n).padStart(2, '0')).join('.')}${f.length > 1 ? ` (${i + 1})` : ''}.${ext(x.name)}`, { type: x.type, lastModified: x.lastModified }) : x);
/** Un fișier păstrat la o analiză; `mic` cere numai miniatura. */
export async function fisierTrimis(id: string, mic = false): Promise<Blob> { const r = await fetch(`/api/asistent/fisier/${id}${mic ? '?mic=1' : ''}`, { headers: { Authorization: `Bearer ${pb.authStore.token}` } }); if (!r.ok) throw new Error('Imaginea nu a putut fi citită.'); return r.blob(); }
export async function dinCerere(cerere: string, nume: string): Promise<FisierNou> {
  const r = await fetch(pb.files.getURL({ id: cerere, collectionName: 'cereri' }, nume)).catch(() => null); if (!r?.ok) throw new Error(`„${nume}” nu a putut fi citit din cerere.`);
  return { ...await pregatesteFisier(new File([await r.blob()], nume, { lastModified: 0 })), cheie: `cerere:${nume}` };
}
export function descarca(b: Blob | Uint8Array<ArrayBuffer> | string, nume: string, tip = 'application/octet-stream') { const u = URL.createObjectURL(b instanceof Blob ? b : new Blob([b], { type: tip })), a = document.createElement('a'); a.href = u; a.download = nume; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
export const numeFisier = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'produs';
export const asistent = <T,>(cale: string, corp?: unknown) => apel<T>(`/api/asistent/${cale}`, corp);
