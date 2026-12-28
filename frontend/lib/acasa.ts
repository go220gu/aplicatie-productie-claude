import { bani, converteste, type Moneda, type StareCerere } from './comercial';
import { machineDay } from './machineCalendar';
import { SECTIUNI_ZI, type IdSectiune } from './ziuaMea';

/** Pagina Acasă: ce widgeturi există, cui i se potrivesc și calculele lor. Funcții pure, testate separat. */
export type Culoare = 'indigo' | 'emerald' | 'orange' | 'teal' | 'violet' | 'sky' | 'amber' | 'rose' | 'slate';
export const GRAFICE = {
  target: { nume: 'Ținta mea', culoare: 'emerald', roluri: ['vanzari', 'productie'] }, evolutie: { nume: 'Evoluția vânzărilor', culoare: 'emerald', roluri: ['vanzari', 'productie'] },
  clienti: { nume: 'Clienții mei', culoare: 'emerald', roluri: ['vanzari', 'productie'] }, conversie: { nume: 'De la cerere la comandă', culoare: 'indigo', roluri: ['vanzari', 'productie'] },
  statusuri: { nume: 'Comenzi pe statusuri', culoare: 'indigo', roluri: ['vanzari', 'productie'] }, termene7: { nume: 'Termene în următoarele 7 zile', culoare: 'orange', roluri: ['vanzari', 'productie', 'dtp', 'proiectare', 'aprovizionare'] },
  incarcare: { nume: 'Încărcarea departamentelor', culoare: 'orange', roluri: ['productie'] }, curs: { nume: 'Curs euro', culoare: 'amber', roluri: ['vanzari', 'productie', 'aprovizionare', 'proiectare', 'dtp'] },
} as const;
export type IdGrafic = keyof typeof GRAFICE;
export type IdWidget = IdGrafic | IdSectiune;
export const CULOARE_LISTA: Record<IdSectiune, Culoare> = { preluat: 'indigo', preturi: 'indigo', raspunsuri: 'indigo', reamintiri: 'sky', bt: 'violet', btclient: 'violet', termene: 'orange', planificat: 'orange', intarziate: 'rose', lucru: 'orange', livrari: 'teal', gata: 'teal', sarcini: 'slate' };
export const TOATE_WIDGETURILE = [...Object.keys(GRAFICE), ...Object.keys(SECTIUNI_ZI)] as IdWidget[];
export const numeWidget = (id: IdWidget) => id in GRAFICE ? GRAFICE[id as IdGrafic].nume : SECTIUNI_ZI[id as IdSectiune];
/** Administratorul pornește cu imaginea firmei; restul widgeturilor, ale tuturor rolurilor, le adaugă din Personalizează. */
const ADMIN: IdWidget[] = ['target', 'evolutie', 'statusuri', 'curs', 'termene7', 'incarcare', 'termene', 'planificat', 'intarziate', 'livrari', 'gata', 'sarcini'];
export function widgeturiImplicite(roluri: readonly string[]): IdWidget[] {
  const din = (Object.keys(GRAFICE) as IdGrafic[]).filter(id => (GRAFICE[id].roluri as readonly string[]).some(r => roluri.includes(r)));
  return roluri.includes('admin') ? [...new Set([...ADMIN, ...din])] : din;
}
export type Target = { suma: number; moneda: Moneda; masura: 'livrate' | 'ferme' };
export type PreferinteAcasa = { ordine: string[]; ascunse: string[]; adaugate: string[]; target: Target };
export function preferinteAcasa(v: unknown): PreferinteAcasa {
  const o = (v && typeof v === 'object' ? v : {}) as { zi?: Record<string, unknown>; target?: Record<string, unknown> }, z = o.zi || {}, t = o.target || {};
  const l = (x: unknown) => Array.isArray(x) ? [...new Set(x.filter((y): y is string => typeof y === 'string' && (TOATE_WIDGETURILE as string[]).includes(y)))] : [];
  return { ordine: l(z.ordine), ascunse: l(z.ascunse), adaugate: l(z.adaugate), target: { suma: Number(t.suma) > 0 ? Number(t.suma) : 0, moneda: t.moneda === 'EUR' ? 'EUR' : 'RON', masura: t.masura === 'ferme' ? 'ferme' : 'livrate' } };
}
export const inOrdine = <T extends string>(ids: readonly T[], ordine: readonly string[]): T[] => ids.map((id, i) => [id, ordine.indexOf(id), i] as const).sort((a, b) => (a[1] < 0 ? 99 : a[1]) - (b[1] < 0 ? 99 : b[1]) || a[2] - b[2]).map(x => x[0]);

