import type PocketBase from 'pocketbase';
import { CULORI, inRomania, verificaAcoperire, verificaEchipa, type Echipa, type EchipaLibrarie } from '@/lib/campanii/tipuri';
import { eroare, idNou, peRand, text, type Actor, type Rand } from '../comercial/nucleu';
import { gaseste, localitatea, stareHarta } from '../harta';
import { E, echipa, O, S } from './date';
import type { Punct2 } from './distante';

export const LIB = 'echipe_librarie', MAX_LIBRARIE = 300;
export const verifica = <T, V>(f: (v: V) => T, v: V): T => { try { return f(v); } catch (e) { throw eroare((e as Error).message); } };
export const cereHarta = () => { if (!stareHarta().disponibila) throw eroare('Harta României nu este instalată. Administratorul o adaugă din Administrare, Instalare și copii.', 409); };
export const punct = (i: Record<string, unknown>): Punct2 => { const lat = Number(i.lat), lon = Number(i.lon); if (!inRomania(lat, lon)) throw eroare('Punctul trebuie să fie în România.'); return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 }; };
/** Datele din formularul echipei; baza scrisă se caută pe hartă. Același formular lucrează în campanie și în librărie. */
export function dinFormular(i: Record<string, unknown>, veche: Echipa | null): Record<string, unknown> {
  const f = verifica(verificaEchipa, i), baza = text(i.baza, 500); let loc: Record<string, unknown> = {};
  if (!baza && veche?.pozata && i.baza !== undefined) loc = { pozata: false, baza: '' }; else if (baza && baza !== veche?.baza) { cereHarta(); const p = gaseste(baza); if (!p) throw eroare('Baza echipei nu a fost găsită pe hartă. Scrie orașul sau trage echipa pe hartă.'); loc = { baza, lat: p.lat, lon: p.lon, pozata: true }; } return { ...f, ...loc };
}
/** Ce se schimbă direct pe hartă: locul echipei și ce acoperă ea. */
export function dinHarta(i: Record<string, unknown>, e: Echipa): Record<string, unknown> {
  // Județele și zonele vin câte una: două apăsări repezi nu se șterg una pe alta.
  const y = { ...i }; if (i.judet !== undefined) y.judete = i.pune === true ? [...e.judete, i.judet] : e.judete.filter(j => j !== i.judet); if (i.zona_noua !== undefined) y.zona = [...e.zona, i.zona_noua]; else if (i.zona_sterge !== undefined) y.zona = e.zona.slice(0, -1);
  const x: Record<string, unknown> = verifica(verificaAcoperire, y); if (i.lat !== undefined) { cereHarta(); const p = punct(i); Object.assign(x, p, { pozata: true, baza: localitatea(p) }); } else if (i.scoate === true) Object.assign(x, { pozata: false, baza: '' }); return x;
}
const LITERE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const semnLiber = (luate: readonly string[]) => LITERE.find(x => !luate.includes(x)) || LITERE.flatMap(a => LITERE.map(b => a + b)).find(x => !luate.includes(x))!;
export const culoareLibera = (luate: readonly string[]) => CULORI.find(x => !luate.includes(x)) || CULORI[luate.length % CULORI.length];
/** Ce trece dintr-o parte în alta: tot, în afară de literă și de locul în campanie. */
export const copie = (e: Echipa) => ({ nume: e.nume || e.sef, externa: e.externa, persoane: e.persoane, oameni: e.oameni, sef: e.sef, telefon: e.telefon, baza: e.baza, pozata: e.pozata, lat: e.lat, lon: e.lon, raza: e.raza, acoperire: e.acoperire, judete: e.judete, zona: e.zona });
export const echipeleLibrariei = async (db: PocketBase) => (await db.collection(LIB).getFullList<Rand>({ sort: 'nume,created', ...O })).map(echipa);

/** Echipele firmei, refolosite pe orice campanie. O campanie primește o copie: ce se schimbă aici nu mută traseele deja făcute. */
export class Librarie {
  constructor(private db: PocketBase, private actor: Actor, private drept: 'none' | 'view' | 'edit') {}
  async citeste(): Promise<{ echipe: EchipaLibrarie[]; poate: boolean }> {
    if (this.drept === 'none') throw eroare('Nu ai acces la campanii. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); const [l, e] = await Promise.all([echipeleLibrariei(this.db), this.db.collection(E).getFullList<Rand>({ filter: 'model!=""', fields: 'model', ...O })]), n = new Map<string, number>(); for (const x of e) n.set(S(x.model), (n.get(S(x.model)) || 0) + 1); return { echipe: l.map(x => ({ ...x, campanii: n.get(x.id) || 0 })), poate: this.drept === 'edit' };
  }
  async actiune(a: string, i: Record<string, unknown>) {
    if (this.drept !== 'edit') throw eroare('Nu ai dreptul să modifici campaniile. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403);
    return peRand('echipe-librarie', async () => {
      const l = await echipeleLibrariei(this.db), e = i.id ? l.find(x => x.id === i.id) : null; if ((i.id || a !== 'echipa') && !e) throw eroare('Echipa nu mai este în librărie.', 404); const c = this.db.collection(LIB);
      if (a === 'echipa') { const f = dinFormular(i, e || null); f.nume ||= f.sef; if (e) await c.update(e.id, f, O); else { if (l.length >= MAX_LIBRARIE) throw eroare(`Librăria poate avea cel mult ${MAX_LIBRARIE} de echipe.`); await c.create({ id: idNou(), semn: semnLiber(l.map(x => x.semn)), culoare: culoareLibera(l.map(x => x.culoare)), raza: 100, acoperire: 'raza', pozata: false, ...f, autor: this.actor.id || null }, O); } }
      else if (a === 'pozitie') await c.update(e!.id, dinHarta(i, e!), O); else if (a === 'sterge-echipa') await c.delete(e!.id, O); else throw eroare('Operație necunoscută.', 404); return this.citeste();
    });
  }
}
