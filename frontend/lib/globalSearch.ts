import { filtruCautare } from './cautare';
import { adresaComanda } from './comercial';
import type PocketBase from 'pocketbase';
import { accesNav, NAV_ITEMS, normalizeCustomization, type UiCustomization } from './uiCustomization';

export type SearchKind = 'comanda' | 'client' | 'material' | 'page';
export type SearchResult = { id: string; recordId?: string; type: SearchKind; title: string; subtitle?: string; url: string; number?: string; status?: string };
export type SearchAccess = { orders: boolean; clients: boolean; materials: boolean };
export const SEARCH_GROUPS: { type: SearchKind; label: string }[] = [
  { type: 'comanda', label: 'Comenzi' }, { type: 'client', label: 'Clienți' },
  { type: 'material', label: 'Materiale' }, { type: 'page', label: 'Pagini' },
];
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchPages(can: (zone: string) => string, preferences?: Pick<UiCustomization, 'order' | 'hidden'>): SearchResult[] {
  const navigation = normalizeCustomization(preferences);
  return navigation.order.map(id => NAV_ITEMS.find(item => item.id === id)).filter((item): item is (typeof NAV_ITEMS)[number] => !!item)
    .filter(item => !navigation.hidden.includes(item.id) && accesNav(item, can))
    .map(item => ({ id: `page-${item.id}`, type: 'page', title: item.label, url: item.path }));
}
export function matchingPages(pages: SearchResult[], query: string) {
  const term = normalized(query.trim());
  return pages.filter(page => term.length === 1 ? normalized(page.title).split(' ').some(word => word.startsWith(term)) : normalized(page.title).includes(term));
}
export function groupedResults(results: SearchResult[]) {
  return SEARCH_GROUPS.map(group => ({ ...group, items: results.filter(result => result.type === group.type) })).filter(group => group.items.length);
}

/** Reads only. Each source keeps its own limit and failure; callers discard stale requests. */
export async function searchRecords(pb: PocketBase, query: string, access: SearchAccess, signal?: AbortSignal): Promise<{ results: SearchResult[]; errors: SearchKind[] }> {
  const term = query.trim();
  if (!term) return { results: [], errors: [] };
  const options = { requestKey: null, signal };
  const jobs: { type: SearchKind; run: () => Promise<SearchResult[]> }[] = [];
  if (access.orders) jobs.push({ type: 'comanda', run: async () => {
    const response = await pb.collection('comenzi').getList(1, 15, {
      ...options, filter: `status != "anulata" && ${filtruCautare(pb, term, ['client', 'titlu', 'ibee_id', 'numar', 'cerere_ref.numar'], '?~')}`,
      sort: '-updated', fields: 'id,client,titlu,ibee_id,numar,status,cerere_ref,expand.cerere_ref.numar', expand: 'cerere_ref',
    });
    return response.items.map(row => ({ id: row.id, type: 'comanda', title: row.titlu || 'Fără titlu', subtitle: row.client || 'Fără client', number: String(row.ibee_id ?? '') || row.numar || row.expand?.cerere_ref?.numar || '', status: row.status || '', url: adresaComanda(row as unknown as { id: string }) }));
  } });
  if (access.clients) jobs.push({ type: 'client', run: async () => {
    const response = await pb.collection('clienti').getList(1, 10, { ...options, filter: filtruCautare(pb, term, ['nume'], '?~'), sort: 'nume', fields: 'id,nume' });
    return response.items.map(row => ({ id: `client-${row.id}`, type: 'client', title: row.nume, subtitle: 'Deschide clientul în listă', url: `/clienti?client=${encodeURIComponent(row.id)}` }));
  } });
  if (access.materials) jobs.push({ type: 'material', run: async () => {
    const response = await pb.collection('materiale').getList(1, 10, { ...options, filter: filtruCautare(pb, term, ['nume'], '?~'), sort: 'nume', fields: 'id,nume,pret_unitar,moneda,unitate_masura' });
    return response.items.map(row => ({ id: `material-${row.id}`, recordId: row.id, type: 'material', title: row.nume, subtitle: row.pret_unitar != null ? `${row.pret_unitar} ${row.moneda || 'EUR'}/${row.unitate_masura || 'mp'}` : 'Magazie', url: `/magazie?material=${encodeURIComponent(row.id)}&section=data` }));
  } });
  const statuses = access.orders ? pb.collection('workflow_statuses').getFullList({ ...options, fields: 'id,slug,nume' }).then(items => ({ items, failed: false }), () => ({ items: [], failed: true })) : Promise.resolve({ items: [], failed: false });
  const responses = await Promise.allSettled(jobs.map(job => job.run()));
  const definitions = await statuses;
  const results: SearchResult[] = [], errors: SearchKind[] = [];
  responses.forEach((response, index) => {
    if (response.status === 'fulfilled') results.push(...response.value);
    else errors.push(jobs[index].type);
  });
  if (definitions.failed && !errors.includes('comanda')) errors.push('comanda');
  for (const result of results) if (result.type === 'comanda') result.status = definitions.items.find(row => row.slug === result.status)?.nume || result.status?.replaceAll('_', ' ');
  return { results, errors };
}