export type ComandaBani = { id: string; client: string; client_ref?: string; status: string; valoare_totala?: number; moneda_valoare_totala?: string; curs_la_data_comenzii?: number; created: string; livrata_la?: string; agent_vanzari_ref?: string; cerere_ref?: string; data_start?: string };
/** Livrată = momentul în care se facturează; fermă = momentul în care clientul a comandat. */
export const dataMasurata = (c: ComandaBani, masura: Target['masura']) => (masura === 'livrate' ? c.livrata_la || '' : c.cerere_ref && c.data_start || c.created).replace(' ', 'T');
export function sumaIn(c: ComandaBani, moneda: Moneda, curs: number): number | null {
  const v = Number(c.valoare_totala) || 0; if (!v) return 0;
  try { return converteste(v, c.moneda_valoare_totala || 'EUR', moneda, Number(c.curs_la_data_comenzii) || curs); } catch { return null; }
}
export function total(l: readonly ComandaBani[], moneda: Moneda, curs: number) { let suma = 0, fara = 0; for (const c of l) { const s = sumaIn(c, moneda, curs); if (s === null) fara++; else suma += s; } return { suma: bani(suma), fara }; }
export const PERIOADE = { luna: 'Luna aceasta', trimestru: 'Trimestrul acesta', an: 'Anul acesta' } as const;
export type Perioada = keyof typeof PERIOADE;
export const inceput = (p: Perioada, azi: string) => { const [a, l] = azi.split('-').map(Number); return p === 'an' ? `${a}-01-01` : `${a}-${String(p === 'luna' ? l : Math.floor((l - 1) / 3) * 3 + 1).padStart(2, '0')}-01`; };
const ziLocala = (v: string) => v ? new Date(v).toLocaleDateString('sv-SE') : '';
export const inPerioada = (l: readonly ComandaBani[], masura: Target['masura'], dela: string, pana = '9999') => l.filter(c => { const z = ziLocala(dataMasurata(c, masura)); return !!z && z >= dela && z < pana; });
export function luniInapoi(azi: string, n: number) { const [a, l] = azi.split('-').map(Number); return Array.from({ length: n }, (_, i) => { const d = new Date(a, l - n + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }); }
export const evolutie = (l: readonly ComandaBani[], masura: Target['masura'], azi: string, moneda: Moneda, curs: number, n = 6) => luniInapoi(azi, n).map(luna => ({ luna, ...total(l.filter(c => ziLocala(dataMasurata(c, masura)).startsWith(luna)), moneda, curs) }));
export function clienti(l: readonly ComandaBani[], moneda: Moneda, curs: number) {
  const m = new Map<string, { nume: string; suma: number; comenzi: number }>();
  for (const c of l) { const k = c.client_ref || c.client.trim().toLowerCase(), x = m.get(k) || { nume: c.client, suma: 0, comenzi: 0 }; x.suma = bani(x.suma + (sumaIn(c, moneda, curs) || 0)); x.comenzi++; m.set(k, x); }
  return [...m.values()].sort((a, b) => b.suma - a.suma || b.comenzi - a.comenzi);
}
/** Ritmul lunii: cât ar trebui să fie realizat până azi, dacă munca se împarte egal pe zile. */
export function ritm(suma: number, tinta: number, azi: string) { const [a, l, z] = azi.split('-').map(Number), zile = new Date(a, l, 0).getDate(); return { procent: tinta > 0 ? suma / tinta * 100 : 0, asteptat: z / zile * 100, zileRamase: zile - z, ramas: bani(Math.max(0, tinta - suma)) }; }
export function conversie(cereri: readonly { stare: StareCerere }[]) { const n = (...s: StareCerere[]) => cereri.filter(c => s.includes(c.stare)).length, acceptate = n('acceptata'), pierdute = n('refuzata', 'anulata'), oferte = n('oferta_trimisa') + acceptate + n('refuzata'); return { cereri: cereri.length, oferte, acceptate, pierdute, rata: acceptate + pierdute > 0 ? Math.round(acceptate / (acceptate + pierdute) * 100) : null }; }
type Plan = Record<string, { start?: string; end?: string; status?: string }> | null | undefined;
const adaugaZile = (z: string, n: number) => { const d = new Date(`${z}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
export function incarcare(comenzi: readonly { planificare_resurse?: Plan }[], azi: string, zile = 7) {
  const m = new Map<string, number>(), pana = adaugaZile(azi, zile - 1);
  for (const c of comenzi) for (const [k, p] of Object.entries(c.planificare_resurse || {})) if (p?.start && p.status !== 'finished' && machineDay(p.start) <= pana && machineDay(p.end || p.start) >= azi) { const n = k.split('__')[0]; m.set(n, (m.get(n) || 0) + 1); }
  return [...m].map(([nume, lucrari]) => ({ nume, lucrari })).sort((a, b) => b.lucrari - a.lucrari || a.nume.localeCompare(b.nume, 'ro'));
}
export const termene = (comenzi: readonly { termen_limita?: string; tip_deadline?: string; este_ferma?: boolean }[], azi: string) => Array.from({ length: 7 }, (_, i) => { const zi = adaugaZile(azi, i); return { zi, comenzi: comenzi.filter(c => c.este_ferma && c.tip_deadline !== 'tbd' && (c.termen_limita || '').slice(0, 10) === zi).length }; });
