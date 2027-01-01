import { areLocal, citesteLocal, SETARI_LOCAL, type Regim, type SetariLocal } from './local';

/** Cei doi din cloud se plătesc; „local” este modelul de pe calculatorul firmei. */
export type Cloud = 'claude' | 'openai';
export type Furnizor = Cloud | 'local';
export type Atentie = 'low' | 'medium' | 'high';
/** Prețuri în USD pentru un milion de tokeni. `cit` este prețul contextului recitit din memoria furnizorului. */
export type Model = { id: string; nume: string; intrare: number; iesire: number; cit: number };
export const FURNIZORI: Record<Cloud, { nume: string; firma: string; cheie: string; pagina: string }> = {
  claude: { nume: 'Claude', firma: 'Anthropic', cheie: 'sk-ant-', pagina: 'platform.claude.com' },
  openai: { nume: 'ChatGPT', firma: 'OpenAI', cheie: 'sk-', pagina: 'platform.openai.com' },
};
export const numeFurnizor = (f: string) => f === 'local' ? 'AI local' : FURNIZORI[f as Cloud]?.nume || 'AI';
/** Prețuri publice verificate la DATA_PRETURI; administratorul le poate corecta sau poate scrie alt model. */
export const DATA_PRETURI = '2026-12-29';
export const MODELE: Record<Cloud, Model[]> = {
  claude: [{ id: 'claude-opus-5-6', nume: 'Claude Opus 5.6', intrare: 4, iesire: 20, cit: .2 }, { id: 'claude-sonnet-5-6', nume: 'Claude Sonnet 5.6', intrare: 2, iesire: 10, cit: .1 }],
  openai: [{ id: 'gpt-6.1-sol', nume: 'GPT-6.1 Sol', intrare: 2, iesire: 10, cit: .1 }, { id: 'gpt-6.1-terra', nume: 'GPT-6.1 Terra', intrare: 1, iesire: 5, cit: .05 }],
};
export const MODEL_IMAGINE = { id: 'gpt-image-2.5-flare', text: 5, imagine: 8, iesire: 30 };
export const CAUTARE_WEB = .01, CAUTARI_MAX = 4, IESIRE_MAX = 24000;
/** Cât scrie de obicei un răspuns, până când există răspunsuri proprii după care se socotește. */
export const IESIRE_OBISNUITA: Record<Atentie, number> = { low: 3500, medium: 6000, high: 10000 };
export type Consum = { intrare: number; iesire: number; scris: number; citit: number; cautari: number };
export const CONSUM_ZERO: Consum = { intrare: 0, iesire: 0, scris: 0, citit: 0, cautari: 0 };
export const aduna = (a: Consum, b: Consum): Consum => ({ intrare: a.intrare + b.intrare, iesire: a.iesire + b.iesire, scris: a.scris + b.scris, citit: a.citit + b.citit, cautari: a.cautari + b.cautari });
/** `intrare` sunt tokenii plătiți întreg; scrierea în memorie costă cu un sfert mai mult, recitirea foarte puțin. */
export const cost = (m: Model, c: Consum) => (c.intrare * m.intrare + c.scris * m.intrare * 1.25 + c.citit * m.cit + c.iesire * m.iesire) / 1e6 + c.cautari * CAUTARE_WEB;

