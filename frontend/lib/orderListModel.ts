export type OrderOption = { id: string; slug: string; nume: string; culoare: string };
export type OrderTag = { id: string; nume: string; culoare: string; tip?: string; category?: string; user_associated?: string };
export type SalesAgent = { id: string; nume: string; user_account?: string };
export type OrderTask = { comanda: string; done: boolean; text: string };
export type OrderEstimate = {
  expand?: { articol_id?: { comanda_id?: string } };
  json_materiale?: unknown[] | string;
  json_procese?: unknown[] | string;
  json_ambalare?: unknown[] | string;
};

export type ListOrder = { numar?: string;
  id: string;
  created: string;
  ibee_id: string;
  client: string;
  titlu: string;
  descriere?: string;
  elemente_oferta?: { denumire: string; descriere?: string; cantitate: number | string; um: string }[];
  status: string;
  prioritate: string;
  agent_vanzari_ref?: string | SalesAgent;
  status_flux: Record<string, string>;
  tags_utilaje: string[];
  tags_persoane: string[];
  expand?: { agent_vanzari_ref?: SalesAgent; tags_utilaje?: OrderTag[]; tags_persoane?: OrderTag[]; cerere_ref?: { numar?: string; deadline?: string; stare?: string } };
  cerere_ref?: string;
  data_start: string;
  termen_limita: string;
  tip_deadline: string;
  transe_livrare?: unknown[];
  livrata_la?: string;
  arhivata_la?: string;
  este_ferma: boolean;
  in_productie: boolean;
  progres_manual?: number;
  planificare_resurse?: Record<string, { start: string; end: string; progress?: number }>;
  montaj: boolean;
  livrare_curier: boolean;
  info_livrare: string;
  info_montaj: string;
  manual_path?: string;
  path_nas?: string;
  path_nas_print?: string;
};

export type CopyableField = 'status' | 'flux' | 'utilaje' | 'echipa';

export function dropIndices(
  rows: readonly { id: string }[],
  activeId: string | number,
  targetId?: string | number,
) {
  if (targetId == null || activeId === targetId) return null;
  const from = rows.findIndex(row => row.id === activeId);
  const to = rows.findIndex(row => row.id === targetId);
  return from < 0 || to < 0 ? null : { from, to };
}

export function procurementPreviewRows(value: unknown) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const nume = 'nume' in row && typeof row.nume === 'string' ? row.nume : '';
    const status = 'status' in row && typeof row.status === 'string' ? row.status : '';
    return [{ nume: nume || '-', status: status || 'necomandat' }];
  });
}

// Drag data can also come from a different tab or an external application.
export function orderCopyPatch(field: CopyableField, value: unknown): Partial<ListOrder> | null {
  if (field === 'status') return typeof value === 'string' ? { status: value } : null;
  if (field === 'flux') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const flux: Record<string, string> = {};
    for (const [key, state] of Object.entries(value)) {
      if (typeof state !== 'string') return null;
      flux[key] = state;
    }
    return { status_flux: flux };
  }
  if (!Array.isArray(value) || !value.every(tag => typeof tag === 'string')) return null;
  if (field === 'utilaje') return { tags_utilaje: value };
  return field === 'echipa' ? { tags_persoane: value } : null;
}

export function orderSortValue(order: ListOrder, key: string): string | number {
  switch (key) {
    case 'agent': return order.expand?.agent_vanzari_ref?.nume || '';
    case 'ibee_id': return parseInt(order.ibee_id, 10) || order.ibee_id || order.numar || 0;
    case 'created':
    case 'client':
    case 'prioritate':
    case 'termen_limita':
    case 'livrata_la': return order[key] || '';
    default: return '';
  }
}

export function pageEstimateFilter(ids: string[]) {
  return [...new Set(ids)].filter(id => /^[a-zA-Z0-9_-]+$/.test(id))
    .map(id => 'articol_id.comanda_id="' + id + '"').join(' || ');
}
