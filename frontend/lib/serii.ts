/** Seriile de numere. Regula de aici este aceeași cu cea din `kit/pb_hooks/serii.js`, care dă efectiv numerele. */
export type Serie = { model: string; cifre: number; start: number; an?: number };
export type TipSerie = 'comenzi' | 'cereri' | 'avize';
export type Serii = Record<TipSerie, Serie>;
export const SERII_IMPLICITE: Serii = { comenzi: { model: 'CMD-{AN}-{NR}', cifre: 4, start: 1 }, cereri: { model: 'C-{AN}-{NR}', cifre: 4, start: 1 }, avize: { model: 'AV-{NR}', cifre: 5, start: 1 } };
const MODEL = /^([A-Za-z0-9._-]*)(\{AN\}([A-Za-z0-9._-]*))?\{NR\}$/;
export type ParteSerie = { inainte: string; cuAn: boolean; dupa: string };
export const desface = (model: string): ParteSerie => { const m = model.match(MODEL); return m ? { inainte: m[1], cuAn: !!m[2], dupa: m[3] || '' } : { inainte: '', cuAn: false, dupa: '' }; };
export const compune = ({ inainte, cuAn, dupa }: ParteSerie) => { const curat = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 20); return `${curat(inainte)}${cuAn ? `{AN}${curat(dupa)}` : ''}{NR}`; };
export const exempluSerie = (s: Serie, n = s.start, an = new Date().getFullYear()) => s.model.replace('{AN}', String(an)).replace('{NR}', String(n).padStart(s.cifre, '0'));
/** Aduce la forma corectă ce vine din formular; întoarce mesajul de eroare când seria nu poate fi folosită. */
export function curataSerii(v: unknown): { serii?: Serii; eroare?: string } {
  const x = (v && typeof v === 'object' ? v : {}) as Record<string, Partial<Serie> | undefined>, serii = {} as Serii, an = new Date().getFullYear();
  for (const t of Object.keys(SERII_IMPLICITE) as TipSerie[]) {
    const s = { ...SERII_IMPLICITE[t], ...x[t] }, cifre = Number(s.cifre), start = Number(s.start);
    if (typeof s.model !== 'string' || !MODEL.test(s.model) || s.model.length > 60) return { eroare: 'Numerele pot conține numai litere, cifre, punct, liniuță și „_”.' };
    if (!Number.isInteger(cifre) || cifre < 1 || cifre > 10) return { eroare: 'Numărul are între 1 și 10 cifre.' };
    if (!Number.isInteger(start) || start < 1 || String(start).length > 10) return { eroare: 'Primul număr trebuie să fie cel puțin 1.' };
    serii[t] = { model: s.model, cifre, start, an };
  }
  const modele = (['comenzi', 'cereri', 'avize'] as const).map(t => serii[t].model);
  if (new Set(modele).size < 3) return { eroare: 'Comenzile, cererile și avizele au nevoie de numere diferite între ele. Pune în fața unora o literă, de exemplu „C-” la cereri.' };
  return { serii };
}
