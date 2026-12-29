import type PocketBase from 'pocketbase';
import { traducator } from '../limba/motor';

let gata: Promise<(s: string) => string> | null = null;
const engleza = () => gata ??= import('../limba/en.json', { with: { type: 'json' } }).then(m => traducator(m.default as Record<string, string>));
/** Ce pleacă din aplicație fără să treacă prin ecran (notificări pe telefon, e-mailuri) folosește limba firmei. */
export async function traducereFirma(db: PocketBase): Promise<(s: string) => string> {
  const s = (await db.collection('app_settings').getList(1, 1, { fields: 'limba', requestKey: null }).catch(() => null))?.items[0];
  return s?.limba === 'en' ? engleza() : x => x;
}
export const traducereEngleza = engleza;
/** Trece printr-o funcție toate textele dintr-un obiect, oricât de adânc. */
export const peste = <T,>(x: T, f: (s: string) => string): T => typeof x === 'string' ? f(x) as T : Array.isArray(x) ? x.map(y => peste(y, f)) as T : x && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, peste(v, f)])) as T : x;
