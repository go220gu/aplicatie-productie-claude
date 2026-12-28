import { bani, converteste, type Moneda, type StareCerere } from './comercial';
import { machineDay } from './machineCalendar';
import { SECTIUNI_ZI, type IdSectiune } from './ziuaMea';

/** Pagina Acasă: ce widgeturi există, cui i se potrivesc și calculele lor. Funcții pure, testate separat. */
export type Culoare = 'indigo' | 'emerald' | 'orange' | 'teal' | 'violet' | 'sky' | 'amber' | 'rose' | 'slate';
export const GRAFICE = {
  target: { nume: 'Ținta lunii', culoare: 'emerald', roluri: ['vanzari', 'productie'] }, evolutie: { nume: 'Vânzări pe luni', culoare: 'emerald', roluri: ['vanzari', 'productie'] },
  clientiFirma: { nume: 'Clienții firmei', culoare: 'emerald', roluri: ['productie'] }, clientiMei: { nume: 'Clienții mei', culoare: 'emerald', roluri: ['vanzari'] },
  conversie: { nume: 'De la cerere la comandă', culoare: 'indigo', roluri: ['vanzari', 'productie'] }, statusuri: { nume: 'Comenzi deschise, pe statusuri', culoare: 'indigo', roluri: ['vanzari', 'productie'] },
  termene7: { nume: 'Termene de livrare apropiate', culoare: 'orange', roluri: ['vanzari', 'productie', 'dtp', 'proiectare', 'aprovizionare'] },
  incarcare: { nume: 'Lucrări planificate pe departamente', culoare: 'orange', roluri: ['productie'] }, curs: { nume: 'Curs euro', culoare: 'amber', roluri: ['vanzari', 'productie', 'aprovizionare', 'proiectare', 'dtp'] },
} as const;
export type IdGrafic = keyof typeof GRAFICE;
export type IdWidget = IdGrafic | IdSectiune;
export const CULOARE_LISTA: Record<IdSectiune, Culoare> = { preluat: 'indigo', preturi: 'indigo', raspunsuri: 'indigo', reamintiri: 'sky', bt: 'violet', btclient: 'violet', termene: 'orange', planificat: 'orange', intarziate: 'rose', lucru: 'orange', cereripret: 'indigo', aprovizionare: 'amber', materiale: 'amber', stoc: 'rose', postcalcul: 'emerald', livrari: 'teal', gata: 'teal', sarcini: 'slate' };
export const TOATE_WIDGETURILE = [...Object.keys(GRAFICE), ...Object.keys(SECTIUNI_ZI)] as IdWidget[];
/** Administratorul pornește cu imaginea firmei; restul widgeturilor, ale tuturor rolurilor, le adaugă din Personalizează. */
const ADMIN: IdWidget[] = ['target', 'evolutie', 'clientiFirma', 'statusuri', 'curs', 'termene7', 'incarcare', 'termene', 'planificat', 'intarziate', 'livrari', 'gata', 'sarcini'];
export function widgeturiImplicite(roluri: readonly string[]): IdWidget[] {
  const din = (Object.keys(GRAFICE) as IdGrafic[]).filter(id => (GRAFICE[id].roluri as readonly string[]).some(r => roluri.includes(r)));
  return roluri.includes('admin') ? [...new Set([...ADMIN, ...din])] : din;
}
export type Target = { suma: number; moneda: Moneda; masura: 'livrate' | 'ferme' };

