import { NOTICE_SLUGS } from './notificationEvents';
import { CENTER_EVENTS, CONDITION_FIELDS, RECIPIENT_GROUPS, ROLURI_REGULA, type CenterRule, type Condition } from './notificationCenter';
import { STARI_CERERE } from './comercial';
import { SECTIUNI_ZI } from './ziuaMea';
import { inEngleza, tr } from './limba/motor';

export type NumeReguli = { users: { id: string; name: string }[]; departments: { id: string; name: string }[]; statuses: { slug: string; nume: string }[]; priorities: { slug: string; nume: string }[] };
export const ZILE = ['Dum', 'Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm'] as const;
export const APROVIZIONARE = { nepornit: 'Nepornită', oprit: 'Oprită', in_curs: 'În curs', terminat: 'Terminată' };
const OP = { eq: 'este', neq: 'nu este', contains: 'conține', lte: 'cel mult', gte: 'cel puțin' };
/** Valorile din care se alege o condiție; gol înseamnă că se scrie. */
export function valoriConditie(field: Condition['field'], n: NumeReguli): [string, string][] {
  if (field === 'status') return n.statuses.map(s => [s.slug, s.nume]);
  if (field === 'prioritate') return n.priorities.map(s => [s.slug, s.nume]);
  if (field === 'aprovizionare') return Object.entries(APROVIZIONARE);
  if (field === 'stare_cerere') return Object.entries(STARI_CERERE).map(([k, v]) => [k, v.nume]);
  if (field === 'problema') return [['da', 'Da'], ['nu', 'Nu']];
  if (field === 'utilaj') return n.departments.map(d => [d.name, d.name]);
  return [];
}
export const operatori = (field: Condition['field']): Condition['op'][] => field === 'deadline_days' || field === 'progres' ? ['eq', 'lte', 'gte'] : field === 'client' ? ['eq', 'neq', 'contains'] : field === 'utilaj' ? ['contains', 'eq'] : ['eq', 'neq'];
export const numeOperator = (op: Condition['op']) => OP[op];
export function zileRegula(z: number[]) { const s = [...z].sort().join(); return s === '1,2,3,4,5' ? tr('de luni până vineri') : z.length === 7 ? tr('în fiecare zi') : [1, 2, 3, 4, 5, 6, 0].filter(d => z.includes(d)).map(d => tr(ZILE[d])).join(', '); }
export function destinatari(r: CenterRule, n: NumeReguli): string {
  if (r.event === 'sistem_existent') return tr('cei pe care îi privește');
  const natural = Object.hasOwn(NOTICE_SLUGS, r.event) ? NOTICE_SLUGS[r.event as keyof typeof NOTICE_SLUGS].natural : '';
  return [...r.recipients.map(g => g === 'firesc' ? natural : RECIPIENT_GROUPS[g as keyof typeof RECIPIENT_GROUPS]), ...(r.roles || []).map(x => ROLURI_REGULA[x as keyof typeof ROLURI_REGULA] || x), ...(r.departments || []).map(id => n.departments.find(d => d.id === id)?.name || 'departament șters'), ...r.users.map(id => n.users.find(u => u.id === id)?.name || 'coleg șters')].filter(Boolean).map(tr).join(', ');
}
/** Regula spusă într-o propoziție, ca să nu fie nevoie de deschis editorul. */
export function descrieRegula(r: CenterRule, n: NumeReguli): string {
  const [DACA, SI, SAU, DUPA, CATRE] = inEngleza() ? ['if', 'and', 'or', 'after', 'to'] : ['dacă', 'și', 'sau', 'după', 'către'];
  const cand = r.event === 'rezumat' ? `${r.time}, ${zileRegula(r.weekdays)}` : r.event === 'programat' ? `${r.time}, ${zileRegula(r.weekdays)}, ${tr('comenzile')}` : tr(CENTER_EVENTS[r.event].label);
  const daca = r.conditions.map(c => `${tr(CONDITION_FIELDS[c.field]).toLowerCase()} ${tr(OP[c.op])} ${tr(valoriConditie(c.field, n).find(v => v[0] === c.value)?.[1] || c.value)}`).join(r.match === 'all' ? ` ${SI} ` : ` ${SAU} `);
  const liste = r.event === 'rezumat' && (r.lists || []).length > 1 ? `: ${r.lists!.map(l => tr(SECTIUNI_ZI[l as keyof typeof SECTIUNI_ZI])).join(', ')}` : '';
  if (r.id.startsWith('std') && r.event !== 'rezumat' && r.event !== 'programat' && !daca && !r.delayMinutes) return `${inEngleza() ? 'To' : 'Către'} ${destinatari(r, n)}`;
  return `${cand}${liste}${daca ? `, ${DACA} ${daca}` : ''}${r.delayMinutes ? `, ${DUPA} ${r.delayMinutes} min` : ''} → ${CATRE} ${destinatari(r, n)}`;
}
