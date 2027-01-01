import { isSurveyJob } from './surveyJobs';

/** Un montaj este și un rând din `comenzi`; identificatorul îl deosebește peste tot de comenzile obișnuite. */
export const esteMontaj = (id: unknown): id is string => typeof id === 'string' && /^mtj[a-z0-9]{12}$/.test(id);
/** Releveele și montajele se deschid în pagina lor și nu trec prin statusurile comenzii. */
export const lucrareTeren = (id: unknown): boolean => isSurveyJob(id) || esteMontaj(id);
export const paginaTeren = (id: string) => `${esteMontaj(id) ? '/montaje' : '/relevee'}?id=${id}`;
export const STATUS_MONTAJ = 'montaj', CULOARE_MONTAJ = '#7c3aed';
export const FELURI_MONTAJ = { montaj: 'Montaj', demontaj: 'Demontare', inlocuire: 'Înlocuire', mentenanta: 'Mentenanță', rebranding: 'Rebranding', masuratori: 'Măsurători' } as const;
export type FelMontaj = keyof typeof FELURI_MONTAJ;
export const STARI_MONTAJ = { programat: { nume: 'Programat', ton: 'blue' }, in_lucru: { nume: 'În lucru', ton: 'amber' }, terminat: { nume: 'Terminat', ton: 'green' } } as const;
export type StareMontaj = keyof typeof STARI_MONTAJ;
export const FAZE = { inainte: 'Înainte', dupa: 'După', geo: 'Cu geolocație', problema: 'Probleme', referinta: 'Referință' } as const;
/** Montajele făcute înainte de 1.20 au un singur fel de lucrare. */
export const felurile = (m: Record<string, unknown>): FelMontaj[] => { const l = [...new Set((Array.isArray(m.feluri) && m.feluri.length ? m.feluri : [m.fel]).map(String))].filter((x): x is FelMontaj => Object.hasOwn(FELURI_MONTAJ, x)); return l.length ? l : ['montaj']; };
export const numeFeluri = (l: readonly FelMontaj[]) => l.map(x => FELURI_MONTAJ[x]).join(', ');
/** Locul și ora telefonului: adresa vine din harta firmei, precizia este în metri. */
export type LocGeo = { lat: number; lon: number; adresa: string; precizie: number };
export type Faza = keyof typeof FAZE;
export type Lucrare = { id: string; text: string; cantitate: string; gata: boolean; de?: string; la?: string };
export type DeLuat = { id: string; text: string; gata: boolean };
export type MontajForm = { client: string; client_ref: string; titlu: string; comanda_mama: string; feluri: FelMontaj[]; adresa: string; contact_nume: string; contact_telefon: string; data: string; pana_la: string; ora_start: string; ora_stop: string; in_calendar: boolean; masina: string; persoane: string[]; departamente: string[]; responsabil: string; prioritate: string; lucrari: Lucrare[]; scule: DeLuat[]; materiale: DeLuat[]; detalii: string };
export type PozaMontaj = { id: string; faza: Faza; foto: boolean; nota: string; problema: '' | 'deschisa' | 'rezolvata'; autor: string; autor_nume: string; created: string; loc: LocGeo | null; facuta_la: string; nume: string; fisier: boolean };
export type RandMontaj = Omit<MontajForm, 'scule' | 'materiale' | 'detalii'> & { id: string; stare: StareMontaj; masina_nume: string; mama_nume: string; probleme: number; al_meu: boolean };
export type Montaj = RandMontaj & Pick<MontajForm, 'scule' | 'materiale' | 'detalii'> & { revizie: number; observatii: string; pornit_la: string; pornit_de: string; pornit_loc: LocGeo | null; releveu: string; terminat_la: string; terminat_de: string; semnatar: string; semnat_la: string; autor: string; zile_calendar: string[]; poze: PozaMontaj[]; poate: { edita: boolean; lucra: boolean } };

