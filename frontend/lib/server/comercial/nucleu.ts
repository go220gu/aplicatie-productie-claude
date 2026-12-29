import PocketBase, { type RecordModel } from 'pocketbase';
import { randomInt } from 'node:crypto';
import type { NoticeEvent } from '@/lib/notificationEvents';
import { WorkflowIssueError } from '../workflowIssuesService';

export const eroare = (mesaj: string, cod = 400) => new WorkflowIssueError(mesaj, cod);
export type Rand = RecordModel & Record<string, unknown>;
export type Batch = ReturnType<PocketBase['createBatch']>;
const LITERE = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const idNou = () => Array.from({ length: 15 }, () => LITERE[randomInt(LITERE.length)]).join('');
export const idValid = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{15}$/.test(v);
export const cere = (v: unknown, nume = 'Identificator'): string => { if (!idValid(v)) throw eroare(`${nume} invalid.`); return v; };
export const text = (v: unknown, max = 200): string => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
export const lista = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
export const data = (v: unknown, nume = 'Data'): string => { const t = text(v, 40); if (!t) return ''; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T12:00:00Z` : t); if (Number.isNaN(d.getTime())) throw eroare(`${nume} nu este validă.`); return d.toISOString(); };
export const cod = (e: unknown) => e && typeof e === 'object' && 'status' in e ? Number(e.status) : 0;
export const cat = (v: unknown, nume: string, { min = 0, max = 1e9 } = {}): number => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < min || n > max) throw eroare(`${nume}: valoare invalidă.`); return Math.round(n * 1e6) / 1e6; };

export type Actor = { id: string; nume: string; roluri: string[]; pb: PocketBase };
export const are = (a: Actor, ...roluri: string[]) => a.roluri.includes('admin') || roluri.some(r => a.roluri.includes(r));
export const COMERCIAL = ['vanzari', 'productie'];

/** Un singur proces deservește firma; operațiile pe aceeași comandă se execută pe rând. */
const cozi = new Map<string, Promise<unknown>>();
export async function peRand<T>(cheie: string, f: () => Promise<T>): Promise<T> {
  const inainte = cozi.get(cheie) || Promise.resolve();
  const acum = inainte.catch(() => {}).then(f);
  cozi.set(cheie, acum);
  try { return await acum; } finally { if (cozi.get(cheie) === acum) cozi.delete(cheie); }
}
export async function trimite(batch: Batch) {
  try { return await batch.send({ requestKey: null }); }
  catch (e) {
    const t = JSON.stringify((e as { response?: unknown }).response || '');
    if (/revizie_veche|idx_(cereri|oferte|bt)_|validation_not_unique/.test(t)) throw eroare('Datele au fost modificate între timp de altcineva. Am reîncărcat situația; verifică și încearcă din nou.', 409);
    console.error('[comercial]', t.slice(0, 1500)); throw e;
  }
}
/** Rezervă numărul din seria firmei înainte de salvare; formularul deschis își trimite cheia și primește exact numărul pe care l-a afișat. */
export async function cuNumar<T>(db: PocketBase, tip: 'comenzi' | 'cereri', actor: Actor, cheieFormular: unknown, f: (numar: string) => Promise<T>): Promise<T> {
  const dinFormular = typeof cheieFormular === 'string' && /^[\w-]{8,60}$/.test(cheieFormular), cheie = dinFormular ? cheieFormular as string : `server-${idNou()}`;
  const serie = (actiune: string) => db.send<{ numar: string }>(`/api/craftelis/serii/${tip}/${actiune}`, { method: 'POST', body: { cheie, user: actor.id }, requestKey: null });
  const { numar } = await serie('rezerva');
  try { return await f(numar); } catch (e) { if (!dinFormular) await serie('renunta').catch(() => {}); throw e; }
}
export function jurnal(batch: Batch, actor: Actor, entitate: string, id: string, actiune: string, descriere: string, date: Record<string, unknown> = {}) {
  batch.collection('jurnal').create({ entitate, entitate_id: id, actiune, descriere: descriere.slice(0, 2000), actor: actor.id, actor_nume: actor.nume, date });
}
/** Anunțul se scrie în aceeași tranzacție cu operația; cui și cum ajunge hotărăsc regulile din Administrare → Notificări. Autorul nu se anunță pe sine. */
export function anunta(batch: Batch, actor: Actor, event: NoticeEvent, destinatari: Iterable<string | undefined>, mesaj: string, link: string, despre: { comanda?: string; cerere?: string } = {}) {
  batch.collection('notification_outbox').create({ id: idNou(), kind: 'cursor', state: 'pending', attempts: 0, user_id: actor.id, due: new Date().toISOString(), data: { notice: true, event, mesaj: mesaj.slice(0, 1000), link, firesc: [...new Set(destinatari)].filter((id): id is string => !!id && id !== actor.id), ...despre } });
}
export async function persoaneCuRol(db: PocketBase, ...roluri: string[]): Promise<string[]> {
  const u = await db.collection('users').getFullList({ fields: 'id,roluri,dezactivat', requestKey: null });
  const acum = new Date().toISOString().replace('T', ' ');
  const delegari = await db.collection('delegari').getFullList({ filter: db.filter('revocata = false && de_la <= {:a} && pana_la >= {:a}', { a: acum }), fields: 'delegat,rol', requestKey: null });
  return [...new Set([...u.filter(x => !x.dezactivat && lista(x.roluri).some(r => roluri.includes(String(r)))).map(x => x.id), ...delegari.filter(d => roluri.includes(d.rol)).map(d => d.delegat as string)])];
}
export async function setari(db: PocketBase) {
  const s = (await db.collection('app_settings').getList(1, 1, { requestKey: null })).items[0];
  return { tva: Number.isFinite(s?.cota_tva) ? Number(s.cota_tva) : 21, curs: Number(s?.curs_eur) || 0, moneda: s?.moneda_implicita === 'EUR' ? 'EUR' as const : 'RON' as const, firma: { nume: s?.nume_firma || '', ...(s?.firma && typeof s.firma === 'object' ? s.firma : {}) } as Record<string, unknown> };
}
