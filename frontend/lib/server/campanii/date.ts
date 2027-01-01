import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { acoperire, type Echipa, type Locatie, type LucrareCampanie, type LucrareLocatie, type Plan } from '@/lib/campanii/tipuri';
import type { CampCampanie } from '@/lib/campanii/tipuri';
import type { PozaCampanie } from '@/lib/campanii/teren';
import { locDin } from '@/lib/montaje';
import { judetLa } from './judete';
import { cere, eroare, lista, type Rand } from '../comercial/nucleu';

export const O = { requestKey: null }, C = 'campanii', E = 'campanii_echipe', L = 'campanii_locatii', POZE = 'campanii_poze', ACCES = 'campanii_acces', S = (v: unknown) => String(v ?? '');
const obiect = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
export const locatie = (r: Rand): Locatie => ({ id: r.id, denumire: S(r.denumire), adresa: S(r.adresa), contact: S(r.contact), telefon: S(r.telefon), lat: Number(r.lat) || 0, lon: Number(r.lon) || 0, precizie: S(r.precizie) as Locatie['precizie'], de_la: S(r.de_la), pana_la: S(r.pana_la), durata: Number(r.durata) || 0, note: S(r.note), echipa: S(r.echipa), lucrari: obiect(r.lucrari) as Record<string, LucrareLocatie>, stare: S(r.stare) as Locatie['stare'], inceput_la: S(r.inceput_la), terminat_la: S(r.terminat_la), terminat_de: S(r.terminat_de), observatii: S(r.observatii), extra: obiect(r.extra) as Record<string, string>, judet: r.precizie ? judetLa(Number(r.lat) || 0, Number(r.lon) || 0) : '', inceput_de: S(r.inceput_de), inceput_loc: locDin(r, 'inceput_') });
export const echipa = (r: Rand): Echipa => ({ id: r.id, semn: S(r.semn), culoare: S(r.culoare), nume: S(r.nume), externa: !!r.externa, persoane: lista(r.persoane).map(String), oameni: Number(r.oameni) || 1, sef: S(r.sef), telefon: S(r.telefon), baza: S(r.baza), pozata: !!r.pozata, lat: Number(r.lat) || 0, lon: Number(r.lon) || 0, raza: Number(r.raza) || 100, acoperire: (S(r.acoperire) || 'raza') as Echipa['acoperire'], judete: lista(r.judete).map(String), zona: lista(r.zona) as Echipa['zona'], model: S(r.model) });
export const poza = (r: Rand): PozaCampanie => ({ id: r.id, locatie: S(r.locatie), faza: S(r.faza) as PozaCampanie['faza'], foto: !!r.foto, nota: S(r.nota), problema: S(r.problema) as PozaCampanie['problema'], critic: !!r.critic, ascuns: !!r.ascuns, autor_nume: S(r.autor_nume), created: S(r.created), loc: locDin(r), facuta_la: S(r.facuta_la) });
export const lucrarileCampaniei = (r: Rand) => lista(r.lucrari) as LucrareCampanie[];
export const campurile = (r: Rand) => lista(r.campuri) as CampCampanie[];
export const planul = (r: Rand): Plan | null => { const p = r.plan as Plan | null; return p && typeof p === 'object' && p.echipe ? p : null; };
export type Date1 = { r: Rand; locatii: Locatie[]; echipe: Echipa[] };
export async function incarca(db: PocketBase, id: unknown): Promise<Date1> {
  const c = cere(id, 'Campania'), filter = db.filter('campanie={:c}', { c }), [r, l, e] = await Promise.all([db.collection(C).getOne<Rand>(c, { expand: 'autor', ...O }).catch(() => { throw eroare('Campania nu există sau a fost ștearsă.', 404); }), db.collection(L).getFullList<Rand>({ filter, sort: 'ordine,created', ...O }), db.collection(E).getFullList<Rand>({ filter, sort: 'semn', ...O })]); return { r, locatii: l.map(locatie), echipe: e.map(echipa) };
}
export const pozele = async (db: PocketBase, campanie: string) => (await db.collection(POZE).getFullList<Rand>({ filter: db.filter('campanie={:campanie}', { campanie }), sort: 'created', ...O }));
/** Se schimbă odată cu orice lucru de care depind traseele. */
export function amprenta({ locatii, echipe }: Pick<Date1, 'locatii' | 'echipe'>) { const a = acoperire(locatii, echipe); return createHash('sha1').update(JSON.stringify([locatii.filter(l => a.echipa.has(l.id)).map(l => [l.id, l.lat, l.lon, l.de_la, l.pana_la, l.durata, a.echipa.get(l.id)]).sort(), echipe.filter(e => e.pozata).map(e => [e.id, e.lat, e.lon, e.oameni, e.externa]).sort()])).digest('hex'); }
