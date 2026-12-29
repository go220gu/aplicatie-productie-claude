import type { RecordModel } from 'pocketbase';

/** Biblioteca produselor venite de la clienți: măsurate și pozate, ca referință pentru ce construim mai târziu. Cotele sunt în milimetri, greutatea în grame. */
export const PRODUSE_CLIENTI = 'produse_clienti', LIMITA_POZE_CLIENT = 12, MARIME_POZA_CLIENT = 15 * 1048576, LIMITA_REFERINTE = 30;
export type Cota = { nume: string; valoare: number };
export type ProdusClient = { id: string; collectionId: string; collectionName: string; nume: string; brand: string; categorie: string; cod: string; client: string; latime: number; inaltime: number; adancime: number; greutate: number; cote: Cota[]; note: string; poze: string[]; arhivat: boolean; created: string; updated: string };
export const caProdusClient = (r: RecordModel): ProdusClient => ({ ...(r as unknown as ProdusClient), cote: Array.isArray(r.cote) ? r.cote : [], poze: r.poze || [] });
const nr = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 1 });
/** „110 × 335 × 110 mm”, în ordinea lățime, înălțime, adâncime; ce nu s-a măsurat apare ca „?”. */
export const dimensiuni = (p: Pick<ProdusClient, 'latime' | 'inaltime' | 'adancime'>) => p.latime || p.inaltime || p.adancime ? `${[p.latime, p.inaltime, p.adancime].map(x => x ? nr(x) : '?').join(' × ')} mm` : '';
export const greutateText = (g: number) => !g ? '' : g >= 1000 ? `${(g / 1000).toLocaleString('ro-RO', { maximumFractionDigits: 2 })} kg` : `${nr(g)} g`;

export type Asezare = { peLatime: number; peAdancime: number; suprapuse: number; jocSus: number; jocLateral: number };
export const ASEZARE: Asezare = { peLatime: 4, peAdancime: 1, suprapuse: 1, jocSus: 20, jocLateral: 5 };
/** Cât spațiu cere o poliță: jocul lateral intră între produse și la ambele capete, cel de sus numai deasupra. Un rezultat este `null` dacă îi lipsește cota. */
export function spatiuPolita(p: Pick<ProdusClient, 'latime' | 'inaltime' | 'adancime' | 'greutate'>, a: Asezare) {
  const intreg = [a.peLatime, a.peAdancime, a.suprapuse].every(n => Number.isInteger(n) && n > 0) && [a.jocSus, a.jocLateral].every(n => Number.isFinite(n) && n >= 0); if (!intreg) return null;
  const bucati = a.peLatime * a.peAdancime * a.suprapuse;
  return { bucati, intrePolite: p.inaltime ? p.inaltime * a.suprapuse + a.jocSus : null, latime: p.latime ? p.latime * a.peLatime + a.jocLateral * (a.peLatime + 1) : null, adancime: p.adancime ? p.adancime * a.peAdancime : null, greutate: p.greutate ? p.greutate * bucati : null };
}
