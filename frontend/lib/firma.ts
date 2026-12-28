export type ContBancar = { iban: string; banca: string; moneda: string };
type Firma = { conturi?: unknown; iban?: string; banca?: string } | null | undefined;
const dinText = (v: unknown) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };
/** Conturile firmei. Până la 1.5 era unul singur, scris în două câmpuri separate. */
export function conturiFirma(firma: Firma): ContBancar[] {
  const t = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n), brut = dinText(firma?.conturi), l = Array.isArray(brut) ? brut as Partial<ContBancar>[] : firma?.iban ? [{ iban: firma.iban, banca: firma.banca, moneda: 'RON' }] : [];
  return l.slice(0, 10).map(x => ({ iban: t(x?.iban, 60).toUpperCase(), banca: t(x?.banca, 120), moneda: x?.moneda === 'EUR' ? 'EUR' : x?.moneda && x.moneda !== 'RON' ? t(x.moneda, 3).toUpperCase() : 'RON' })).filter(x => x.iban);
}
