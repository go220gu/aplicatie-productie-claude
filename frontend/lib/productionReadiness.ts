import type PocketBase from 'pocketbase';

type Row = Record<string, unknown>;
export type ReadinessIssue = { id: string; title: string; source_key?: string; source_collection?: string; source_record?: string };
export type SupplyEvidence = { total: number; stock: number; ordered: number; unplaced: number; incomplete: number };
export type EstimateEvidence = { articles: number; selectedArticles: number; materials: number; packaging: number; incomplete: number; ambiguous: number };
export type ReadinessEvidence = {
  supplies: SupplyEvidence | null; estimates: EstimateEvidence | null; issues: ReadinessIssue[] | null;
  errors: Partial<Record<'supplies' | 'estimates' | 'issues', string>>;
};
export const emptyReadinessEvidence = (): ReadinessEvidence => ({ supplies: null, estimates: null, issues: null, errors: {} });

function rows(raw: unknown): Row[] {
  if (raw == null || raw === '') return [];
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (parsed == null || parsed === '') return [];
  if (!Array.isArray(parsed) || parsed.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw Error('Datele materialelor au un format nevalid.');
  return parsed;
}
const positive = (value: unknown) => {
  const number = Number(typeof value === 'string' ? value.replace(',', '.') : value);
  return Number.isFinite(number) && number > 0;
};
const used = (row: Row) => !!String(row.nume || '').trim() || positive(row.cantitate ?? row.cantitate_necesara);
export function supplyEvidence(raw: unknown): SupplyEvidence {
  const items = rows(raw).filter(used);
  return { total: items.length, stock: items.filter(item => item.status === 'stoc').length,
    ordered: items.filter(item => item.status === 'comandat').length,
    unplaced: items.filter(item => !['stoc', 'comandat'].includes(String(item.status))).length,
    incomplete: items.filter(item => !String(item.nume || '').trim() || !positive(item.cantitate)).length };
}
export function estimateEvidence(articles: { id: string }[], estimates: Row[]): EstimateEvidence {
  const groups = articles.map(article => estimates.filter(estimate => estimate.articol_id === article.id && estimate.selectata === true));
  // Conflicting selections are reported; none is silently chosen as the production version.
  const chosen = groups.filter(group => group.length === 1).map(group => group[0]);
  const materials = chosen.flatMap(estimate => rows(estimate.json_materiale).filter(used));
  const packaging = chosen.flatMap(estimate => rows(estimate.json_ambalare).filter(used));
  return { articles: articles.length, selectedArticles: chosen.length, materials: materials.length, packaging: packaging.length,
    incomplete: [...materials, ...packaging].filter(row => !String(row.nume || '').trim() || !positive(row.cantitate_necesara)).length,
    ambiguous: groups.filter(group => group.length > 1).length };
}

/** Evidence only: no writes, stock assumptions, automatic release or version creation. */
export async function loadReadinessEvidence(client: PocketBase, orderId: string): Promise<ReadinessEvidence> {
  const evidence = emptyReadinessEvidence();
  const result = await Promise.allSettled([
    client.collection('comenzi').getOne(orderId, { fields: 'id,necesar_aprovizionare', requestKey: null }).then(order => { evidence.supplies = supplyEvidence(order.necesar_aprovizionare); }),
    Promise.all([
      client.collection('estimari_articole').getFullList<{ id: string }>({ filter: client.filter('comanda_id={:id}', { id: orderId }), fields: 'id', requestKey: null }),
      client.collection('estimari').getFullList({ filter: client.filter('articol_id.comanda_id={:id} && selectata=true', { id: orderId }), fields: 'id,articol_id,selectata,json_materiale,json_ambalare', requestKey: null }),
    ]).then(([articles, estimates]) => { evidence.estimates = estimateEvidence(articles, estimates); }),
    client.collection('workflow_issues').getFullList<ReadinessIssue>({ filter: client.filter('order_ref={:id} && state!="resolved"', { id: orderId }), fields: 'id,title,source_key,source_collection,source_record', sort: '-created', requestKey: null }).then(issues => { evidence.issues = issues; }),
  ]);
  const messages = { supplies: 'Necesarul de aprovizionare nu a putut fi verificat.', estimates: 'Consumurile selectate nu au putut fi verificate.', issues: 'Problemele active nu au putut fi verificate.' };
  (['supplies', 'estimates', 'issues'] as const).forEach((key, index) => { if (result[index].status === 'rejected') evidence.errors[key] = messages[key]; });
  return evidence;
}

export function machineProblemKeys(plans: unknown): string[] {
  if (!plans || typeof plans !== 'object' || Array.isArray(plans)) return [];
  return Object.entries(plans).filter(([, value]) => value && typeof value === 'object' && ((value as Row).problem_active === true || (value as Row).status === 'problem')).map(([key]) => key);
}
