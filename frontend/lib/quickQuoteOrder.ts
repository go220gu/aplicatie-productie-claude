import { restoreQuickDraft, type QuickDraft, type QuoteCatalog } from './quickQuotes';

export type QuoteOrderTransfer = { version: 1; id: string; userId: string; createdAt: string; draft: QuickDraft; rate: number; formats: Record<string, string>; records: { itemId: string; articleId: string; estimateId: string }[] };
const id = () => crypto.randomUUID().replaceAll('-', '').slice(0, 15);
const recordId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{15}$/.test(value);
export const quoteOrderKey = (userId: string, transferId: string) => `quick-quote-order-v1-${userId}-${transferId}`;
export function prepareQuoteOrder(draft: QuickDraft, userId: string, rate: number, catalog: QuoteCatalog): QuoteOrderTransfer {
  const clean = restoreQuickDraft(draft);
  if (!recordId(clean.clientRef)) throw new Error('Selectează clientul din baza de date înainte de transfer.');
  if (!clean.items.length || clean.items.some(item => !item.name.trim())) throw new Error('Completează denumirile produselor înainte de transfer.');
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Completează cursul EUR/RON.');
  if (clean.items.some(item => item.rows.some(row => !row.name.trim() || !row.unit.trim()))) throw new Error('Completează denumirea și unitatea consumurilor înainte de transfer.');
  return { version: 1, id: id(), userId, createdAt: new Date().toISOString(), draft: clean, rate,
    formats: Object.fromEntries(catalog.formats.map(f => [f.id, f.nume])), records: clean.items.map(item => ({ itemId: item.id, articleId: id(), estimateId: id() })) };
}
export function storeQuoteOrder(storage: Pick<Storage, 'setItem'>, transfer: QuoteOrderTransfer) {
  const json = JSON.stringify(transfer); if (json.length > 1500000) throw new Error('Estimarea este prea mare pentru transfer.');
  storage.setItem(quoteOrderKey(transfer.userId, transfer.id), json);
}
export function readQuoteOrder(storage: Pick<Storage, 'getItem'>, userId: string, transferId: string): QuoteOrderTransfer {
  if (!recordId(transferId)) throw new Error('Transfer AI invalid.');
  const raw = storage.getItem(quoteOrderKey(userId, transferId));
  if (!raw || raw.length > 1500000) throw new Error('Transferul AI nu mai este disponibil în această filă. Revino la cotație și apasă din nou Transformă în comandă.');
  const value = JSON.parse(raw) as QuoteOrderTransfer;
  if (value.version !== 1 || value.id !== transferId || value.userId !== userId || !Array.isArray(value.records)) throw new Error('Transfer AI invalid sau al altui utilizator.');
  value.draft = restoreQuickDraft(value.draft);
  if (!recordId(value.draft.clientRef) || !value.draft.items.length || value.records.length !== value.draft.items.length || !Number.isFinite(value.rate) || value.rate <= 0) throw new Error('Date de transfer incomplete.');
  const ids = new Set([value.id]);
  for (const item of value.draft.items) {
    const rows = value.records.filter(r => r.itemId === item.id); if (rows.length !== 1) throw new Error('Articole de transfer invalide.');
    for (const key of ['articleId', 'estimateId'] as const) { const next = rows[0][key]; if (!recordId(next) || ids.has(next)) throw new Error('Identificatori de transfer invalizi.'); ids.add(next); }
  }
  if (!value.formats || typeof value.formats !== 'object' || Object.values(value.formats).some(name => typeof name !== 'string' || name.length > 300)) throw new Error('Formate de transfer invalide.');
  return value;
}
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function quoteOrderDefaults(transfer: QuoteOrderTransfer, statuses: { slug: string; nume: string }[], priorities: { slug: string; nume: string }[], agents: { id: string; user_account?: string }[], now = new Date()) {
  const status = statuses.find(s => normalized(s.nume) === 'necesarpreturi' || normalized(s.slug) === 'necesarpreturi');
  const priority = priorities.find(p => ['standard', 'normala', 'normal'].includes(normalized(p.nume)) || ['standard', 'normal', 'medie'].includes(normalized(p.slug)));
  const agent = agents.filter(a => a.user_account === transfer.userId);
  return { title: transfer.draft.items.map(item => item.name).join(' / ').slice(0, 250), client: transfer.draft.client, clientRef: transfer.draft.clientRef!, agentId: agent.length === 1 ? agent[0].id : '', status: status?.slug || '', priority: priority?.slug || '', deadline: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    details: [transfer.draft.description, ...transfer.draft.items.map(item => `${item.name}\n${item.description}`), ...transfer.draft.assumptions.map(a => `De verificat: ${a}`)].filter(Boolean).join('\n\n'),
    lines: transfer.draft.items.map((item, index) => ({ id: index + 1, denumire: item.name, cantitate: item.quantity && item.quantity > 0 ? item.quantity : 1, um: item.unit || 'buc', descriere: item.description.split(/\n\s*\n/)[0].slice(0, 300) })) };
}
export function quoteOrderEstimates(transfer: QuoteOrderTransfer) {
  return transfer.draft.items.map(item => {
    const ids = transfer.records.find(r => r.itemId === item.id)!;
    const rows = (kind: 'materiale' | 'procese' | 'ambalare') => item.rows.filter(row => row.kind === kind).map(row => ({ id: row.id, tip: kind === 'materiale' ? 'material' : kind === 'procese' ? 'proces' : 'ambalare', nume: row.name, format: row.formatId ? transfer.formats[row.formatId] || row.formatProposal?.name || '' : row.formatProposal?.name || '', cantitate_necesara: row.quantity, um: row.unit, pret_unitar: row.price, moneda: row.currency, total_cost: row.price !== null && row.quantity !== null ? row.price * row.quantity : null,
      catalog_id: row.catalogId, format_id: row.formatId, format_proposal: row.formatProposal, fixed: row.fixed, layout: row.layout, estimate_margin: row.estimateMargin, price_source: row.priceSource, status_aprov: 'necomandat' }));
    return { article: { id: ids.articleId, comanda_id: transfer.id, nume: item.name, tiraj: item.quantity && item.quantity > 0 ? item.quantity : 1, descriere: item.description },
      estimate: { id: ids.estimateId, comanda_id: transfer.id, articol_id: ids.articleId, nume_varianta: 'Estimare AI', selectata: true, descriere_tehnica: item.description, json_materiale: rows('materiale'), json_procese: rows('procese'), json_ambalare: rows('ambalare'), setari_financiare: { curs: transfer.rate, marja: item.markup, tva: false, tiraj: item.quantity && item.quantity > 0 ? item.quantity : 1 },
        formula_config: transfer.draft.pricing ? { ai_pricing: transfer.draft.pricing } : undefined } };
  });
}
type RecordData = Record<string, unknown> & { id: string };
type TransferDb = { collection: (name: string) => { getOne: (id: string) => Promise<RecordData>; create: (data: Record<string, unknown>) => Promise<RecordData>; update: (id: string, data: Record<string, unknown>) => Promise<RecordData> } };
/** Fixed IDs make retries safe after partial writes or a lost response, without deleting a created order. */
export async function saveQuoteOrder(db: TransferDb, transfer: QuoteOrderTransfer, order: Record<string, unknown>) {
  const ensure = async (collection: string, data: RecordData) => {
    const matches = (existing: RecordData) => ['comanda_id', 'articol_id'].every(key => !data[key] || existing[key] === data[key]) && (collection !== 'comenzi' || Array.isArray(existing.elemente_oferta) && existing.elemente_oferta.some(line => line.ai_transfer_id === transfer.id && line.ai_transfer_user === transfer.userId));
    try { const existing = await db.collection(collection).getOne(data.id); if (!matches(existing)) throw new Error('Identificator deja folosit pentru alte date.'); return collection === 'comenzi' ? await db.collection(collection).update(data.id, data) : existing; }
    catch (error) { if ((error as { status?: number }).status !== 404) throw error; }
    try { return await db.collection(collection).create(data); }
    catch (error) { try { const existing = await db.collection(collection).getOne(data.id); if (matches(existing)) return existing; } catch { /* Keep the original save error. */ } throw error; }
  };
  const lines = Array.isArray(order.elemente_oferta) ? order.elemente_oferta.map(line => ({ ...line, ai_transfer_id: transfer.id, ai_transfer_user: transfer.userId })) : [];
  const record = await ensure('comenzi', { ...order, curs_la_data_comenzii: transfer.rate, elemente_oferta: lines, id: transfer.id });
  try { for (const entry of quoteOrderEstimates(transfer)) { await ensure('estimari_articole', entry.article); await ensure('estimari', entry.estimate); } }
  catch { throw new Error('Comanda a fost creată, dar transferul consumurilor nu s-a încheiat. Apasă din nou Salvează pentru a continua; nu se va crea o comandă duplicată.'); }
  return record;
}
