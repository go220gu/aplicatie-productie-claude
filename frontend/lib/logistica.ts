import type { Articol, LinieLivrare } from './comercial';
import { esteMontaj } from './montaje';
import type { DeliveryEntry, Vehicle } from './transportProgram';

export type Masina = Vehicle;
export type ComandaLogistica = { id: string; numar: string; ibee_id: string; titlu: string; client: string; status: string; termen_limita: string; info_livrare: string; info_montaj: string; montaj?: boolean; livrare_curier?: boolean; data_start?: string };
export type Livrare = { id: string; comanda: string; data: string; stare: string; linii: LinieLivrare[]; adresa: string; document: string; destinatar: string; nota: string; livrata_la: string };
export type ArticolLogistica = Articol & { comanda: string; etapa: string };
export type Oprire = DeliveryEntry & { vehicle_id: string };
export type Fel = 'livrare' | 'montaj' | 'curier' | 'ridicare';
export const FEL: Record<Fel, string> = { livrare: 'Livrare', montaj: 'Montaj', curier: 'Curier', ridicare: 'Ridică clientul' };

export const zi = (v?: string) => (v || '').slice(0, 10);
/** Ziua de aici a unui moment păstrat în UTC. */
export const ziLocala = (v?: string) => { const d = new Date((v || '').replace(' ', 'T')); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('sv-SE'); };
export const mutaZi = (z: string, n: number) => { const d = new Date(`${z}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Cele șapte zile ale săptămânii, de luni. */
export const saptamana = (z: string) => { const luni = mutaZi(z, -((new Date(`${z}T12:00:00Z`).getUTCDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => mutaZi(luni, i)); };
export const numarComanda = (c?: { ibee_id?: string; numar?: string }) => c?.ibee_id || c?.numar || '';
export const felLivrare = (c?: Partial<ComandaLogistica>): Fel => c?.montaj ? 'montaj' : c?.livrare_curier ? 'curier' : c?.info_livrare?.trim() === 'RIDICARE' ? 'ridicare' : 'livrare';
export const adresaComenzii = (c?: Partial<ComandaLogistica>) => { const f = felLivrare(c); return f === 'ridicare' ? '' : ((f === 'montaj' ? c?.info_montaj : c?.info_livrare) || '').trim(); };
export const opririle = (o: readonly Oprire[], masina: string, z: string) => o.filter(x => x.vehicle_id === masina && zi(x.data) === z).sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
/** Livrările zilei care nu sunt încă pe o mașină. */
export const faraMasina = (l: readonly Livrare[], o: readonly Oprire[], z: string) => { const puse = new Set(o.filter(x => zi(x.data) === z).map(x => x.comanda_id)); return l.filter(x => x.stare === 'planificata' && ziLocala(x.data) === z && !puse.has(x.comanda)); };

/** Mută o oprire pe o mașină, la un loc anume. Întoarce doar rândurile care trebuie salvate. */
export function muta(opriri: readonly Oprire[], id: string, masina: string, loc: number): Pick<Oprire, 'id' | 'vehicle_id' | 'ordine'>[] {
  const x = opriri.find(o => o.id === id); if (!x) return [];
  const lista = opririle(opriri, masina, zi(x.data)).filter(o => o.id !== id); lista.splice(Math.max(0, Math.min(loc, lista.length)), 0, x);
  return lista.flatMap((o, ordine) => o.ordine === ordine && o.vehicle_id === masina ? [] : [{ id: o.id, vehicle_id: masina, ordine }]);
}

/** Montajele zilei care nu au încă mașină. */
export const montajeFaraMasina = (c: Iterable<ComandaLogistica>, o: readonly Oprire[], z: string) => { const puse = new Set(o.filter(x => zi(x.data) === z).map(x => x.comanda_id)); return [...c].filter(x => esteMontaj(x.id) && x.status !== 'livrat' && zi(x.data_start || x.termen_limita) === z && !puse.has(x.id)); };