/** Ce se poate alege la fiecare widget. Prima variantă din `implicit` se folosește până când utilizatorul alege altceva. */
type Camp = { cheie: string; nume: string; variante: readonly (readonly [string, string])[]; implicit: string; firma?: boolean };
const MASURA = { cheie: 'masura', nume: 'Ce se numără', variante: [['livrate', 'Comenzi livrate'], ['ferme', 'Comenzi ferme noi']], implicit: 'livrate' } as const satisfies Camp;
const MONEDA = { cheie: 'moneda', nume: 'Moneda', variante: [['RON', 'lei'], ['EUR', 'euro']], implicit: 'RON' } as const satisfies Camp;
const CUI = { cheie: 'cui', nume: 'Ale cui', variante: [['firma', 'Toată firma'], ['mele', 'Numai ale mele']], implicit: 'firma', firma: true } as const satisfies Camp;
const PERIOADA = { cheie: 'perioada', nume: 'Perioada', variante: [['luna', 'Luna aceasta'], ['trimestru', 'Trimestrul acesta'], ['an', 'Anul acesta']], implicit: 'luna' } as const satisfies Camp;
const ZILE = { cheie: 'zile', nume: 'Perioada', variante: [['7', '7 zile'], ['14', '14 zile'], ['30', '30 de zile']], implicit: '7' } as const satisfies Camp;
const RANDURI = { cheie: 'randuri', nume: 'Câte rânduri se văd', variante: [['3', '3'], ['5', '5'], ['10', '10'], ['20', '20']], implicit: '5' } as const satisfies Camp;
const INAINTE = { cheie: 'inainte', nume: 'Până când', variante: [['0', 'Azi'], ['3', 'Încă 3 zile'], ['7', 'Încă 7 zile']], implicit: '0' } as const satisfies Camp;
const CAMPURI: Partial<Record<IdWidget, readonly Camp[]>> = {
  evolutie: [{ cheie: 'luni', nume: 'Perioada', variante: [['3', '3 luni'], ['6', '6 luni'], ['12', '12 luni']], implicit: '6' }, MASURA, MONEDA, CUI],
  clientiFirma: [PERIOADA, MASURA, MONEDA, RANDURI], clientiMei: [PERIOADA, MASURA, MONEDA, RANDURI],
  conversie: [{ cheie: 'interval', nume: 'Perioada', variante: [['30', '30 de zile'], ['90', '90 de zile'], ['180', '6 luni'], ['365', '12 luni']], implicit: '90' }, CUI],
  statusuri: [{ cheie: 'fel', nume: 'Ce comenzi', variante: [['toate', 'Toate'], ['ferme', 'Numai ferme']], implicit: 'toate' }, CUI], termene7: [ZILE, CUI], incarcare: [ZILE],
  livrari: [INAINTE, RANDURI], lucru: [INAINTE, RANDURI], reamintiri: [INAINTE, RANDURI],
};
export const campuriWidget = (id: IdWidget, firma: boolean): readonly Camp[] => id === 'target' || id === 'curs' ? [] : (CAMPURI[id] || [RANDURI] as readonly Camp[]).filter(c => firma || !c.firma);
export type OptiuniWidget = Record<string, string>;
export type PreferinteAcasa = { ordine: string[]; ascunse: string[]; adaugate: string[]; target: Target; widgeturi: Partial<Record<IdWidget, OptiuniWidget>> };
/** Alegerile utilizatorului peste valorile implicite; o valoare necunoscută se ignoră. Vânzările și clienții pornesc cu moneda și măsura țintei. */
export function optiuniWidget(id: IdWidget, pref: Pick<PreferinteAcasa, 'target' | 'widgeturi'>): OptiuniWidget {
  const ales = pref.widgeturi[id] || {}, tinta: OptiuniWidget = { masura: pref.target.masura, moneda: pref.target.moneda };
  return Object.fromEntries((id === 'target' || id === 'curs' ? [] : CAMPURI[id] || [RANDURI]).map(c => [c.cheie, c.variante.some(v => v[0] === ales[c.cheie]) ? ales[c.cheie] : tinta[c.cheie] || c.implicit]));
}
/** Titlul spune exact ce arată widgetul, cu opțiunile alese. */
export function numeWidget(id: IdWidget, firma = false, o: OptiuniWidget = {}): string {
  const mele = !firma || o.cui === 'mele';
  if (id === 'target') return firma ? 'Ținta firmei, luna aceasta' : 'Ținta mea, luna aceasta'; if (id === 'evolutie') return mele ? 'Vânzările mele pe luni' : 'Vânzările firmei pe luni';
  if (id === 'termene7' && o.zile) return `Termene în următoarele ${ZILE.variante.find(v => v[0] === o.zile)?.[1]}`; if (id === 'incarcare' && o.zile) return `Lucrări pe departamente, ${ZILE.variante.find(v => v[0] === o.zile)?.[1]}`;
  if (id === 'livrari' && o.inainte) return o.inainte === '0' ? 'Livrări de azi și restante' : `Livrări, până în ${o.inainte} zile`; if (id === 'lucru' && o.inainte) return o.inainte === '0' ? 'Lucrări de azi și restante' : `Lucrări, până în ${o.inainte} zile`;
  return id in GRAFICE ? GRAFICE[id as IdGrafic].nume : SECTIUNI_ZI[id as IdSectiune];
}
export function preferinteAcasa(v: unknown): PreferinteAcasa {
  const o = (v && typeof v === 'object' ? v : {}) as { zi?: Record<string, unknown>; target?: Record<string, unknown>; widgeturi?: Record<string, unknown> }, z = o.zi || {}, t = o.target || {};
  // Înainte de 1.7 exista un singur widget de clienți.
  const l = (x: unknown) => Array.isArray(x) ? [...new Set(x.flatMap(y => y === 'clienti' ? ['clientiFirma', 'clientiMei'] : [y]).filter((y): y is string => typeof y === 'string' && (TOATE_WIDGETURILE as string[]).includes(y)))] : [];
  const w = Object.fromEntries(Object.entries(o.widgeturi && typeof o.widgeturi === 'object' ? o.widgeturi : {}).filter(([k, x]) => (TOATE_WIDGETURILE as string[]).includes(k) && !!x && typeof x === 'object')) as PreferinteAcasa['widgeturi'];
  return { ordine: l(z.ordine), ascunse: l(z.ascunse), adaugate: l(z.adaugate), target: { suma: Number(t.suma) > 0 ? Number(t.suma) : 0, moneda: t.moneda === 'EUR' ? 'EUR' : 'RON', masura: t.masura === 'ferme' ? 'ferme' : 'livrate' }, widgeturi: w };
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
  for (const c of l) { const k = cheieClient(c), x = m.get(k) || { nume: c.client, suma: 0, comenzi: 0 }; x.suma = bani(x.suma + (sumaIn(c, moneda, curs) || 0)); x.comenzi++; m.set(k, x); }
  return [...m.values()].sort((a, b) => b.suma - a.suma || b.comenzi - a.comenzi);
}
const cheieClient = (c: { client_ref?: string; client?: string }) => c.client_ref || (c.client || '').trim().toLowerCase();
/** Clienții unui utilizator: cei la care este trecut ca agent; dacă nu este trecut nimeni, agentul cu cele mai multe comenzi din istoric (la egalitate, cel mai recent). Fără agent și fără istoric, clientul se ignoră. */
export function clientiiAgentului(fise: readonly { id: string; nume?: string; agent?: string }[], istoric: readonly { client_ref?: string; client?: string; agent_vanzari_ref?: string; created?: string }[], agenti: readonly string[]) {
  const dupaNume = new Map(fise.map(f => [(f.nume || '').trim().toLowerCase(), f.id])), ales = new Map(fise.filter(f => f.agent).map(f => [f.id, f.agent!])), numar = new Map<string, Map<string, { n: number; ultima: string }>>();
  const cheie = (c: { client_ref?: string; client?: string }) => c.client_ref || dupaNume.get(cheieClient(c)) || cheieClient(c);
  for (const c of istoric) { const k = cheie(c); if (!k || !c.agent_vanzari_ref || ales.has(k)) continue; const m = numar.get(k) || new Map(), x = m.get(c.agent_vanzari_ref) || { n: 0, ultima: '' }; x.n++; if ((c.created || '') > x.ultima) x.ultima = c.created || ''; m.set(c.agent_vanzari_ref, x); numar.set(k, m); }
  for (const [k, m] of numar) ales.set(k, [...m].sort((a, b) => b[1].n - a[1].n || b[1].ultima.localeCompare(a[1].ultima))[0][0]);
  return (c: { client_ref?: string; client?: string }) => { const a = ales.get(cheie(c)); return !!a && agenti.includes(a); };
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
export type ComandaTermen = { id: string; titlu: string; client: string; numar?: string; ibee_id?: string; termen_limita?: string; tip_deadline?: string; este_ferma?: boolean };
export const termene = <T extends Omit<ComandaTermen, 'id' | 'titlu' | 'client'>>(comenzi: readonly T[], azi: string, zile = 7) => Array.from({ length: zile }, (_, i) => { const zi = adaugaZile(azi, i); return { zi, comenzi: comenzi.filter(c => c.este_ferma && c.tip_deadline !== 'tbd' && (c.termen_limita || '').slice(0, 10) === zi) }; });
