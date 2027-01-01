import { LINISTE_IMPLICITA, LISTE_REZUMAT, type CenterRule, type CenterSettings, type Condition } from './notificationCenter';

/** Regulile cu care pornește aplicația. Identificatorii sunt stabili: o versiune nouă adaugă numai regulile pe care firma nu le-a văzut încă. */
export const ZONE_NOTIFICARI = {
  cereri: 'Cereri și oferte', comenzi: 'Comenzi și termene', bt: 'BT-uri', productie: 'Producție', aprovizionare: 'Aprovizionare și stoc', livrari: 'Livrări', personal: 'Discuții și personale',
} as const;
export type ZonaNotificari = keyof typeof ZONE_NOTIFICARI;
export type SetNotificari = 'recomandat' | 'esential' | 'toate';
type Implicita = { cheie: string; zona: ZonaNotificari; esential?: true; oprita?: true } & Partial<Omit<CenterRule, 'id' | 'enabled'>> & Pick<CenterRule, 'name' | 'event'>;
const VALORI: Omit<CenterRule, 'id' | 'name' | 'event' | 'enabled'> = { title: '', text: '{mesaj}', sound: true, push: false, recipients: [], users: [], includeActor: false, match: 'all', conditions: [], time: '08:00', weekdays: [1, 2, 3, 4, 5], delayMinutes: 0, roles: [], departments: [], lists: [], urgent: false, email: false };
const daca = (field: Condition['field'], value: string, op: Condition['op'] = 'eq'): Condition[] => [{ field, op, value }];
const anunt = (cheie: string, zona: ZonaNotificari, event: CenterRule['event'], name: string, title: string, x: Partial<Implicita> = {}): Implicita => ({ cheie, zona, event, name, title, recipients: ['firesc'], ...x });
const comanda = (cheie: string, zona: ZonaNotificari, event: CenterRule['event'], name: string, title: string, text: string, recipients: string[], x: Partial<Implicita> = {}): Implicita => ({ cheie, zona, event, name, title, text, recipients, ...x });
const lista = (cheie: string, zona: ZonaNotificari, id: typeof LISTE_REZUMAT[number], name: string, time: string, roles: string[], x: Partial<Implicita> = {}): Implicita => ({ cheie, zona, event: 'rezumat', name, title: `${name}: {total}`, text: '{rezumat}', time, roles, lists: [id], sound: false, ...x });

