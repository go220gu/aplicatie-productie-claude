export const BNR_RATE_URL = 'https://curs.bnr.ro/nbrfxrates.xml';
export type BnrRate = { rate: number; date: string; source: string };
export function parseBnrRate(xml: string): BnrRate {
  if (xml.length > 200000 || /<!DOCTYPE|<!ENTITY/i.test(xml) || !/<OrigCurrency>\s*RON\s*<\/OrigCurrency>/.test(xml)) throw new Error('Răspuns BNR invalid.');
  const cubes = [...xml.matchAll(/<Cube\b[^>]*\bdate=["'](\d{4}-\d{2}-\d{2})["'][^>]*>([\s\S]*?)<\/Cube>/g)].sort((a, b) => b[1].localeCompare(a[1]));
  for (const cube of cubes) {
    const matches = [...cube[2].matchAll(/<Rate\b([^>]*)>\s*(\d+(?:\.\d+)?)\s*<\/Rate>/g)].filter(match => /\bcurrency=["']EUR["']/.test(match[1]));
    if (matches.length !== 1) continue;
    const divisor = Number(matches[0][1].match(/\bmultiplier=["'](\d+)["']/)?.[1] || 1), rate = Number(matches[0][2]) / divisor;
    const date = new Date(cube[1] + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== cube[1] || !Number.isFinite(rate) || rate < 0.1 || rate > 100) throw new Error('Curs BNR invalid.');
    return { rate, date: cube[1], source: BNR_RATE_URL };
  }
  throw new Error('Cursul EUR nu a fost găsit în răspunsul BNR.');
}
export async function fetchBnrRate(transport: typeof fetch = fetch): Promise<BnrRate> {
  const response = await transport(BNR_RATE_URL, { signal: AbortSignal.timeout(10000), redirect: 'error', next: { revalidate: 3600 }, headers: { Accept: 'application/xml,text/xml' } } as RequestInit);
  if (!response.ok) throw new Error('BNR nu este disponibil momentan.');
  const text = await response.text(); return parseBnrRate(text);
}
