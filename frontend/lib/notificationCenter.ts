import { NOTICE_SLUGS, NOTIFICATION_SLUGS } from './notificationEvents';
export const CENTER_EVENTS = { ...NOTIFICATION_SLUGS, ...NOTICE_SLUGS, programat: { label: 'Comenzi care îndeplinesc condiții, la o oră fixă', category: 'program', placeholders: 'numar, titlu, client, status, termen' }, rezumat: { label: 'Rezumat al listelor de pe Acasă, la o oră fixă', category: 'program', placeholders: 'rezumat, total' }, sistem_existent: { label: 'Probleme, alerte ale departamentelor, stoc și taskuri', category: 'sistem', placeholders: 'mesaj' } };
/** Listele de pe Acasă care pot fi trimise ca rezumat. Fiecare coleg primește numai rândurile lui. */
export const LISTE_REZUMAT = ['preluat', 'preturi', 'raspunsuri', 'reamintiri', 'bt', 'btclient', 'termene', 'planificat', 'intarziate', 'lucru', 'cereripret', 'aprovizionare', 'stoc', 'postcalcul', 'livrari', 'gata', 'sarcini'] as const;
export const ROLURI_REGULA = { vanzari: 'Vânzări', proiectare: 'Proiectare', dtp: 'DTP', productie: 'Director producție', aprovizionare: 'Aprovizionare', operator: 'Operatori', productie_hala: 'Producție hală' };
export type Liniste = { activa: boolean; de: string; pana: string; weekend: boolean };
export const LINISTE_IMPLICITA: Liniste = { activa: true, de: '20:00', pana: '07:00', weekend: false };
export const CONDITION_FIELDS = { status: 'Status comandă', prioritate: 'Prioritate', aprovizionare: 'Flux aprovizionare', deadline_days: 'Zile până la termen', client: 'Client', stare_cerere: 'Status cerere', utilaj: 'Departament', progres: 'Progres maxim al departamentelor (%)', problema: 'Problemă semnalată' };
export type Condition = { field: keyof typeof CONDITION_FIELDS; op: 'eq' | 'neq' | 'contains' | 'lte' | 'gte'; value: string };
export type CenterRule = { id: string; name: string; enabled: boolean; event: keyof typeof CENTER_EVENTS; title: string; text: string; sound: boolean; push: boolean; recipients: string[]; users: string[]; includeActor: boolean; match: 'all' | 'any'; conditions: Condition[]; time: string; weekdays: number[]; delayMinutes?: number; roles?: string[]; departments?: string[]; lists?: string[]; urgent?: boolean; email?: boolean };
export type CenterSettings = { enabled: boolean; activatedAt: string; rules: CenterRule[]; quiet?: Liniste; known?: string[] };
export const RECIPIENT_GROUPS = { firesc: 'Cei pe care îi privește', agent: 'Agentul comenzii', operators: 'Operatorii departamentelor', team: 'Persoanele din comandă', admins: 'Administratorii', supplies: 'Aprovizionare', all: 'Toți utilizatorii', self: 'Utilizatorul care a făcut modificarea', mentioned: 'Utilizatorii menționați explicit' };
export function newCenterRule(): CenterRule { return { id: crypto.randomUUID().replace(/-/g, '').slice(0,15), name: 'Notificare nouă', enabled: false, event: 'comanda_status', title: 'Comanda {numar}', text: '{client} · {titlu}: {status}', sound: true, push: true, recipients: ['agent'], users: [], includeActor: false, match: 'all', conditions: [], time: '08:00', weekdays: [1,2,3,4,5], delayMinutes: 0 }; }
export function validateCenterSettings(value: unknown): CenterSettings {
  const input = value as CenterSettings;
  if (!input || typeof input.enabled !== 'boolean' || !Array.isArray(input.rules) || input.rules.length > 300) throw Error('Configurație invalidă; maximum 300 de reguli.');
  const ora = /^([01]\d|2[0-3]):[0-5]\d$/, q = input.quiet;
  if (q !== undefined && (!q || typeof q.activa !== 'boolean' || typeof q.weekend !== 'boolean' || !ora.test(q.de) || !ora.test(q.pana))) throw Error('Orele de liniște nu sunt valide.');
  const ids = new Set<string>();
  const rules = input.rules.map(raw => {
    if (!raw || !/^[a-z0-9]{15}$/.test(raw.id) || ids.has(raw.id)) throw Error('Identificator de regulă invalid sau duplicat.'); ids.add(raw.id);
    const delayMinutes = raw.delayMinutes ?? 0;
    if (!Number.isInteger(delayMinutes) || delayMinutes < 0 || delayMinutes > 1440) throw Error('Întârzierea trebuie să fie între 0 și 1440 de minute întregi.');
    if (delayMinutes && ['programat', 'rezumat', 'sistem_existent'].includes(raw.event)) throw Error('Întârzierea se aplică evenimentelor, nu alertelor programate sau sistemelor existente.');
    for (const field of ['name','title','text'] as const) if (typeof raw[field] !== 'string' || !raw[field].trim() || raw[field].length > (field === 'text' ? 1000 : 120)) throw Error('Completează numele, titlul și mesajul (maximum 120/120/1000 caractere).');
    if (!Object.hasOwn(CENTER_EVENTS,raw.event) || !['all','any'].includes(raw.match) || !['enabled','sound','push','includeActor'].every(key => typeof raw[key as 'enabled'] === 'boolean')) throw Error('Eveniment sau opțiuni invalide.');
    const roles = raw.roles ?? [], departments = raw.departments ?? [], lists = raw.lists ?? [];
    if (!Array.isArray(roles) || roles.length > 40 || roles.some(r => typeof r !== 'string' || !/^[\p{L}\p{N} _-]{1,60}$/u.test(r)) || !Array.isArray(departments) || departments.length > 60 || departments.some(id => !/^[a-z0-9]{15}$/.test(id)) || !Array.isArray(lists) || lists.some(l => !(LISTE_REZUMAT as readonly string[]).includes(l))) throw Error('Roluri, departamente sau liste invalide.');
    if (![undefined, true, false].includes(raw.urgent) || ![undefined, true, false].includes(raw.email)) throw Error('Opțiuni invalide.');
    if (raw.event === 'rezumat' && !lists.length) throw Error('Alege cel puțin o listă pentru rezumat.');
    if (raw.event === 'rezumat' && (raw.conditions?.length || raw.recipients?.some(g => !['all', 'admins', 'supplies'].includes(g)))) throw Error('Rezumatul se trimite pe roluri, departamente sau persoane și nu are condiții.');
    if (raw.recipients?.includes('firesc') && !Object.hasOwn(NOTICE_SLUGS, raw.event)) throw Error('Pentru acest eveniment alege destinatarii.');
    if (raw.event === 'delegare' && raw.conditions?.length) throw Error('Delegarea nu are condiții.');
    if (!Array.isArray(raw.recipients) || raw.recipients.some(key => !Object.hasOwn(RECIPIENT_GROUPS,key)) || !Array.isArray(raw.users) || raw.users.length > 200 || raw.users.some(id => !/^[a-z0-9]{15}$/.test(id))) throw Error('Destinatari invalizi.');
    if (raw.event !== 'sistem_existent' && !raw.recipients.length && !raw.users.length && !roles.length && !departments.length) throw Error('Alege cel puțin un destinatar.');
    if(raw.event==='programat'&&!raw.users.length&&!roles.length&&!departments.length&&raw.recipients.every(group=>group==='self'))throw Error('O alertă programată nu are autor; alege agentul, operatorii sau colegi expliciți.');
    if (!Array.isArray(raw.conditions) || raw.conditions.length > 12 || raw.conditions.some(c => !Object.hasOwn(CONDITION_FIELDS,c.field) || !['eq','neq','contains','lte','gte'].includes(c.op) || typeof c.value !== 'string' || !c.value.trim() || c.value.length > 120 || ['lte','gte'].includes(c.op) && !Number.isFinite(Number(c.value)))) throw Error('Condiții invalide.');
    if(raw.conditions.some(c=>c.field==='deadline_days'&&!Number.isInteger(Number(c.value))))throw Error('Zilele până la termen trebuie exprimate ca număr întreg.');
    if(raw.event==='programat'&&!raw.conditions.length)throw Error('Alege cel puțin o condiție pentru comenzile alertei programate.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time) || !Array.isArray(raw.weekdays) || !raw.weekdays.length || raw.weekdays.some(n => !Number.isInteger(n) || n < 0 || n > 6)) throw Error('Oră sau zile invalide.');
    if(raw.event==='sistem_existent'&&raw.conditions.length)throw Error('Alerta existentă își păstrează logica proprie. Folosește această regulă fără condiții.');
    for (const text of [raw.title,raw.text]) if ([...text.matchAll(/\{([^}]+)\}/g)].some(m => !['numar','titlu','client','status','prioritate','utilaj','departament','operator','operatiune','data','mesaj','nume_utilizator','termen','data_veche','data_noua','tag','actiune','rezumat','total'].includes(m[1]))) throw Error('Mesajul conține o variabilă necunoscută.');
    return { ...raw, delayMinutes, roles: [...new Set(roles)], departments: [...new Set(departments)], lists: [...new Set(lists)], urgent: raw.urgent === true, email: raw.email === true, recipients: [...new Set(raw.recipients)], users: [...new Set(raw.users)] };
  });
  if(rules.filter(rule=>rule.event==='sistem_existent').length>1)throw Error('Folosește o singură regulă globală pentru push-ul alertelor existente.');
  return { enabled: input.enabled, activatedAt: typeof input.activatedAt === 'string' ? input.activatedAt : '', rules, ...(q ? { quiet: { activa: q.activa, de: q.de, pana: q.pana, weekend: q.weekend } } : {}), ...(Array.isArray(input.known) ? { known: [...new Set(input.known.filter(id => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id)))].slice(0, 500) } : {}) };
}
export function centerTemplate(template: string, values: Record<string, unknown>) { return template.replace(/\{([a-z_]+)\}/g, (_,key) => String(values[`${key}_nume`] ?? values[key==='departament'?'utilaj':key] ?? '')); }
const comparable = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function centerMatches(rule: CenterRule, values: Record<string, unknown>) {
  const results = rule.conditions.map(c => { const raw = values[c.field]; if (raw === null || raw === undefined) return false; const a = comparable(raw), b = comparable(c.value); return c.op === 'eq' ? a === b : c.op === 'neq' ? a !== b : c.op === 'contains' ? a.includes(b) : Number.isFinite(Number(raw)) && (c.op === 'lte' ? Number(raw) <= Number(c.value) : Number(raw) >= Number(c.value)); });
  return !results.length || (rule.match === 'all' ? results.every(Boolean) : results.some(Boolean));
}
export function bucharestClock(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p => [p.type,p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`; return { date, time: `${parts.hour}:${parts.minute}`, weekday: new Date(`${date}T12:00:00Z`).getUTCDay() };
}
/** Când are voie să sune telefonul: imediat, sau la sfârșitul orelor de liniște. */
export function dupaLiniste(now: Date, quiet?: Liniste): Date {
  if (!quiet?.activa) return now;
  const peste = quiet.de > quiet.pana, linistit = (c: { time: string; weekday: number }) => quiet.weekend && [0, 6].includes(c.weekday) || quiet.de !== quiet.pana && (peste ? c.time >= quiet.de || c.time < quiet.pana : c.time >= quiet.de && c.time < quiet.pana);
  let t = now.getTime(); if (!linistit(bucharestClock(now))) return now;
  t = Math.floor(t / 60000) * 60000; for (let n = 0; n < 6 * 1440; n++) { t += 60000; if (!linistit(bucharestClock(new Date(t)))) return new Date(t); }
  return now;
}
/** UTC instant at local midnight; handles the 23/25-hour DST transition days. */
export function bucharestMidnight(date: string) {
  const desired=Date.parse(date+'T00:00:00Z');let candidate=desired;
  for(let n=0;n<3;n++){
    const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(candidate)).map(v=>[v.type,v.value]));
    candidate+=desired-Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  }
  return new Date(candidate).toISOString().replace('T',' ');
}
export function safeNotificationLink(value: unknown) { const s=String(value || '/'); return s.startsWith('/') && !s.startsWith('//') && !/[\\\r\n]/.test(s) ? s : '/'; }
export function validPushEndpoint(value: string) { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && (u.hostname === 'fcm.googleapis.com' || u.hostname === 'android.googleapis.com' || u.hostname.endsWith('.push.apple.com') || u.hostname.endsWith('.push.services.mozilla.com') || u.hostname.endsWith('.notify.windows.com')); } catch { return false; } }
