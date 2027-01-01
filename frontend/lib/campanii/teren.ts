import type { LinieOferta } from '../comercial';
import type { LocGeo } from '../montaje';
import type { CampCampanie, Campanie, Echipa, Locatie, LucrareCampanie, Plan, StareLocatie } from './tipuri';

export const FAZE_CAMPANIE = { inainte: 'Înainte', dupa: 'După', geo: 'Cu geolocație', problema: 'Problemă' } as const;
export type FazaCampanie = keyof typeof FAZE_CAMPANIE;
export type PozaCampanie = { id: string; locatie: string; faza: FazaCampanie; foto: boolean; nota: string; problema: '' | 'deschisa' | 'rezolvata'; critic: boolean; ascuns: boolean; autor_nume: string; created: string; loc: LocGeo | null; facuta_la: string };
/** O informație proprie, gata de arătat. */
export type Extra = { nume: string; valoare: string };
export const extraLocatiei = (l: Pick<Locatie, 'extra'>, campuri: readonly CampCampanie[], client = false): Extra[] => campuri.filter(c => l.extra[c.id] && (!client || c.client)).map(c => ({ nume: c.nume, valoare: l.extra[c.id] }));
export type FelAcces = 'client' | 'echipa';
export type Arata = { poze: boolean; probleme: boolean; date: boolean };
export type Acces = { id: string; fel: FelAcces; echipa: string; eticheta: string; token: string; pin: string; expira: string; stare: 'activ' | 'expirat' | 'inchis'; arata: Arata; vazut_la: string; vizite: number };
/** Ce se vede în „Desfășurare” pe lângă campanie. */
export type TerenCampanie = { poze: PozaCampanie[]; acces: Acces[]; adresa: { publica: string; retea: string } };
export type LucrareTeren = { id: string; text: string; cant: number; um: string; gata: boolean };
export type PozaTeren = Pick<PozaCampanie, 'id' | 'faza' | 'foto' | 'nota' | 'problema' | 'autor_nume' | 'created' | 'loc'> & { a_mea: boolean };
export type LocatieTeren = { id: string; denumire: string; adresa: string; navigare: string; contact: string; telefon: string; de_la: string; pana_la: string; note: string; stare: StareLocatie; inceput_la: string; terminat_la: string; observatii: string; lucrari: LucrareTeren[]; poze: PozaTeren[]; extra: Extra[] };
export type ZiTeren = { data: string; plecare: number; opriri: { locatie: string; start: number; stop: number }[] };
/** Ecranul echipei: numai locațiile ei, fără costuri și fără celelalte echipe. */
export type VedereEchipa = { fel: 'echipa'; campanie: string; client: string; firma: string; semn: string; culoare: string; nume: string; incheiata: boolean; expira: string; zile: (ZiTeren & { nota: string })[]; locatii: LocatieTeren[] };
export type LocatieClient = { id: string; denumire: string; adresa: string; lat: number; lon: number; pe_harta: boolean; stare: StareLocatie; data: string; terminat_la: string; lucrari: Omit<LucrareTeren, 'id'>[]; extra: Extra[]; poze: { id: string; faza: FazaCampanie }[]; probleme: { id: string; nota: string; foto: boolean; rezolvata: boolean; created: string }[] };
/** Pagina clientului: fără prețuri, telefoane, persoane sau date despre echipe. */
export type VedereClient = { fel: 'client'; campanie: string; client: string; firma: string; incheiata: boolean; expira: string; arata: Arata; locatii: LocatieClient[] };
export type VederePublica = VedereEchipa | VedereClient | { fel: 'pin'; firma: string };

export type LocInPlan = { data: string; start: number; stop: number; echipa: string; traseu: number };
/** Când ajunge echipa la fiecare locație, după traseele calculate. */
export function programul(plan: Plan | null): Map<string, LocInPlan> {
  const r = new Map<string, LocInPlan>(); if (plan) for (const [echipa, p] of Object.entries(plan.echipe)) p.trasee.forEach((t, traseu) => t.zile.forEach(z => z.opriri.forEach(o => { const x = r.get(o.locatie); if (x) x.stop = o.stop; else r.set(o.locatie, { data: z.data, start: o.start, stop: o.stop, echipa, traseu }); }))); return r;
}
export const lucrarile = (l: Pick<Locatie, 'lucrari'>, c: readonly LucrareCampanie[]): LucrareTeren[] => c.filter(x => l.lucrari[x.id]).map(x => ({ id: x.id, text: x.text, um: x.um, cant: l.lucrari[x.id].cant, gata: l.lucrari[x.id].gata }));
/** Întâi ce se lucrează, apoi ce urmează, în ordinea datei, la urmă ce este gata, cele mai noi primele. */
export function ordinea<T extends { stare: StareLocatie; terminat_la: string; denumire: string }>(l: readonly T[], cand: (x: T) => string): T[] {
  const grad = { lucru: 0, '': 1, gata: 2 }; return [...l].sort((a, b) => grad[a.stare] - grad[b.stare] || (a.stare === 'gata' ? b.terminat_la.localeCompare(a.terminat_la) : (cand(a) || '9').localeCompare(cand(b) || '9')) || a.denumire.localeCompare(b.denumire, 'ro'));
}
export function traseeleEchipei(plan: Plan | null, e: Pick<Echipa, 'id'>, locatii: readonly Locatie[]) {
  const stare = new Map(locatii.map(l => [l.id, l.stare])); return (plan?.echipe[e.id]?.trasee || []).map((t, i) => { const s = t.opriri.map(x => stare.get(x) || ''); return { i, t, gata: s.filter(x => x === 'gata').length, inceput: s.some(x => x !== ''), total: s.length }; });
}
export const totalLucrare = (id: string, locatii: readonly Pick<Locatie, 'lucrari'>[]) => Math.round(locatii.reduce((s, l) => s + (l.lucrari[id]?.cant || 0), 0) * 100) / 100;
export const DEPLASARE = 'deplasarea-echipelor';
/** Articolele ofertei: câte unul pentru fiecare lucrare, cu totalul din toate locațiile, și deplasarea echipelor. */
export function liniiOferta(c: Pick<Campanie, 'lucrari' | 'locatii' | 'plan'>, deplasare: number): LinieOferta[] {
  const linii: LinieOferta[] = c.lucrari.map(l => ({ l, n: totalLucrare(l.id, c.locatii), cate: c.locatii.filter(x => x.lucrari[l.id]).length })).filter(x => x.n > 0).map(({ l, n, cate }) => ({ id: l.id, nume: l.text, descriere: cate === 1 ? 'Într-o locație' : cate % 100 > 0 && cate % 100 < 20 ? `În ${cate} locații` : `În ${cate} de locații`, cantitate: n, um: l.um, pret: l.pret, cost: l.cost, bt: false }));
  const cost = Math.round(Object.values(c.plan?.echipe || {}).reduce((s, e) => s + e.rezumat.total, 0) * 100) / 100; if (cost > 0 || deplasare > 0) linii.push({ id: DEPLASARE, nume: 'Deplasarea echipelor', descriere: '', cantitate: 1, um: 'buc', pret: deplasare, cost, bt: false }); return linii;
}
