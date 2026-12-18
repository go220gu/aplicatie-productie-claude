export type QuoteUsage = {
  model: string; responseId: string; inputTokens: number; outputTokens: number; cachedTokens: number;
  cacheWriteTokens: number; webSearchCalls?: number; partial?: boolean; estimatedUsd: number | null; pricingDate: string;
};
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
const count = (value: unknown): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
/** Published Standard rates, checked 2026-10-29. Output tokens already include reasoning. */
export function quoteResponseUsage(response: unknown): QuoteUsage {
  const data = object(response), usage = object(data.usage), details = object(usage.input_tokens_details);
  const input = count(usage.input_tokens), output = count(usage.output_tokens), cached = count(details.cached_tokens) ?? 0, writes = count(details.cache_write_tokens) ?? 0;
  const writeDetails = object(details.cache_write_tokens_details), shortWrites = count(writeDetails.ttl_30m_tokens), longWrites = count(writeDetails.ttl_12h_tokens);
  const longContext = input !== null && input > 272000;
  const model = typeof data.model === 'string' ? data.model : 'gpt-6.1-sol';
  const knownModel = model === 'gpt-6.1-sol' || model.startsWith('gpt-6.1-sol-');
  const webSearchCalls = Array.isArray(data.output) ? data.output.filter(raw => { const item = object(raw); return item.type === 'web_search_call' && (!object(item.action).type || object(item.action).type === 'search'); }).length : 0;
  let estimatedUsd: number | null = null;
  if (knownModel && input !== null && output !== null && cached + writes <= input && (data.service_tier === undefined || data.service_tier === 'default')) {
    const inputRate = longContext ? 4 : 2, outputRate = longContext ? 15 : 10, cachedRate = longContext ? 0.2 : 0.1;
    const splitValid = shortWrites !== null && longWrites !== null && shortWrites + longWrites === writes;
    const writeCost = splitValid ? (shortWrites * 1.25 + longWrites * 2.5) * inputRate : writes * 1.25 * inputRate;
    estimatedUsd = ((input - cached - writes) * inputRate + cached * cachedRate + writeCost + output * outputRate) / 1e6 + webSearchCalls * 0.01;
  }
  return { model, responseId: typeof data.id === 'string' ? data.id : '', inputTokens: input ?? 0, outputTokens: output ?? 0, cachedTokens: cached, cacheWriteTokens: writes, webSearchCalls, estimatedUsd, pricingDate: '2026-10-29' };
}
export function restoreQuoteUsage(value: unknown): QuoteUsage | undefined {
  const data = object(value);
  if (typeof data.model !== 'string' || typeof data.pricingDate !== 'string') return undefined;
  return { model: data.model.slice(0, 100), responseId: typeof data.responseId === 'string' ? data.responseId.slice(0, 150) : '',
    inputTokens: count(data.inputTokens) ?? 0, outputTokens: count(data.outputTokens) ?? 0, cachedTokens: count(data.cachedTokens) ?? 0, cacheWriteTokens: count(data.cacheWriteTokens) ?? 0, webSearchCalls: count(data.webSearchCalls) ?? 0,
    estimatedUsd: typeof data.estimatedUsd === 'number' && Number.isFinite(data.estimatedUsd) && data.estimatedUsd >= 0 ? data.estimatedUsd : null, partial: data.partial === true, pricingDate: data.pricingDate.slice(0, 10) };
}
export function combineQuoteUsage(first: QuoteUsage | undefined, next: QuoteUsage): QuoteUsage {
  if (!first) return next;
  return { ...next, inputTokens: first.inputTokens + next.inputTokens, outputTokens: first.outputTokens + next.outputTokens, cachedTokens: first.cachedTokens + next.cachedTokens, cacheWriteTokens: first.cacheWriteTokens + next.cacheWriteTokens, webSearchCalls: (first.webSearchCalls || 0) + (next.webSearchCalls || 0), estimatedUsd: first.estimatedUsd === null || next.estimatedUsd === null ? null : first.estimatedUsd + next.estimatedUsd };
}
export function usdCost(value: number): string { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 6 }).format(value); }
