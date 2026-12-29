import { categoryBranch, categoryPath, type WarehouseCategory } from './warehouseOrganization';
import { computeMaterialStock, isAreaUnit, normalizeFormatName } from './magazieFormate';
import { parseSheetSize } from './catalogMateriale';

export type FormatMagazie = { id: string; nume: string; material_id?: string; factor_conversie: number; stoc: number; pret_unitar?: number; moneda?: string };
export type MaterialMagazie = {
  id: string; nume: string; cod_produs?: string; categorie_id: string; unitate_masura: string; pret_unitar: number; moneda: string; stoc_curent: number; imagine?: string; updated?: string;
  collectionId?: string; collectionName?: string; formate_suportate?: string[]; expand?: { formate_via_material_id?: FormatMagazie[]; formate_suportate?: FormatMagazie[] };
};
export type FelFormat = 'placa' | 'rola' | 'altul';
export type SchitaFormat = { fel: FelFormat; latime: string; lungime: string; nume: string; cantitate: string };

export const numar = (v: string) => Number(v.trim().replace(/\s/g, '').replace(',', '.'));
const rotund = (n: number) => Math.round(n * 1e6) / 1e6;
const ro = (n: number) => String(rotund(n)).replace('.', ',');
export const cifra = (n: number, zecimale = 2) => n.toLocaleString('ro-RO', { maximumFractionDigits: zecimale });
export const bani = (n: number, moneda = 'EUR') => `${n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${moneda === 'RON' ? 'lei' : '€'}`;

/** Placa se măsoară în milimetri, rola în metri. Cantitatea este câtă unitate de bază intră într-o bucată. */
export function calculeazaFormat(s: SchitaFormat, um: string): { nume: string; factor: number } | { eroare: string } {
  const pozitiv = (v: string) => { const n = numar(v); return v.trim() && Number.isFinite(n) && n > 0 && n < 1e6 ? n : 0; }, manual = pozitiv(s.cantitate);
  if (s.fel === 'altul') {
    if (!s.nume.trim()) return { eroare: 'Scrie denumirea formatului, de exemplu „Bidon 5 l”.' };
    if (!manual) return { eroare: `Scrie câți ${um} are un format.` };
    return { nume: s.nume.trim().replace(/\s+/g, ' '), factor: rotund(manual) };
  }
  const l = pozitiv(s.latime), L = pozitiv(s.lungime);
  if (!l || !L) return { eroare: 'Completează lățimea și lungimea.' };
  if (s.fel === 'placa' && (l < 20 || L < 20)) return { eroare: 'Dimensiunile plăcii se scriu în milimetri, de exemplu 2050 și 3050.' };
  if (s.fel === 'rola' && l > 20) return { eroare: 'Lățimea rolei se scrie în metri, de exemplu 1,37.' };
  const factor = isAreaUnit(um) ? (s.fel === 'placa' ? l * L / 1e6 : l * L) : s.fel === 'rola' && um === 'ml' ? L : manual || (um === 'buc' ? 1 : 0);
  if (!factor) return { eroare: `Scrie câți ${um} are ${s.fel === 'placa' ? 'o placă' : 'o rolă'}.` };
  return { nume: s.fel === 'placa' ? `${ro(l)} x ${ro(L)} mm` : `Rolă ${ro(l)} x ${ro(L)} m`, factor: rotund(factor) };
}
export const cantitateAutomata = (fel: FelFormat, um: string) => fel !== 'altul' && (isAreaUnit(um) || fel === 'rola' && um === 'ml');
export const felFormat = (nume: string): FelFormat => /\brol/i.test(nume) ? 'rola' : parseSheetSize(nume) ? 'placa' : 'altul';
export const bucataFormat = (nume: string) => ({ placa: 'placă', rola: 'rolă', altul: 'buc' })[felFormat(nume)];

export const bucati = (n: number, nume: string) => `${cifra(n, 3)} ${{ placa: n === 1 ? 'placă' : 'plăci', rola: n === 1 ? 'rolă' : 'role', altul: 'buc' }[felFormat(nume)]}`;

