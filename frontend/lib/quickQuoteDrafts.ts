import { restoreQuickDraft, type QuickDraft, type QuoteMessage } from './quickQuotes';
import { restoreQuoteRules, type QuickQuoteRules } from './quickQuoteRules';
import { restoreQuoteSources } from './quickQuoteSources';
import { restoreQuoteUsage } from './quickQuoteUsage';
import { restoreQuoteImages, type QuoteImage } from './quickQuoteImages';
import type { Currency } from './standardProducts';

export type QuoteCosts = { total: number; requests: number; unknown: number };
export type QuoteSnapshot = { draft: QuickDraft; history: QuoteMessage[]; currency: Currency; rate: number; costs: QuoteCosts; rules: QuickQuoteRules; prompt: string; images?: QuoteImage[] };
export type SavedQuickDraft = { id: string; name: string; updatedAt: string; snapshot: QuoteSnapshot };
export const quoteDraftLibraryKey = (userId: string) => `quick-quotes-library-v1-${userId}`;
export const quoteRulesKey = (userId: string) => `quick-quotes-rules-v1-${userId}`;
export function restoreQuoteSnapshot(value: unknown): QuoteSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Draft invalid.');
  const data = value as Record<string, unknown>;
  const history: QuoteMessage[] = (Array.isArray(data.history) ? data.history : []).slice(-12).flatMap(raw => {
    if (!raw || typeof raw !== 'object') return [];
    const entry = raw as QuoteMessage;
    return ['user', 'assistant'].includes(entry.role) && typeof entry.text === 'string' ? [{ role: entry.role, text: entry.text.slice(0, 12000), usage: restoreQuoteUsage(entry.usage), sources: restoreQuoteSources(entry.sources), costUnavailable: entry.costUnavailable === true, ...(typeof entry.imageId === 'string' ? { imageId: entry.imageId.slice(0, 80) } : {}) }] : [];
  });
  const fallback = history.filter(entry => entry.role === 'assistant' && (entry.usage || entry.costUnavailable)).reduce((sum, entry) => ({ total: sum.total + (entry.usage?.estimatedUsd ?? 0), requests: sum.requests + 1, unknown: sum.unknown + (entry.usage?.estimatedUsd == null || entry.usage.partial ? 1 : 0) }), { total: 0, requests: 0, unknown: 0 });
  const costs = data.costs as QuoteCosts | undefined;
  return { draft: restoreQuickDraft(data.draft), history, currency: data.currency === 'RON' ? 'RON' : 'EUR', rate: typeof data.rate === 'number' && Number.isFinite(data.rate) && data.rate > 0 ? data.rate : 4.97,
    costs: costs && Number.isFinite(costs.total) && costs.total >= 0 && Number.isSafeInteger(costs.requests) && costs.requests >= 0 && Number.isSafeInteger(costs.unknown) && costs.unknown >= 0 && costs.unknown <= costs.requests ? { total: costs.total, requests: costs.requests, unknown: costs.unknown } : fallback,
    rules: restoreQuoteRules(data.rules), prompt: typeof data.prompt === 'string' ? data.prompt.slice(0, 16000) : '', images: restoreQuoteImages(data.images) };
}
/** All named drafts share one atomic localStorage write; a quota failure keeps the old library. */
export function readQuoteDraftLibrary(storage: Pick<Storage, 'getItem'>, userId: string): SavedQuickDraft[] {
  const raw = JSON.parse(storage.getItem(quoteDraftLibraryKey(userId)) || '[]');
  if (!Array.isArray(raw) || raw.length > 50) throw new Error('Lista de drafturi este invalidă.');
  const ids = new Set<string>();
  return raw.map(entry => {
    if (!entry || typeof entry.id !== 'string' || ids.has(entry.id) || typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.updatedAt !== 'string' || !Number.isFinite(Date.parse(entry.updatedAt))) throw new Error('Un draft salvat este invalid.');
    ids.add(entry.id);
    return { id: entry.id.slice(0, 80), name: entry.name.slice(0, 120), updatedAt: entry.updatedAt, snapshot: restoreQuoteSnapshot(entry.snapshot) };
  });
}
export function saveQuoteDraft(storage: Pick<Storage, 'getItem' | 'setItem'>, userId: string, name: string, snapshot: QuoteSnapshot, id?: string): SavedQuickDraft {
  if (!name.trim()) throw new Error('Dă un nume draftului.');
  const library = readQuoteDraftLibrary(storage, userId);
  if (!id && library.length >= 50) throw new Error('Ai 50 de drafturi salvate. Șterge un draft înainte să adaugi altul.');
  const saved = { id: id || crypto.randomUUID(), name: name.trim().slice(0, 120), updatedAt: new Date().toISOString(), snapshot: restoreQuoteSnapshot(snapshot) };
  const next = [saved, ...library.filter(entry => entry.id !== saved.id)];
  if (next.length > 50) throw new Error('Ai atins limita de 50 de drafturi.');
  storage.setItem(quoteDraftLibraryKey(userId), JSON.stringify(next));
  return saved;
}
export function deleteQuoteDraft(storage: Pick<Storage, 'getItem' | 'setItem'>, userId: string, id: string): void {
  storage.setItem(quoteDraftLibraryKey(userId), JSON.stringify(readQuoteDraftLibrary(storage, userId).filter(entry => entry.id !== id)));
}
