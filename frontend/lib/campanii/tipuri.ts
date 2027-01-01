import { FELURI_MONTAJ, type FelMontaj, type LocGeo } from '../montaje';
import { inZona, type Punct } from './zone';

export const TIPURI_TRASEU = { turneu: 'Turneu', locatie: 'Locație cu locație', saptamani: 'Pe săptămâni', ieftin: 'Cel mai ieftin' } as const;
export type TipTraseu = keyof typeof TIPURI_TRASEU;
export const STARI_CAMPANIE = { lucru: { nume: 'În pregătire', ton: 'amber' }, acceptata: { nume: 'Trasee acceptate', ton: 'green' }, incheiata: { nume: 'Încheiată', ton: 'slate' } } as const;
export type StareCampanie = keyof typeof STARI_CAMPANIE;
export type Optiuni = { durata: number; ore: number; cu_transport: boolean; start: string; stop: string; diurna: number; cazare: number; cost_km: number; rezerva: number; tip: TipTraseu; weekend: boolean; vineri: boolean; saptamani: 0 | 1 | 2; zona: number; prima_zi: string };
export type Locatie = { id: string; denumire: string; adresa: string; contact: string; telefon: string; lat: number; lon: number; precizie: '' | 'punct' | 'strada' | 'localitate' | 'manual'; de_la: string; pana_la: string; durata: number; note: string; echipa: string; lucrari: Record<string, LucrareLocatie>; stare: StareLocatie; inceput_la: string; terminat_la: string; terminat_de: string; observatii: string; extra: Record<string, string>; judet: string; inceput_de: string; inceput_loc: LocGeo | null };
/** O informație pe care firma a adăugat-o singură la locații, de exemplu numărul magazinului. `client`: se vede și în linkul clientului. */
export type CampCampanie = { id: string; nume: string; client: boolean };
/** O lucrare se scrie o singură dată pe campanie; locațiile țin numai cantitatea și bifa. `toate` o pune singură și pe locațiile adăugate mai târziu. Prețurile sunt în lei, pe unitate. */
export type LucrareCampanie = { id: string; text: string; um: string; pret: number; cost: number; toate: boolean };
export type LucrareLocatie = { cant: number; gata: boolean; de: string; la: string };
export const STARI_LOCATIE = { '': { nume: 'Urmează', ton: 'slate', culoare: '#4338ca' }, lucru: { nume: 'În lucru', ton: 'amber', culoare: '#d97706' }, gata: { nume: 'Gata', ton: 'green', culoare: '#059669' } } as const;
export type StareLocatie = keyof typeof STARI_LOCATIE;
export type Echipa = { id: string; semn: string; culoare: string; nume: string; externa: boolean; persoane: string[]; oameni: number; sef: string; telefon: string; baza: string; pozata: boolean; lat: number; lon: number; raza: number; acoperire: FelAcoperire; judete: string[]; zona: Punct[][]; model: string };
export const ACOPERIRI = { raza: 'Rază', judete: 'Județe', zona: 'Desenată' } as const;
export type FelAcoperire = keyof typeof ACOPERIRI;
/** Echipa din librărie are aceleași date și nu ține de nicio campanie. */
export type EchipaLibrarie = Echipa & { campanii: number };
/** Orele sunt în minute de la miezul nopții zilei; peste 1440 înseamnă după miezul nopții. */
export type Oprire = { locatie: string; sosire: number; start: number; stop: number; metri: number; drum: number };
export type ZiTraseu = { data: string; plecare: number; sfarsit: number; drum: number; munca: number; metri: number; opriri: Oprire[]; acasa: boolean; libera: boolean };
export type Traseu = { opriri: string[]; zi_noua: string[]; zile: ZiTraseu[]; nopti: number; metri: number; drum: number; munca: number; depaseste: boolean; nepotrivite: string[]; fixata?: string; nota?: string; suprapus?: boolean };
export type Rezumat = { trasee: number; locatii: number; zile: number; zile_lucrate: number; metri: number; nopti: number; media: number; drum: number; munca: number; prima: string; ultima: string; cost: { km: number; diurna: number; cazare: number }; total: number };
export type PlanEchipa = { trasee: Traseu[]; rezumat: Rezumat };
/** `amprenta` spune dacă locațiile, echipele sau razele s-au schimbat de la calcul. */
export type Plan = { optiuni: Optiuni; echipe: Record<string, PlanEchipa>; amprenta: string; la: string };
export type RandCampanie = { id: string; titlu: string; client: string; client_ref: string; feluri: FelMontaj[]; stare: StareCampanie; locatii: number; gata: number; echipe: number; updated: string; autor_nume: string };
export type Campanie = Omit<RandCampanie, 'locatii' | 'echipe' | 'gata'> & { lucrari: LucrareCampanie[]; campuri: CampCampanie[]; cerere: string; incheiat_la: string; note: string; revizie: number; optiuni: Optiuni; locatii: Locatie[]; echipe: Echipa[]; plan: Plan | null; acceptat_la: string; poate: boolean };

