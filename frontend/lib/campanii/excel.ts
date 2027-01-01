import { normalizeaza } from '../hartaText';

/** Ce poate lua aplicația dintr-un tabel. Adresa se poate aduna din mai multe coloane. */
export const CAMPURI_EXCEL = { '': 'Nu se importă', denumire: 'Denumire', adresa: 'Adresă', localitate: 'Localitate', judet: 'Județ', coordonate: 'Coordonate (ambele)', lat: 'Latitudine', lon: 'Longitudine', contact: 'Persoană de contact', telefon: 'Telefon', note: 'Observații' } as const;
/** `nou`: o informație pentru care se creează un câmp la import; `camp:<id>`: un câmp propriu care există deja. */
export type CampExcel = keyof typeof CAMPURI_EXCEL | 'nou' | `camp:${string}`;
export type Foaie = { nume: string; randuri: string[][] };
export type RandImport = { denumire: string; adresa: string; coordonate: string; contact: string; telefon: string; note: string; extra: Record<string, string> };
const celula = (v: unknown): string => v === null || v === undefined ? '' : v instanceof Date ? v.toLocaleDateString('ro-RO') : String(v).replace(/\s+/g, ' ').trim();
const curata = (r: unknown[][]): string[][] => { const l = r.map(x => Array.from(x, celula)).filter(x => x.some(Boolean)), n = Math.min(60, Math.max(0, ...l.map(x => x.reduce((m, v, i) => v ? i + 1 : m, 0)))); return l.map(x => Array.from({ length: n }, (_, i) => x[i] || '')); };
export const dinText = (t: string): Foaie => ({ nume: 'Tabel lipit', randuri: curata(t.split(/\r?\n/).map(l => l.split('\t'))) });
/** Citește .xlsx, .xls sau .csv pe calculatorul omului; pe server ajung numai rândurile alese. */
export async function citesteTabel(f: File): Promise<Foaie[]> {
  if (!/\.(xlsx|xlsm|xls|csv)$/i.test(f.name)) throw Error('Alege un fișier Excel (.xlsx, .xls) sau .csv.'); if (f.size > 10e6) throw Error('Fișierul poate avea cel mult 10 MB.'); const X = await import('xlsx'), b = await f.arrayBuffer(); let w;
  try { if (/\.csv$/i.test(f.name)) { let t: string; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1250').decode(b); } w = X.read(t.replace(/^\ufeff/, ''), { type: 'string', raw: true }); } else w = X.read(b, { type: 'array', cellFormula: false, cellDates: true }); } catch { throw Error('Fișierul nu poate fi citit. Verifică dacă se deschide în Excel și nu are parolă.'); }
  const foi = w.SheetNames.map(nume => ({ nume, randuri: curata(X.utils.sheet_to_json<unknown[]>(w.Sheets[nume], { header: 1, raw: true, blankrows: false })) })).filter(x => x.randuri.length); if (!foi.length) throw Error('Fișierul nu conține date.'); return foi;
}
const NUME: [CampExcel, RegExp][] = [['coordonate', /coordonat|^gps|lat ?lon|geo/], ['lat', /^lat/], ['lon', /^(lon|lng)/], ['telefon', /telefon|^tel|mobil|phone/], ['contact', /contact|responsabil|persoan|manager|gestionar/], ['judet', /judet|^jud|county/], ['localitate', /localitat|oras|municipi|^city/], ['adresa', /adres|strad|address/], ['denumire', /denumir|^nume|magazin|locati|punct|filial|unitat|store|name|sucursal/], ['note', /observat|^note|detalii|mentiun/]];
const TEL = /^(\+?4?0?[ .-]?)?[237]\d{2}[ .-]?\d{3}[ .-]?\d{3}$/, COORD = /^-?\d{2}[.,]\d{3,}\s*[,; ]\s*-?\d{2}[.,]\d{3,}$/;
/** Primul rând este cap de tabel dacă seamănă cu niște titluri, nu cu date. */
export const areTitluri = (r: readonly string[][]) => { const p = r[0] || []; return p.filter(x => x && NUME.some(([, e]) => e.test(normalizeaza(x)))).length >= 2 && !p.some(x => TEL.test(x) || COORD.test(x) || /^\d{2}[.,]\d{3,}$/.test(x)); };
/** Propunerea de la care pornește omul: întâi după titlu, apoi după cum arată datele. */
export function ghiceste(r: readonly string[][], titluri: boolean, proprii: readonly { id: string; nume: string }[] = []): CampExcel[] {
  const n = r[0]?.length || 0, date = (titluri ? r.slice(1) : r).slice(0, 40), c: CampExcel[] = Array(n).fill(''), luat = (x: CampExcel) => c.includes(x), col = (i: number) => date.map(x => x[i]).filter(Boolean);
  if (titluri) for (let i = 0; i < n; i++) { const x = proprii.find(p => normalizeaza(p.nume) === normalizeaza(r[0][i])); if (x && !luat(`camp:${x.id}`)) c[i] = `camp:${x.id}`; }
  // „Nr. magazin” sau „Cod locație” este un număr al clientului, nu denumirea.
  const numar = (i: number) => /^(nr|numar|cod|id|no)\b/.test(normalizeaza(r[0][i]));
  if (titluri) for (const [camp, e] of NUME) for (let i = 0; i < n; i++) if (!c[i] && !luat(camp) && e.test(normalizeaza(r[0][i])) && !(camp === 'denumire' && numar(i))) c[i] = camp;
  const multe = (i: number, t: (v: string) => boolean) => { const v = col(i); return v.length > 0 && v.filter(t).length >= v.length * .7; };
  for (let i = 0; i < n; i++) { if (c[i]) continue; if (!luat('coordonate') && !luat('lat') && multe(i, v => COORD.test(v))) c[i] = 'coordonate'; else if (!luat('telefon') && multe(i, v => TEL.test(v))) c[i] = 'telefon'; else if (!luat('coordonate') && multe(i, v => /^\d{2}[.,]\d{3,}$/.test(v))) { const m = parseFloat(col(i)[0].replace(',', '.')); if (m > 43 && m < 49 && !luat('lat')) c[i] = 'lat'; else if (m > 20 && m < 30 && !luat('lon')) c[i] = 'lon'; } else if (!luat('adresa') && !luat('localitate') && multe(i, v => /(^|\s)(str|bd|bdul|blvd|calea|sos|strada|bulevardul|soseaua|piata|nr)[ .]/i.test(`${normalizeaza(v)} `))) c[i] = 'adresa'; }
  if (!titluri && !luat('denumire')) { const i = c.findIndex((x, k) => !x && multe(k, v => /\p{L}{3}/u.test(v))); if (i >= 0) c[i] = 'denumire'; } return c;
}
const telefon = (t: string) => /^[237]\d{8}$/.test(t.replace(/\D/g, '')) ? `0${t.replace(/\D/g, '')}` : t;
export function randuriImport(r: readonly string[][], titluri: boolean, campuri: readonly CampExcel[]): RandImport[] {
  return (titluri ? r.slice(1) : r).map(x => { const v = (c: CampExcel) => campuri.flatMap((k, i) => k === c && x[i] ? [x[i]] : []).join(', '), jud = v('judet'), loc = v('localitate'), adresa = [v('adresa'), loc, jud && normalizeaza(jud) !== normalizeaza(loc) ? /^(jud|sector|bucuresti)/.test(normalizeaza(jud)) ? jud : `jud. ${jud}` : ''].filter(Boolean).join(', '), lat = v('lat'), lon = v('lon'); return { denumire: v('denumire') || loc, adresa, coordonate: v('coordonate') || (lat && lon ? `${lat.replace(',', '.')}, ${lon.replace(',', '.')}` : ''), contact: v('contact'), telefon: telefon(v('telefon')), note: v('note'), extra: Object.fromEntries([...new Set(campuri.filter(c => c.startsWith('camp:')))].map(c => [c.slice(5), v(c)]).filter(([, t]) => t)) }; }).filter(x => x.denumire || x.adresa || x.coordonate);
}
export const poateImporta = (c: readonly CampExcel[]) => !c.includes('denumire') && !c.includes('localitate') ? 'Alege coloana cu denumirea.' : !c.some(x => ['adresa', 'localitate', 'coordonate'].includes(x)) && !(c.includes('lat') && c.includes('lon')) ? 'Alege coloana cu adresa, localitatea sau coordonatele.' : c.includes('lat') !== c.includes('lon') ? 'Latitudinea și longitudinea merg împreună.' : '';
