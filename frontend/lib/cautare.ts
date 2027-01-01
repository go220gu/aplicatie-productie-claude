import type PocketBase from 'pocketbase';

/** Căutarea din toată aplicația: pornește de la prima literă. O literă arată ce începe cu ea; de la două litere, și ce le conține. */
type CuFiltru = Pick<PocketBase, 'filter'>;
export const faraSemne = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('ro');
// SQLite nu leagă „s” de „ș” și nici „Ș” de „ș”; pentru prima literă se cer toate formele ei.
const FORME: Record<string, string> = { a: 'aăâĂÂ', i: 'iîÎ', s: 'sșşȘŞ', t: 'tțţȚŢ' };
const forme = (q: string) => { const c = q[0], baza = faraSemne(c); return [...FORME[baza] || c].map(x => x + q.slice(c.length)); };
const uneste = (l: string[]) => l.length > 1 ? `(${l.join(' || ')})` : l[0];
export function filtruInceput(db: CuFiltru, q: string, campuri: readonly string[], op: '~' | '?~' = '~') {
  const t = q.trim().replace(/%/g, ''); if (!t) return 'id=""'; return uneste(campuri.flatMap(c => forme(t).map(v => db.filter(`${c} ${op} {:q}`, { q: `${v}%` }))));
}
export function filtruCautare(db: CuFiltru, q: string, campuri: readonly string[], op: '~' | '?~' = '~') {
  const t = q.trim().replace(/%/g, ''); return [...t].length < 2 ? filtruInceput(db, t, campuri, op) : uneste(campuri.map(c => db.filter(`${c} ${op} {:q}`, { q: t })));
}
/** Întâi ce începe cu textul scris, apoi ce are un cuvânt care începe cu el; restul rămâne în ordinea primită. */
export function ordoneaza<T>(l: readonly T[], q: string, text: (x: T) => string): T[] {
  const t = faraSemne(q).trim(), loc = (x: T) => { const v = faraSemne(text(x)); return v.startsWith(t) ? 0 : ` ${v}`.includes(` ${t}`) ? 1 : 2; }; return t ? l.map((x, i) => ({ x, i, k: loc(x) })).sort((a, b) => a.k - b.k || a.i - b.i).map(y => y.x) : [...l];
}
/** Aceeași regulă pentru listele deja încărcate; aici o literă găsește și al doilea nume: „p” → „Ana Popa”. */
export function seGaseste(text: string, q: string) { const t = faraSemne(q).trim(), v = faraSemne(text); return !t || ([...t].length < 2 ? v.split(/[\s\-_/.,(]+/).some(x => x.startsWith(t)) : v.includes(t)); }
/** Toți clienții care încep cu textul, apoi cei care îl conțin. */
export async function cautaClienti<T extends { id: string; nume: string }>(pb: PocketBase, q: string, signal?: AbortSignal): Promise<T[]> {
  const o = { sort: 'nume', requestKey: null, skipTotal: true, signal }, c = pb.collection('clienti'), scurt = [...q.trim()].length < 2;
  const [incep, contin] = await Promise.all([c.getList<T>(1, 300, { ...o, filter: filtruInceput(pb, q, ['nume']) }), scurt ? null : c.getList<T>(1, 30, { ...o, filter: filtruCautare(pb, q, ['nume']) })]);
  return [...incep.items, ...(contin?.items || []).filter(x => !incep.items.some(y => y.id === x.id))];
}