/** Prețul formatului = prețul pe unitatea de bază × cantitatea din format, dacă nu s-a trecut un preț propriu. */
export function pretFormat(m: { pret_unitar?: number; moneda?: string }, f: { factor_conversie?: number; pret_unitar?: number; moneda?: string }): { pret: number; moneda: string; propriu: boolean } | null {
  const propriu = Number(f.pret_unitar) || 0; if (propriu > 0) return { pret: propriu, moneda: f.moneda || m.moneda || 'EUR', propriu: true };
  const baza = Number(m.pret_unitar) || 0, factor = Number(f.factor_conversie) || 0;
  return baza > 0 && factor > 0 ? { pret: Math.round(baza * factor * 100) / 100, moneda: m.moneda || 'EUR', propriu: false } : null;
}

export type FiltruStoc = 'toate' | 'instoc' | 'fara' | 'subprag' | 'farapret';
export type Ordine = 'categorie' | 'nume' | 'stoc' | 'pret' | 'recent';
export const FILTRE_STOC: [FiltruStoc, string][] = [['toate', 'Orice stoc'], ['instoc', 'În stoc'], ['fara', 'Fără stoc'], ['subprag', 'Sub pragul de alertă'], ['farapret', 'Fără preț']];
export const ORDINI: [Ordine, string][] = [['categorie', 'Pe categorii'], ['nume', 'După nume'], ['stoc', 'Stoc crescător'], ['pret', 'Preț crescător'], ['recent', 'Modificate recent']];
const n = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const formateProprii = (m: MaterialMagazie) => m.expand?.formate_via_material_id || [];

export function filtreazaMateriale(materiale: MaterialMagazie[], categorii: WarehouseCategory[], o: { cauta: string; categorie: string | null; stoc: FiltruStoc; ordine: Ordine; praguri: Map<string, number> }) {
  const ramura = o.categorie === 'fara' ? null : o.categorie ? categoryBranch(categorii, o.categorie) : null, cai = new Map<string, string>(), cale = (id: string) => { let c = cai.get(id); if (c === undefined) cai.set(id, c = categoryPath(categorii, id)); return c; };
  const cuvinte = n(o.cauta).split(/\s+/).filter(Boolean), stocuri = new Map(materiale.map(m => [m.id, computeMaterialStock(m).total]));
  const lista = materiale.filter(m => {
    if (o.categorie === 'fara' ? cale(m.categorie_id) : ramura && !ramura.has(m.categorie_id)) return false;
    const stoc = stocuri.get(m.id)!, prag = o.praguri.get(m.id);
    if (o.stoc === 'instoc' && !(stoc > 0) || o.stoc === 'fara' && stoc > 0 || o.stoc === 'subprag' && !(prag !== undefined && stoc <= prag) || o.stoc === 'farapret' && m.pret_unitar > 0) return false;
    if (!cuvinte.length) return true;
    const nume = formateProprii(m).map(f => f.nume).join(' '), text = n(`${m.nume} ${m.cod_produs || ''} ${cale(m.categorie_id)} ${nume} ${normalizeFormatName(nume)}`);
    return cuvinte.every(c => text.includes(c));
  });
  const nume = (a: MaterialMagazie, b: MaterialMagazie) => a.nume.localeCompare(b.nume, 'ro', { numeric: true });
  lista.sort((a, b) => (o.ordine === 'categorie' ? Number(!cale(a.categorie_id)) - Number(!cale(b.categorie_id)) || cale(a.categorie_id).localeCompare(cale(b.categorie_id), 'ro') : o.ordine === 'stoc' ? stocuri.get(a.id)! - stocuri.get(b.id)!
    : o.ordine === 'pret' ? (a.pret_unitar || Infinity) - (b.pret_unitar || Infinity) || 0 : o.ordine === 'recent' ? String(b.updated || '').localeCompare(String(a.updated || '')) : 0) || nume(a, b));
  return { lista, cale };
}