export const CULORI = ['#4338ca', '#c2410c', '#0f766e', '#be185d', '#1d4ed8', '#a16207', '#7e22ce', '#15803d', '#b91c1c', '#0e7490', '#6d28d9', '#9a3412'];
export const RAZA_MIN = 2, RAZA_MAX = 700, MAX_LOCATII = 1000, MAX_ECHIPE = 26, MAX_CAMPURI = 30, MAX_ZONE = 12;
export const luneaUrmatoare = (azi = new Date()) => { const d = new Date(Date.UTC(azi.getFullYear(), azi.getMonth(), azi.getDate())); d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7)); return d.toISOString().slice(0, 10); };
export const optiuniImplicite = (): Optiuni => ({ durata: 60, ore: 8, cu_transport: true, start: '09:00', stop: '17:30', diurna: 0, cazare: 0, cost_km: 0, rezerva: 10, tip: 'turneu', weekend: false, vineri: false, saptamani: 1, zona: 15, prima_zi: luneaUrmatoare() });
const ORA = /^([01]\d|2[0-3]):[0-5]\d$/, obiect = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, text = (v: unknown, max: number) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
const numar = (v: unknown, nume: string, min: number, max: number) => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < min || n > max) throw Error(`${nume}: scrie o valoare între ${min} și ${max}.`); return Math.round(n * 100) / 100; };
export const oraBuna = (v: string) => ORA.test(v);
/** Aceeași verificare în formular și pe server. */
export function verificaOptiuni(v: unknown): Optiuni {
  const r = obiect(v), start = text(r.start, 5), stop = text(r.stop, 5), prima = text(r.prima_zi, 10), tip = text(r.tip, 20) as TipTraseu; if (!Object.hasOwn(TIPURI_TRASEU, tip)) throw Error('Alege felul traseului.');
  if (!oraBuna(start) || !oraBuna(stop) || stop <= start) throw Error('Programul echipelor nu este valid.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(prima) || Number.isNaN(Date.parse(`${prima}T12:00:00Z`))) throw Error('Alege prima zi de lucru.');
  const o: Optiuni = { durata: numar(r.durata, 'Durata unei intervenții', 5, 2880), ore: numar(r.ore, 'Ore lucrate pe zi', 1, 16), cu_transport: r.cu_transport !== false, start, stop, diurna: numar(r.diurna, 'Diurna', 0, 1e5), cazare: numar(r.cazare, 'Cazarea', 0, 1e5), cost_km: numar(r.cost_km, 'Costul pe km', 0, 1000), rezerva: numar(r.rezerva, 'Rezerva pentru trafic', 0, 200), tip, weekend: r.weekend === true, vineri: r.vineri === true, saptamani: ([0, 1, 2] as const).find(x => x === Number(r.saptamani)) ?? 1, zona: numar(r.zona, 'Zona din jur', 0, 200), prima_zi: prima };
  if (o.vineri) o.weekend = false; if (tip === 'ieftin' && !(o.cost_km > 0 && (o.diurna > 0 || o.cazare > 0))) throw Error('Pentru „Cel mai ieftin” scrie costul pe km și diurna sau cazarea.'); return o;
}
export const COORDONATE = { lat: [43.5, 48.4], lon: [20.1, 29.9] } as const;
export const inRomania = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= 43.5 && lat <= 48.4 && lon >= 20.1 && lon <= 29.9;
export type LocatieScrisa = Omit<Locatie, 'id' | 'lat' | 'lon' | 'precizie' | 'lucrari' | 'stare' | 'inceput_la' | 'terminat_la' | 'terminat_de' | 'observatii' | 'extra' | 'judet' | 'inceput_de' | 'inceput_loc'> & { coordonate: string; extra?: Record<string, string> };
/** „44,4268, 26,1025”, „44.4268 26.1025” sau „44°25'36"N 26°6'9"E”. */
export function citesteCoordonate(t: string): { lat: number; lon: number } | null {
  const s = t.trim(); if (!s) return null; const g = [...s.matchAll(/(\d{1,2})\s*°\s*(\d{1,2})\s*['’′]\s*(?:([\d.,]+)\s*(?:"|”|″|''))?/g)]; let p: number[];
  if (g.length === 2) p = g.map(m => +m[1] + +m[2] / 60 + Number((m[3] || '0').replace(',', '.')) / 3600); else { const m = s.match(/\d{2}[.,]\d+|\d{2}(?![\d.,])/g); if (!m || m.length !== 2) return null; p = m.map(x => Number(x.replace(',', '.'))); }
  if (inRomania(p[0], p[1])) return { lat: p[0], lon: p[1] }; if (inRomania(p[1], p[0])) return { lat: p[1], lon: p[0] }; return null;
}
export const verificaExtra = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(obiect(v)).filter(([k]) => /^[a-z0-9]{15}$/.test(k)).slice(0, MAX_CAMPURI).map(([k, x]) => [k, text(x, 500)]).filter(([, x]) => x));
export const numeCamp = (v: unknown) => { const n = text(v, 60).replace(/\s+/g, ' '); if (!n) throw Error('Scrie numele informației.'); return n; };
export function verificaLocatie(v: unknown): LocatieScrisa {
  const r = obiect(v), l: LocatieScrisa = { denumire: text(r.denumire, 200), adresa: text(r.adresa, 600), coordonate: text(r.coordonate, 100), contact: text(r.contact, 200), telefon: text(r.telefon, 60), de_la: text(r.de_la, 5), pana_la: text(r.pana_la, 5), durata: r.durata === '' || r.durata === undefined || r.durata === null || Number(r.durata) === 0 ? 0 : numar(r.durata, 'Durata', 5, 2880), note: text(r.note, 4000), echipa: text(r.echipa, 15), ...(r.extra && typeof r.extra === 'object' ? { extra: verificaExtra(r.extra) } : {}) };
  if (!l.denumire) throw Error('Scrie denumirea locației.'); if (!l.adresa && !l.coordonate) throw Error('Scrie adresa sau coordonatele.'); if (l.coordonate && !citesteCoordonate(l.coordonate)) throw Error('Coordonatele nu sunt valide sau nu sunt din România. Exemplu: 44.4268, 26.1025'); if (l.de_la && !oraBuna(l.de_la) || l.pana_la && !oraBuna(l.pana_la)) throw Error('Intervalul orar nu este valid.'); return l;
}
export function verificaLucrare(v: unknown): Omit<LucrareCampanie, 'id'> {
  const r = obiect(v), suma = (x: unknown, n: string) => x === '' || x === undefined || x === null ? 0 : numar(x, n, 0, 1e7), l = { text: text(r.text, 300), um: text(r.um, 20) || 'buc', pret: suma(r.pret, 'Prețul'), cost: suma(r.cost, 'Costul'), toate: r.toate === true };
  if (!l.text) throw Error('Scrie ce este de făcut.'); return l;
}
export const cantitate = (v: unknown) => v === '' || v === undefined || v === null ? 1 : numar(v, 'Cantitatea', 0.01, 1e6);
export function verificaEchipa(v: unknown): Pick<Echipa, 'nume' | 'externa' | 'persoane' | 'oameni' | 'sef' | 'telefon'> {
  const r = obiect(v), persoane = [...new Set((Array.isArray(r.persoane) ? r.persoane : []).map(x => text(x, 150)).filter(Boolean))].slice(0, 40), externa = r.externa === true, e = { nume: text(r.nume, 150), externa, persoane: externa ? [] : persoane, oameni: Math.round(numar(r.oameni || Math.max(1, persoane.length), 'Câți oameni', 1, 50)), sef: text(r.sef, 200), telefon: text(r.telefon, 60) };
  if (!e.sef) throw Error('Scrie șeful de echipă.'); if (!e.telefon) throw Error('Scrie telefonul șefului de echipă.'); if (e.telefon.replace(/\D/g, '').length < 6) throw Error('Telefonul nu este valid.'); return e;
}
/** Cum se acoperă locațiile; ce nu se schimbă lipsește din rezultat. */
export function verificaAcoperire(r: Record<string, unknown>): Partial<Pick<Echipa, 'raza' | 'acoperire' | 'judete' | 'zona'>> {
  const x: ReturnType<typeof verificaAcoperire> = {}; if (r.raza !== undefined) { const n = Number(r.raza); if (!Number.isFinite(n)) throw Error('Raza nu este validă.'); x.raza = Math.round(Math.min(RAZA_MAX, Math.max(RAZA_MIN, n)) * 10) / 10; }
  if (r.acoperire !== undefined) { if (!Object.hasOwn(ACOPERIRI, String(r.acoperire))) throw Error('Alege ce acoperă echipa.'); x.acoperire = r.acoperire as FelAcoperire; }
  if (r.judete !== undefined) x.judete = [...new Set((Array.isArray(r.judete) ? r.judete : []).map(String).filter(j => /^[A-Z]{1,2}$/.test(j)))].slice(0, 42).sort();
  if (r.zona !== undefined) { const z = Array.isArray(r.zona) ? r.zona as unknown[] : []; if (z.length > MAX_ZONE) throw Error(`O echipă poate avea cel mult ${MAX_ZONE} zone desenate.`); x.zona = z.map(c => { const p = (Array.isArray(c) ? c : []).map(q => [Number((q as Punct)?.[0]), Number((q as Punct)?.[1])] as Punct); if (p.length < 4 || p.length > 400 || p.some(([lon, lat]) => !Number.isFinite(lon) || !Number.isFinite(lat) || lon < 15 || lon > 35 || lat < 40 || lat > 52)) throw Error('Zona desenată nu este validă. Desenează-o din nou.'); return p; }); } return x;
}
export function verificaCampanie(v: unknown) {
  const r = obiect(v), c = { titlu: text(r.titlu, 200), client: text(r.client, 200), client_ref: /^[a-z0-9]{15}$/.test(String(r.client_ref)) ? String(r.client_ref) : '', note: text(r.note, 12000), feluri: [...new Set(Array.isArray(r.feluri) ? r.feluri : [])].filter((x): x is FelMontaj => Object.hasOwn(FELURI_MONTAJ, String(x))) }; if (!c.titlu) throw Error('Scrie denumirea campaniei.'); if (!c.client) throw Error('Alege sau scrie clientul.'); return c;
}
/** Distanța în linie dreaptă, în km. */
export const kmDrept = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
/** Cercul ca poligon, pentru hartă. */
export const cerc = (c: { lat: number; lon: number }, km: number, n = 96): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const u = 2 * Math.PI * (i % n) / n, d = km / 6371, a = c.lat * Math.PI / 180, lat = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(u)), lon = c.lon * Math.PI / 180 + Math.atan2(Math.sin(u) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(lat)); return [lon * 180 / Math.PI, lat * 180 / Math.PI]; });
export const peHarta = (l: Pick<Locatie, 'precizie'>) => l.precizie !== '';
export type Acoperire = { echipa: Map<string, string>; neacoperite: string[]; duble: string[]; negasite: string[] };
export const acopera = (e: Echipa, l: Pick<Locatie, 'lat' | 'lon' | 'judet'>) => e.acoperire === 'judete' ? e.judete.includes(l.judet) : e.acoperire === 'zona' ? inZona(l, e.zona) : kmDrept(e, l) <= e.raza;
/** Cine merge unde: alegerea făcută de om, altfel echipa cea mai apropiată care acoperă locația. */
export function acoperire(locatii: readonly Locatie[], echipe: readonly Echipa[]): Acoperire {
  const r: Acoperire = { echipa: new Map(), neacoperite: [], duble: [], negasite: [] }, puse = echipe.filter(e => e.pozata);
  for (const l of locatii) { if (!peHarta(l)) { r.negasite.push(l.id); continue; } if (l.echipa && puse.some(e => e.id === l.echipa)) { r.echipa.set(l.id, l.echipa); continue; } const in_ = puse.filter(e => acopera(e, l)).map(e => ({ e, km: kmDrept(e, l) })).sort((a, b) => a.km - b.km); if (!in_.length) r.neacoperite.push(l.id); else { r.echipa.set(l.id, in_[0].e.id); if (in_.length > 1) r.duble.push(l.id); } }
  return r;
}
export const textOre = (m: number) => { const x = Math.round(m); return x < 60 ? `${x} min` : x % 60 ? `${Math.floor(x / 60)} h ${x % 60} min` : `${x / 60} h`; };
export const textKm = (m: number) => `${Math.round(m / 1000).toLocaleString('ro-RO')} km`;
