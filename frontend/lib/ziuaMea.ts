import { DEPARTAMENTE, situatieLivrari, type Articol, type Departament, type Livrare, type StareCerere } from './comercial';
import { machineDay } from './machineCalendar';

/** „Ziua mea”: fiecare rol vede numai ce are de făcut, cu un singur loc de unde pleacă. Funcții pure, testate separat. */
export type Rand = { id: string; titlu: string; detaliu: string; href: string; ton?: 'red' | 'amber'; nota?: string };
export type Sectiune = { id: string; nume: string; randuri: Rand[]; gol: string; toate: string };
type Cerere = { id: string; numar: string; titlu: string; client: string; stare: StareCerere; agent: string; colaboratori?: string[]; urmarire_la?: string; deadline?: string };
type RandDep = { cerere: string; departament: Departament; stare: string; preluat_de?: string };
type Comanda = { id: string; numar?: string; ibee_id?: string; titlu: string; client: string; status: string; este_ferma?: boolean; termen_limita?: string; tip_deadline?: string; termen_solicitat?: string; planificare_resurse?: Record<string, { start?: string; end?: string; status?: string; progress?: number }> | null; tags_utilaje?: string[]; agent_vanzari_ref?: string };
type ArticolBt = Articol & { comanda: string; bt_stare?: string; etapa?: string };
type LivrareC = Livrare & { id: string; comanda: string; data?: string; adresa?: string };
type Sarcina = { id: string; titlu?: string; text?: string; done?: boolean; deadline?: string };
export type DateZi = { azi: string; eu: string; roluri: string[]; module: (zona: string) => boolean; departamente: string[]; agentiMei: string[]; cereri: Cerere[]; randuri: RandDep[]; comenzi: Comanda[]; articole: ArticolBt[]; livrari: LivrareC[]; sarcini: Sarcina[] };
export const SECTIUNI_ZI = {
  preluat: 'Cereri de preluat', preturi: 'Prețuri la care lucrez', raspunsuri: 'Cereri care mă așteaptă', reamintiri: 'De sunat clientul', bt: 'BT-uri de rezolvat', btclient: 'BT-uri la client', termene: 'Termene cerute', planificat: 'Comenzi de planificat', intarziate: 'Comenzi întârziate', lucru: 'Lucrările de azi', livrari: 'Livrări', gata: 'Gata de livrare', sarcini: 'Sarcinile mele',
} as const;
export type IdSectiune = keyof typeof SECTIUNI_ZI;
const zi = (v?: string) => (v || '').slice(0, 10), incheiat = ['livrat', 'anulata'];
const scurt = (v: string) => { const [, l, z] = zi(v).split('-'); return `${Number(z)} ${['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'][Number(l) - 1]}`; };
const zileIntre = (a: string, b: string) => Math.round((Date.parse(zi(b)) - Date.parse(zi(a))) / 864e5);
const cateZile = (n: number) => n === 1 ? '1 zi' : `${n} zile`;

