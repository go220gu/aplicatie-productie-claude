export type QuoteSource = { url: string; title: string };
export type QuoteWebPrice = QuoteSource & { price: number; currency: 'EUR' | 'RON'; unit: string; vat: 'excluded' | 'included' | 'unknown'; checkedAt: string };
export function quoteSourceUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function restoreQuoteSources(value: unknown): QuoteSource[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(0, 100).flatMap(raw => {
    if (!raw || typeof raw !== 'object') return [];
    const data = raw as Record<string, unknown>, url = quoteSourceUrl(data.url);
    if (!url || seen.has(url)) return [];
    seen.add(url); return [{ url, title: typeof data.title === 'string' && data.title.trim() ? data.title.slice(0, 250) : new URL(url).hostname }];
  });
}
export function quoteResponseSources(response: Record<string, unknown>): QuoteSource[] {
  const sources: unknown[] = [];
  for (const raw of Array.isArray(response.output) ? response.output : []) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (item.type === 'web_search_call') {
      const action = item.action as Record<string, unknown> | undefined;
      if (Array.isArray(action?.sources)) sources.push(...action.sources);
      if (action?.url) sources.push({ url: action.url });
    }
    if (item.type === 'message') for (const content of Array.isArray(item.content) ? item.content : []) {
      if (Array.isArray(content?.annotations)) for (const annotation of content.annotations) if (annotation.type === 'url_citation') sources.push(annotation);
    }
  }
  return restoreQuoteSources(sources);
}
export function restoreQuoteWebPrice(value: unknown): QuoteWebPrice | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const data = value as Record<string, unknown>, url = quoteSourceUrl(data.url);
  if (!url || typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0 || data.price > 1e9 || !['EUR', 'RON'].includes(String(data.currency)) || typeof data.unit !== 'string' || !data.unit.trim()) return undefined;
  return { url, title: typeof data.title === 'string' ? data.title.slice(0, 250) : new URL(url).hostname, price: data.price, currency: data.currency as 'EUR' | 'RON', unit: data.unit.trim().slice(0, 30), vat: data.vat === 'excluded' || data.vat === 'included' ? data.vat : 'unknown', checkedAt: typeof data.checkedAt === 'string' ? data.checkedAt.slice(0, 30) : '' };
}