export const ETICHETA_STARE = (status?: string) => status === STATUS_MONTAJ ? { label: 'MONTAJ', color: CULOARE_MONTAJ } : { label: 'MONTAJ TERMINAT', color: '#059669' };
export const montajGol = (): MontajForm => ({ client: '', client_ref: '', titlu: '', comanda_mama: '', feluri: ['montaj'], adresa: '', contact_nume: '', contact_telefon: '', data: '', pana_la: '', ora_start: '', ora_stop: '', in_calendar: true, masina: '', persoane: [], departamente: [], responsabil: '', prioritate: '', lucrari: [], scule: [], materiale: [], detalii: '' });
export const idRand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('');
const ziBuna = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v, oraBuna = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
/** Aceeași verificare în formular și pe server. */
export function verificaMontaj(v: unknown): MontajForm {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, t = (k: string, max: number) => String(r[k] ?? '').replace(/\u0000/g, '').trim().slice(0, max), legatura = (k: string) => { const x = t(k, 20); if (x && !/^[a-z0-9]{15}$/.test(x)) throw Error('O legătură din formular nu este validă.'); return x; };
  const etichete = (k: string) => [...new Set((Array.isArray(r[k]) ? r[k] as unknown[] : []).map(x => String(x).trim().slice(0, 150)).filter(Boolean))].slice(0, 80), vazute = new Set<string>();
  const randuri = (k: string) => (Array.isArray(r[k]) ? r[k] as Record<string, unknown>[] : []).slice(0, 200).map(x => { let id = String(x?.id || ''); if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id) || vazute.has(id)) id = idRand(); vazute.add(id); return { id, text: String(x?.text ?? '').trim().slice(0, 500), cantitate: String(x?.cantitate ?? '').trim().slice(0, 40), gata: x?.gata === true, ...(x?.gata === true && x?.de ? { de: String(x.de).slice(0, 200), la: String(x.la || '').slice(0, 40) } : {}) }; }).filter(x => x.text);
  const f: MontajForm = { client: t('client', 200), client_ref: legatura('client_ref'), titlu: t('titlu', 200), comanda_mama: legatura('comanda_mama'), feluri: felurile(r), adresa: t('adresa', 1000), contact_nume: t('contact_nume', 200), contact_telefon: t('contact_telefon', 60), data: t('data', 10), pana_la: t('pana_la', 10), ora_start: t('ora_start', 5), ora_stop: t('ora_stop', 5), in_calendar: r.in_calendar === true, masina: legatura('masina'), persoane: etichete('persoane'), departamente: etichete('departamente'), responsabil: t('responsabil', 200), prioritate: t('prioritate', 80), lucrari: randuri('lucrari'), scule: randuri('scule').map(({ id, text, gata }) => ({ id, text, gata })), materiale: randuri('materiale').map(({ id, text, gata }) => ({ id, text, gata })), detalii: t('detalii', 12000) };
  if (!f.client) throw Error('Alege sau scrie clientul.'); if (!f.titlu) throw Error('Scrie denumirea montajului.');
  if (f.data && !ziBuna(f.data) || f.pana_la && !ziBuna(f.pana_la)) throw Error('Data nu este validă.'); if (!f.data) { f.pana_la = ''; f.ora_start = ''; f.ora_stop = ''; } if (f.pana_la === f.data) f.pana_la = '';
  if (f.pana_la && f.pana_la < f.data) throw Error('Ultima zi este înaintea primei zile.'); if (f.pana_la && zileMontaj(f.data, f.pana_la).length > 31) throw Error('Un montaj poate ține cel mult 31 de zile. Împarte-l în mai multe.');
  if (f.ora_start && !oraBuna(f.ora_start) || f.ora_stop && !oraBuna(f.ora_stop)) throw Error('Ora nu este validă.'); if (f.ora_start && f.ora_stop && !f.pana_la && f.ora_stop <= f.ora_start) throw Error('Ora de sfârșit este înaintea orei de început.');
  if (f.responsabil && !f.persoane.includes(f.responsabil)) f.responsabil = ''; if (!f.responsabil && f.persoane.length === 1) f.responsabil = f.persoane[0];
  return f;
}
export function zileMontaj(data: string, pana = ''): string[] {
  if (!data) return []; const l: string[] = [], d = new Date(`${data}T12:00:00Z`); for (let i = 0; i < 400; i++) { const z = d.toISOString().slice(0, 10); if (i && z > (pana || data)) break; l.push(z); d.setUTCDate(d.getUTCDate() + 1); } return l;
}
export const scurta = (z: string) => z ? new Date(`${z}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
export const candMontaj = (m: Pick<MontajForm, 'data' | 'pana_la' | 'ora_start' | 'ora_stop'>) => !m.data ? 'Fără dată' : [m.pana_la ? `${scurta(m.data)} – ${scurta(m.pana_la)}` : scurta(m.data), m.ora_start && (m.ora_stop ? `${m.ora_start}–${m.ora_stop}` : `de la ${m.ora_start}`)].filter(Boolean).join(', ');
/** Grupele listei: întâi ce este în lucru sau întârziat, apoi pe zile, la urmă cele fără dată. */
export function grupeMontaj<T extends Pick<RandMontaj, 'stare' | 'data' | 'pana_la'>>(l: readonly T[], azi: string): { id: string; nume: string; randuri: T[] }[] {
  const g: { id: string; nume: string; randuri: T[] }[] = [['lucru', 'În lucru'], ['intarziate', 'Întârziate'], ['azi', 'Azi'], ['urmeaza', 'Urmează'], ['fara', 'Fără dată'], ['terminate', 'Terminate']].map(([id, nume]) => ({ id, nume, randuri: [] }));
  for (const m of l) g.find(x => x.id === (m.stare === 'terminat' ? 'terminate' : m.stare === 'in_lucru' ? 'lucru' : !m.data ? 'fara' : (m.pana_la || m.data) < azi ? 'intarziate' : m.data <= azi ? 'azi' : 'urmeaza'))!.randuri.push(m);
  for (const x of g) x.randuri.sort((a, b) => a.data.localeCompare(b.data)); return g.filter(x => x.randuri.length);
}
/** Poziția primită de la telefon, verificată pe server. */
export function verificaLoc(v: unknown): LocGeo | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, lat = Number(r.lat), lon = Number(r.lon); if (r.lat === undefined || r.lat === null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !lat && !lon) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6, adresa: String(r.adresa ?? '').replace(/\s+/g, ' ').trim().slice(0, 600), precizie: Math.max(0, Math.min(1e5, Math.round(Number(r.precizie) || 0))) };
}
export const locDin = (r: Record<string, unknown>, p = ''): LocGeo | null => verificaLoc({ lat: r[`${p}lat`] || undefined, lon: r[`${p}lon`], adresa: r[`${p}adresa`], precizie: r[`${p}precizie`] });
export const textLoc = (l: Pick<LocGeo, 'lat' | 'lon'>) => `${l.lat.toFixed(6)}, ${l.lon.toFixed(6)}`;