export function sectiuniZi(d: DateZi): Sectiune[] {
  const are = (...r: string[]) => r.some(x => d.roluri.includes(x)), admin = d.roluri.includes('admin'), alMeu = (Object.keys(DEPARTAMENTE) as Departament[]).filter(x => d.roluri.includes(x));
  const cereri = new Map(d.cereri.map(c => [c.id, c])), comenzi = new Map(d.comenzi.map(c => [c.id, c])), cod = (c: Comanda) => c.ibee_id || c.numar || '', deschisa = (c?: Cerere): c is Cerere => !!c && !['acceptata', 'refuzata', 'anulata', 'oferta_trimisa'].includes(c.stare);
  const rCerere = (c: Cerere, x: Partial<Rand> = {}): Rand => ({ id: c.id, titlu: c.titlu, detaliu: `${c.client} · ${c.numar}`, href: `/cereri/${c.id}`, ...x }), rCom = (c: Comanda, x: Partial<Rand> = {}): Rand => ({ id: c.id, titlu: c.titlu, detaliu: [c.client, cod(c)].filter(Boolean).join(' · '), href: `/comenzi/${c.id}`, ...x });
  const active = d.comenzi.filter(c => !incheiat.includes(c.status)), aleMele = (c: Cerere) => c.agent === d.eu || !!c.colaboratori?.includes(d.eu), agentMeu = (c?: Comanda) => !!c && (!!c.agent_vanzari_ref && d.agentiMei.includes(c.agent_vanzari_ref));
  const out: Sectiune[] = [], pune = (id: IdSectiune, vede: boolean, randuri: () => Rand[], gol: string, toate: string) => { if (vede) out.push({ id, nume: SECTIUNI_ZI[id], randuri: randuri(), gol, toate }); };
  const cer = d.module('cereri');
  pune('preluat', cer && alMeu.length > 0, () => d.randuri.filter(r => alMeu.includes(r.departament) && r.stare === 'nou' && deschisa(cereri.get(r.cerere))).map(r => rCerere(cereri.get(r.cerere)!, { id: r.cerere + r.departament, nota: DEPARTAMENTE[r.departament] })), 'Nicio cerere nouă.', '/cereri');
  pune('raspunsuri', cer && are('vanzari'), () => d.cereri.filter(c => aleMele(c) && ['feedback', 'completata'].includes(c.stare)).map(c => rCerere(c, c.stare === 'feedback' ? { nota: 'Întrebare', ton: 'amber' } : { nota: 'Prețuri gata' })), 'Nu ai cereri care așteaptă un răspuns.', '/cereri');
  pune('reamintiri', cer && are('vanzari'), () => d.cereri.filter(c => aleMele(c) && c.stare === 'oferta_trimisa' && !!c.urmarire_la && zi(c.urmarire_la) <= d.azi).map(c => rCerere(c, { nota: scurt(c.urmarire_la!), ton: 'amber' })), 'Nicio ofertă de urmărit azi.', '/cereri');
  pune('preturi', cer && alMeu.length > 0, () => d.randuri.filter(r => r.preluat_de === d.eu && ['preluat', 'intrebare'].includes(r.stare) && deschisa(cereri.get(r.cerere))).map(r => rCerere(cereri.get(r.cerere)!, { id: r.cerere + r.departament, nota: r.stare === 'intrebare' ? 'Aștept răspuns' : undefined })), 'Nu ai prețuri în lucru.', '/cereri');
  pune('termene', are('productie') || admin, () => active.filter(c => !!c.termen_solicitat).map(c => rCom(c, { nota: scurt(c.termen_solicitat!), ton: 'amber' })), 'Niciun termen de decis.', '/comenzi');
  pune('planificat', are('productie') || admin, () => active.filter(c => c.este_ferma && !c.termen_solicitat && ['noua', 'in_lucru'].includes(c.status) && !Object.values(c.planificare_resurse || {}).some(p => p?.start)).map(c => rCom(c, { nota: c.termen_limita ? scurt(c.termen_limita) : 'Fără termen' })), 'Toate comenzile ferme sunt în calendar.', '/calendar');
  pune('intarziate', are('productie', 'vanzari') || admin, () => active.filter(c => c.este_ferma && !!c.termen_limita && c.tip_deadline !== 'tbd' && zi(c.termen_limita) < d.azi && (are('productie') || admin || agentMeu(c))).sort((a, b) => zi(a.termen_limita).localeCompare(zi(b.termen_limita))).map(c => rCom(c, { nota: cateZile(zileIntre(c.termen_limita!, d.azi)), ton: 'red' })), 'Nicio întârziere.', '/comenzi');
  const btDe = (stari: string[], x: (a: ArticolBt) => Partial<Rand>) => d.articole.filter(a => !a.exclus && a.bt_necesar && stari.includes(a.bt_stare || '') && comenzi.has(a.comanda) && !incheiat.includes(comenzi.get(a.comanda)!.status)).map(a => { const c = comenzi.get(a.comanda)!; return { id: a.id, titlu: a.nume, detaliu: `${c.client} · ${c.titlu}`, href: `/comenzi/${c.id}?sectiune=articole`, ...x(a) }; });
  pune('bt', are('dtp'), () => btDe(['respins', 'de_trimis'], a => a.bt_stare === 'respins' ? { nota: 'Modificări', ton: 'red' } : { nota: 'De trimis' }).sort((a, b) => Number(b.ton === 'red') - Number(a.ton === 'red')), 'Toate BT-urile sunt trimise.', '/comenzi');
  pune('btclient', are('vanzari'), () => btDe(['trimis'], () => ({})).filter(r => agentMeu(comenzi.get(r.href.split('/')[2].split('?')[0]))), 'Niciun BT nu așteaptă clientul.', '/comenzi');
  pune('lucru', are('operator', 'productie_hala'), () => active.flatMap(c => Object.entries(c.planificare_resurse || {}).filter(([k, p]) => p?.start && p.status !== 'finished' && machineDay(p.start) <= d.azi && (!d.departamente.length || d.departamente.some(n => k === n || k.startsWith(`${n}_`)))).map(([k, p]) => { const n = k.split('__')[0], vechi = machineDay(p.end || p.start) < d.azi; return rCom(c, { id: c.id + k, href: `/operator?utilaj=${encodeURIComponent(n)}`, nota: vechi ? 'Restantă' : p.status === 'running' ? `În lucru ${p.progress || 0}%` : n, ton: vechi ? 'red' : undefined }); })), 'Nimic planificat pentru azi.', '/operator');
  pune('livrari', d.module('livrari') && (admin || are('productie', 'productie_hala', 'vanzari', 'aprovizionare')), () => d.livrari.filter(l => l.stare === 'planificata' && comenzi.has(l.comanda) && zi(l.data) <= d.azi).map(l => rCom(comenzi.get(l.comanda)!, { id: l.id, href: `/comenzi/${l.comanda}?sectiune=articole`, nota: zi(l.data) < d.azi ? `Din ${scurt(l.data!)}` : 'Azi', ton: zi(l.data) < d.azi ? 'red' : undefined })), 'Nicio livrare planificată azi.', '/livrari');
  pune('gata', d.module('livrari') && (admin || are('productie', 'productie_hala')), () => { const pe = new Map<string, ArticolBt[]>(); for (const a of d.articole) pe.set(a.comanda, [...(pe.get(a.comanda) || []), a]); return active.filter(c => { const a = (pe.get(c.id) || []).filter(x => !x.exclus); return a.length > 0 && a.every(x => x.etapa === 'gata') && situatieLivrari(a, d.livrari.filter(l => l.comanda === c.id)).some(x => x.disponibil > 0); }).map(c => rCom(c, { href: `/comenzi/${c.id}?sectiune=articole` })); }, 'Nicio comandă nu așteaptă livrarea.', '/livrari');
  pune('sarcini', true, () => d.sarcini.filter(s => !s.done).sort((a, b) => (zi(a.deadline) || '9').localeCompare(zi(b.deadline) || '9')).map(s => ({ id: s.id, titlu: s.titlu || s.text || 'Sarcină', detaliu: '', href: '/personal-tasks', nota: s.deadline ? scurt(s.deadline) : undefined, ton: s.deadline && zi(s.deadline) < d.azi ? 'red' as const : undefined })), 'Nu ai sarcini personale.', '/personal-tasks');
  return out;
}
export type PreferinteZi = { ordine: string[]; ascunse: string[] };
export function preferinteZi(v: unknown): PreferinteZi {
  const x = (v && typeof v === 'object' ? (v as { zi?: { ordine?: unknown; ascunse?: unknown } }).zi : null) || {}, l = (y: unknown) => Array.isArray(y) ? [...new Set(y.filter((z): z is string => typeof z === 'string' && Object.hasOwn(SECTIUNI_ZI, z)))] : [];
  return { ordine: l(x.ordine), ascunse: l(x.ascunse) };
}
export const ordoneaza = (s: Sectiune[], p: PreferinteZi) => [...s].sort((a, b) => { const i = p.ordine.indexOf(a.id), j = p.ordine.indexOf(b.id); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
