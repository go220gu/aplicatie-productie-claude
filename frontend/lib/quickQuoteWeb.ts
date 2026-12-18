import { restoreQuoteWebPrice, quoteSourceUrl, type QuoteSource } from './quickQuoteSources';
import { catalogName, type QuickDraft } from './quickQuotes';

export function wantsQuoteWebPrices(prompt: unknown, rules: { webPrices: boolean; custom: { text: string; enabled: boolean }[] }): boolean {
  const request = catalogName(typeof prompt === 'string' ? prompt : '');
  if (/\bnu\s+(?:mai\s+)?(?:cauta|folosi|utiliza)\b.{0,80}\b(?:internet|net|online|web)\b/.test(request) || /\bfara\b.{0,30}\b(?:internet|net|online|web)\b/.test(request)) return false;
  const text = catalogName([typeof prompt === 'string' ? prompt : '', ...rules.custom.filter(rule => rule.enabled).map(rule => rule.text)].join(' '));
  return rules.webPrices || /(?:pret|cost|price)/.test(text) && /(?:\binternet\b|\bnet\b|\bonline\b|\bweb\b|furnizor.*caut|caut.*furnizor)/.test(text);
}
/** Only prices backed by URLs actually returned by web search can enter the estimate. */
export function applyQuoteWebPrices(draft: QuickDraft, proposal: Record<string, unknown>, sources: QuoteSource[]): QuickDraft {
  const known = new Set(sources.map(source => quoteSourceUrl(source.url))), rawItems = Array.isArray(proposal.items) ? proposal.items : [];
  return { ...draft, items: draft.items.map((item, itemIndex) => ({ ...item, rows: item.rows.map((row, rowIndex) => {
    const raw = rawItems[itemIndex]?.rows?.[rowIndex], price = restoreQuoteWebPrice({ ...raw?.webPrice, checkedAt: new Date().toISOString() });
    if (!price || !known.has(price.url)) return row;
    const normalizeUnit = (unit: string) => catalogName(unit.replace(/m²|m2/gi, 'mp'));
    const sameUnit = normalizeUnit(price.unit) === normalizeUnit(row.unit);
    if (row.priceSource === 'manual' || row.price !== null || !sameUnit || price.vat !== 'excluded') return { ...row, webPrice: price };
    return { ...row, webPrice: price, price: price.price, currency: price.currency, priceSource: 'web' as const };
  }) })) };
}