export const tokeniText = (t: string | number) => Math.ceil((typeof t === 'number' ? t : t.length) / 2.8);
export const LATURA_MAX = 1568;
export const tokeniImagine = (l = LATURA_MAX, h = 1100) => { const k = Math.min(1, LATURA_MAX / Math.max(l, h, 1)); return Math.ceil(l * k / 28) * Math.ceil(h * k / 28); };
export const TOKENI_PAGINA = 3000;
/** Cât are voie un fișier trimis asistentului și cât au voie toate împreună. */
export const FISIER_MAX = 25 * 1048576, TOTAL_MAX = 35 * 1048576;
export type Atasament = { nume: string; tip: string; marime: number; pagini?: number; latime?: number; inaltime?: number };
export const tokeniFisier = (f: Atasament) => /^image\//.test(f.tip) ? tokeniImagine(f.latime, f.inaltime) : f.tip === 'application/pdf' ? (f.pagini || Math.max(1, Math.ceil(f.marime / 150000))) * TOKENI_PAGINA : tokeniText(Math.min(f.marime, 60000));
export type Baza = { fix: number; variabil: number; recent: boolean; iesire: number };
/** Costul înainte de trimitere: cel obișnuit și cel mai mare posibil. */
export function estimeaza(m: Model, b: Baza, intrebare: string, fisiere: Atasament[], web = false) {
  const nou = b.variabil + tokeniText(intrebare) + fisiere.reduce((s, f) => s + tokeniFisier(f), 0), c = { ...CONSUM_ZERO, scris: b.recent ? 0 : b.fix, citit: b.recent ? b.fix : 0, intrare: nou };
  const webObisnuit = web ? cost(m, { ...CONSUM_ZERO, intrare: 15000, iesire: 1500, cautari: 3 }) : 0, webMaxim = web ? cost(m, { ...CONSUM_ZERO, intrare: 60000, iesire: 4000, cautari: CAUTARI_MAX }) : 0;
  return { obisnuit: cost(m, { ...c, iesire: b.iesire }) + webObisnuit, maxim: cost(m, { ...c, scris: b.fix, citit: 0, iesire: IESIRE_MAX }) + webMaxim, intrare: b.fix + nou };
}
export type Calitate = 'low' | 'medium' | 'high';
export const CALITATI: Record<Calitate, { nume: string; tokeni: number }> = { low: { nume: 'Schiță', tokeni: 420 }, medium: { nume: 'Bună', tokeni: 1600 }, high: { nume: 'Foarte bună', tokeni: 6300 } };
export const costImagine = (c: Calitate, referinte: number, litere = 1200) => (tokeniText(litere) * MODEL_IMAGINE.text + referinte * 1500 * MODEL_IMAGINE.imagine + CALITATI[c].tokeni * MODEL_IMAGINE.iesire) / 1e6;
export const usd = (n: number | null | undefined) => n === null || n === undefined || !Number.isFinite(n) ? '—' : n > 0 && n < .005 ? 'sub 0,01 $' : `${n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;

export type SetariAI = { implicit: Cloud; model: Record<Cloud, string>; alt: Partial<Record<Cloud, Model>>; atentie: Atentie; limita: number; regim: Regim; local: SetariLocal };
export const SETARI_AI: SetariAI = { implicit: 'claude', model: { claude: MODELE.claude[0].id, openai: MODELE.openai[0].id }, alt: {}, atentie: 'medium', limita: 25, regim: 'cloud', local: SETARI_LOCAL };
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const pret = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : null; };
export function citesteSetari(v: unknown): SetariAI {
  const d = obiect(v), model = { ...SETARI_AI.model }, alt: SetariAI['alt'] = {};
  for (const f of Object.keys(FURNIZORI) as Cloud[]) {
    const a = obiect(obiect(d.alt)[f]), id = String(a.id || '').trim(), i = pret(a.intrare), o = pret(a.iesire), c = pret(a.cit);
    if (/^[\w.:-]{3,100}$/.test(id) && i && o) alt[f] = { id, nume: id, intrare: i, iesire: o, cit: c ?? i };
    const ales = String(obiect(d.model)[f] || ''); if (MODELE[f].some(m => m.id === ales) || alt[f] && ales === 'alt') model[f] = ales;
  }
  const limita = pret(d.limita), local = citesteLocal(d.local), regim = d.regim === 'local' || d.regim === 'local_intai' ? d.regim : 'cloud';
  return { implicit: d.implicit === 'openai' ? 'openai' : 'claude', model, alt, atentie: d.atentie === 'low' || d.atentie === 'high' ? d.atentie : 'medium', limita: limita ?? SETARI_AI.limita, regim: areLocal(local) ? regim : 'cloud', local };
}
export const modelul = (s: SetariAI, f: Furnizor): Model => f === 'local' ? { id: s.local.model, nume: s.local.model, intrare: 0, iesire: 0, cit: 0 } : s.model[f] === 'alt' && s.alt[f] ? s.alt[f]! : MODELE[f].find(m => m.id === s.model[f]) || MODELE[f][0];
/** Cu cine are voie să lucreze firma, după regimul ales de administrator și ce este conectat. */
export const permisi = (s: SetariAI, chei: Record<Cloud, string>): Furnizor[] => [...(s.regim !== 'cloud' && areLocal(s.local) ? ['local' as const] : []), ...(s.regim === 'local' ? [] : (Object.keys(FURNIZORI) as Cloud[]).filter(f => chei[f]))];
export const permisiImagini = (s: SetariAI, chei: Record<Cloud, string>): Furnizor[] => [...(s.local.imagini && (s.regim !== 'cloud' || !areLocal(s.local)) ? ['local' as const] : []), ...(chei.openai && s.regim !== 'local' ? ['openai' as const] : [])];