const LISTA: Implicita[] = [
  anunt('cererenoua', 'cereri', 'cerere_noua', 'Cerere nouă pentru departament', 'Cerere nouă {numar}', { push: true, esential: true }),
  anunt('cererenepreluata', 'cereri', 'cerere_noua', 'Cerere nepreluată după o oră', 'Cererea {numar} nu a fost preluată', { text: '{client} · {titlu}', delayMinutes: 60, conditions: daca('stare_cerere', 'lansata'), push: true, oprita: true }),
  anunt('cereremodificata', 'cereri', 'cerere_modificata', 'Cerere modificată în timpul lucrului', 'Cererea {numar} a fost modificată', { push: true, esential: true }),
  anunt('cererepreluata', 'cereri', 'cerere_departament', 'Cerere preluată sau eliberată', 'Cererea {numar}', { sound: false }),
  anunt('cerereintrebare', 'cereri', 'cerere_intrebare', 'Întrebare la o cerere', 'Întrebare la cererea {numar}', { push: true, esential: true }),
  anunt('cerereraspuns', 'cereri', 'cerere_raspuns', 'Răspuns la o întrebare', 'Răspuns la cererea {numar}', { push: true, esential: true }),
  anunt('cereremesaj', 'cereri', 'cerere_mesaj', 'Mesaj la o cerere', 'Mesaj la cererea {numar}', { push: true }),
  anunt('cererestare', 'cereri', 'cerere_stare', 'Status cerere schimbat', 'Cererea {numar}', { push: true }),
  anunt('cerereinchisa', 'cereri', 'cerere_inchisa', 'Cerere refuzată sau anulată', 'Cererea {numar}', { sound: false }),
  lista('zipreluat', 'cereri', 'preluat', 'Cereri de preluat', '09:00', ['proiectare', 'dtp']),
  lista('ziraspunsuri', 'cereri', 'raspunsuri', 'Cereri care așteaptă răspunsul agentului', '09:00', ['vanzari'], { oprita: true }),
  lista('zireamintiri', 'cereri', 'reamintiri', 'Oferte de urmărit cu clientul', '09:30', ['vanzari']),
  lista('zipreturi', 'cereri', 'preturi', 'Cererile la care lucrez', '09:00', ['proiectare', 'dtp'], { oprita: true }),

  anunt('ferma', 'comenzi', 'comanda_ferma', 'Comandă fermă nouă', 'Comandă fermă {numar}', { push: true, esential: true }),
  comanda('comandanoua', 'comenzi', 'comanda_noua', 'Comandă adăugată direct', 'Comandă nouă {numar}', '{client} · {titlu}', ['agent']),
  comanda('status', 'comenzi', 'comanda_status', 'Status comandă schimbat', 'Comanda {numar}: {status}', '{client} · {titlu}', ['agent'], { sound: false }),
  comanda('gatalivrare', 'comenzi', 'comanda_status', 'Comandă gata de livrare', 'Gata de livrare: {numar}', '{client} · {titlu}', ['agent'], { conditions: daca('status', 'terminat'), roles: ['productie_hala'], push: true, esential: true }),
  comanda('anulata', 'comenzi', 'comanda_status', 'Comandă anulată', 'Comanda {numar} a fost anulată', '{client} · {titlu}', ['agent', 'operators', 'supplies'], { conditions: daca('status', 'anulata'), push: true }),
  comanda('urgenta', 'comenzi', 'comanda_prioritate', 'Comandă trecută la urgent', 'Urgent: comanda {numar}', '{client} · {titlu}', ['agent', 'operators'], { conditions: daca('prioritate', 'urgenta'), roles: ['productie'], push: true, esential: true }),
  comanda('prioritate', 'comenzi', 'comanda_prioritate', 'Prioritate schimbată', 'Comanda {numar}: prioritate {prioritate}', '{client} · {titlu}', ['agent', 'operators'], { conditions: daca('prioritate', 'urgenta', 'neq'), sound: false }),
  anunt('termencerut', 'comenzi', 'termen_cerut', 'Termen cerut de vânzări', 'Termen cerut: {numar}', { push: true, esential: true }),
  anunt('termenraspuns', 'comenzi', 'termen_raspuns', 'Termen stabilit sau refuzat', 'Termen: {numar}', { push: true, esential: true }),
  comanda('termenmutat', 'comenzi', 'deadline_mutat', 'Termen mutat', 'Termen mutat: {numar}', '{client} · {titlu}: {data_veche} → {data_noua}', ['agent', 'operators'], { push: true }),
  comanda('termenmaine', 'comenzi', 'programat', 'Termen în două zile', 'Termen în două zile: {numar}', '{client} · {titlu}', ['agent'], { conditions: [...daca('deadline_days', '2'), ...daca('status', 'livrat', 'neq'), ...daca('status', 'anulata', 'neq'), ...daca('status', 'terminat', 'neq')], sound: false }),
  comanda('detalii', 'comenzi', 'detalii_modificate', 'Detaliile comenzii modificate', 'Detalii modificate: {numar}', '{client} · {titlu} · {nume_utilizator}', ['agent', 'operators'], { delayMinutes: 5, sound: false }),
  comanda('estimari', 'comenzi', 'estimari_modificate', 'Estimare sau materiale modificate', 'Estimare modificată: {numar}', '{client} · {titlu} · {nume_utilizator}', ['agent'], { delayMinutes: 10, sound: false, oprita: true }),
  anunt('postcalcul', 'comenzi', 'postcalcul_cerut', 'Postcalcul cerut', 'Postcalcul cerut: {numar}'),
  lista('ziintarziate', 'comenzi', 'intarziate', 'Comenzi cu termen depășit', '08:00', ['productie', 'vanzari'], { push: true, esential: true }),
  lista('zitermene', 'comenzi', 'termene', 'Termene cerute, de confirmat', '08:00', ['productie']),
  lista('zipostcalcul', 'comenzi', 'postcalcul', 'Comenzi care cer postcalcul', '10:00', ['productie'], { oprita: true, weekdays: [1] }),

  anunt('bttrimis', 'bt', 'bt_trimis', 'BT nou de trimis clientului', 'BT nou: {numar}', { push: true, esential: true }),
  anunt('btaprobat', 'bt', 'bt_aprobat', 'BT aprobat', 'BT aprobat: {numar}', { push: true, esential: true }),
  anunt('btrespins', 'bt', 'bt_respins', 'BT cu modificări', 'BT cu modificări: {numar}', { push: true, esential: true }),
  lista('zibtclient', 'bt', 'btclient', 'BT-uri fără răspuns de la client', '10:00', ['vanzari']),
  lista('zibt', 'bt', 'bt', 'BT-uri de trimis sau de corectat', '09:00', ['dtp']),

  comanda('inproductie', 'productie', 'comanda_in_productie', 'Comandă trimisă în producție', 'În producție: {numar}', '{client} · {titlu}', ['agent', 'operators']),
  comanda('dinproductie', 'productie', 'comanda_iesit_productie', 'Comandă scoasă din producție', 'Scoasă din producție: {numar}', '{client} · {titlu}', ['agent']),
  { cheie: 'alerte', zona: 'productie', event: 'sistem_existent', name: 'Probleme, alerte de departament, stoc și taskuri', title: 'Craftelis', push: true, esential: true },
  comanda('operator', 'productie', 'operator_activitate', 'Operator: început sau oprit lucrul', '{utilaj}: {numar}', '{titlu} · {operatiune} · {operator}', ['agent'], { sound: false, oprita: true }),
  comanda('flux', 'productie', 'flux_led', 'Etapă din flux schimbată', 'Flux: {numar}', '{titlu} · {operatiune}', ['agent'], { sound: false, oprita: true }),
  lista('zilucru', 'productie', 'lucru', 'Lucrările mele de azi', '07:30', ['operator', 'productie_hala'], { push: true }),
  lista('ziplanificat', 'productie', 'planificat', 'Comenzi ferme neplanificate', '08:30', ['productie']),

  comanda('aprovgata', 'aprovizionare', 'aprovizionare_modificata', 'Materialele comenzii au sosit', 'Materiale sosite: {numar}', '{client} · {titlu}', ['agent'], { conditions: daca('aprovizionare', 'terminat'), roles: ['productie'], delayMinutes: 5, push: true }),
  comanda('aprov', 'aprovizionare', 'aprovizionare_modificata', 'Aprovizionare modificată', 'Aprovizionare: {numar}', '{client} · {titlu} · {nume_utilizator}', ['agent', 'supplies'], { delayMinutes: 5, sound: false, oprita: true }),
  lista('zicereripret', 'aprovizionare', 'cereripret', 'Cereri care așteaptă prețuri', '08:30', ['aprovizionare'], { push: true }),
  lista('ziaprov', 'aprovizionare', 'aprovizionare', 'Comenzi în aprovizionare', '08:30', ['aprovizionare'], { oprita: true }),
  lista('zistoc', 'aprovizionare', 'stoc', 'Materiale sub pragul de stoc', '08:30', ['aprovizionare'], { push: true, esential: true }),

  anunt('livrat', 'livrari', 'livrare_efectuata', 'Livrare efectuată', 'Livrat: {numar}', { push: true, esential: true }),
  anunt('montajnou', 'livrari', 'montaj_atribuit', 'Montaj nou pentru tine', 'Montaj nou', { push: true, esential: true }),
  anunt('montajmutat', 'livrari', 'montaj_modificat', 'Montaj mutat sau cu altă adresă', 'Montaj modificat', { push: true, esential: true }),
  anunt('montajterminat', 'livrari', 'montaj_terminat', 'Montaj terminat', 'Montaj terminat', { push: true, esential: true }),
  anunt('campproblema', 'livrari', 'campanie_problema', 'Problemă într-o campanie', 'Problemă în campanie', { push: true, esential: true }),
  anunt('campterminat', 'livrari', 'campanie_terminata', 'Traseu de campanie terminat', 'Campanie', { push: true, esential: true }),
  comanda('logistica', 'livrari', 'logistica_modificata', 'Logistică modificată', 'Logistică: {numar}', '{client} · {titlu}', ['agent'], { delayMinutes: 5, sound: false }),
  lista('zilivrari', 'livrari', 'livrari', 'Livrări de făcut azi', '07:45', ['productie', 'productie_hala'], { push: true, esential: true }),
  lista('zigata', 'livrari', 'gata', 'Comenzi gata, fără livrare planificată', '09:00', ['productie']),

  comanda('mentiune', 'personal', 'comanda_mention', 'Ai fost menționat', '{nume_utilizator} te-a menționat: {numar}', '{mesaj}', ['mentioned'], { push: true, esential: true }),
  comanda('chat', 'personal', 'chat_mesaj', 'Mesaj în discuția comenzii', 'Mesaj la comanda {numar}', '{nume_utilizator}: {mesaj}', ['agent', 'team', 'mentioned'], { push: true }),
  comanda('chatrapid', 'personal', 'chat_mesaj_rapid', 'Mesaj rapid la o comandă', 'Mesaj la comanda {numar}', '{nume_utilizator}: {mesaj}', ['agent', 'operators', 'mentioned'], { push: true }),
  comanda('chatfisiere', 'personal', 'chat_fisiere', 'Fișiere noi în discuție', 'Fișiere la comanda {numar}', '{nume_utilizator} · {titlu}', ['agent', 'team'], { sound: false }),
  comanda('eticheta', 'personal', 'comanda_tag_modificat', 'Adăugat sau scos de la o comandă', 'Comanda {numar}', '{tag}: {actiune} · {titlu}', ['mentioned']),
  anunt('delegare', 'personal', 'delegare', 'Rol delegat', 'Rol delegat', { push: true, esential: true }),
  lista('zisarcini', 'personal', 'sarcini', 'Taskurile mele', '08:45', [], { recipients: ['all'], oprita: true }),
];
const copie = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
export const idImplicit = (cheie: string) => `std${cheie}`.slice(0, 15).padEnd(15, '0');
const activa = (r: Implicita, set: SetNotificari) => set === 'toate' || (set === 'esential' ? !!r.esential : !r.oprita);
const META = new Map(LISTA.map(r => [idImplicit(r.cheie), r]));
export const zonaRegulii = (rule: Pick<CenterRule, 'id' | 'event'>): ZonaNotificari => META.get(rule.id)?.zona || LISTA.find(r => r.event === rule.event && r.event !== 'rezumat' && r.event !== 'programat')?.zona || (rule.event === 'rezumat' || rule.event === 'programat' ? 'comenzi' : 'personal');
export const regulaImplicita = (id: string): CenterRule | null => reguliImplicite().find(r => r.id === id) || null;
export function reguliImplicite(set: SetNotificari = 'recomandat'): CenterRule[] {
  return LISTA.map(r => { const { cheie, name, event, ...x } = r; for (const k of ['zona', 'esential', 'oprita'] as const) delete x[k]; return { ...copie(VALORI), ...copie(x), id: idImplicit(cheie), name, event, enabled: activa(r, set) }; });
}
export const setariImplicite = (set: SetNotificari = 'recomandat', activatedAt = ''): CenterSettings => ({ enabled: true, activatedAt, rules: reguliImplicite(set), quiet: { ...LINISTE_IMPLICITA }, known: [...META.keys()] });
/** Pornește sau oprește regulile aplicației după setul ales; regulile proprii rămân neatinse. */
export function aplicaSetul(s: CenterSettings, set: SetNotificari): CenterSettings {
  const r = new Map(reguliImplicite(set).map(x => [x.id, x])), lipsa = [...r.values()].filter(x => !s.rules.some(y => y.id === x.id));
  return { ...s, enabled: true, rules: [...s.rules.map(x => r.has(x.id) ? { ...x, enabled: r.get(x.id)!.enabled } : x), ...lipsa], known: [...META.keys()] };
}
/** Setul care se potrivește cu ce este pornit acum; gol înseamnă o alegere proprie. */
export const setulAles = (s: CenterSettings): SetNotificari | '' => (['recomandat', 'esential', 'toate'] as const).find(set => reguliImplicite(set).every(x => (s.rules.find(y => y.id === x.id)?.enabled ?? false) === x.enabled)) || '';
/** Configurația salvată, completată cu regulile apărute între timp. Cea dinainte de 1.10 pornește centrul fără să dubleze regulile firmei. */
export function completeaza(data: CenterSettings | null | undefined): CenterSettings {
  if (!data) return setariImplicite();
  if (Array.isArray(data.known)) { const noi = reguliImplicite().filter(r => !data.known!.includes(r.id) && !data.rules.some(x => x.id === r.id)); return noi.length ? { ...data, rules: [...data.rules, ...noi], known: [...META.keys()] } : data; }
  const proprii = data.rules.map(r => data.enabled ? r : { ...r, enabled: false }), acoperite = new Set(proprii.filter(r => r.enabled).map(r => r.event));
  return { ...data, enabled: true, rules: [...proprii, ...reguliImplicite().map(r => acoperite.has(r.event) && !['rezumat', 'programat'].includes(r.event) ? { ...r, enabled: false } : r)], quiet: data.quiet || { ...LINISTE_IMPLICITA }, known: [...META.keys()] };
}
