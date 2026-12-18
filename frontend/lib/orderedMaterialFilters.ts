import type { OrderedMaterial } from './mobileProcurement';

export const PROCUREMENT_FLOWS = ['oprit', 'in_curs', 'terminat'] as const;
export type ProcurementFlow = typeof PROCUREMENT_FLOWS[number];
export function orderedMaterialQuery(flows: readonly ProcurementFlow[], ignoreDelivered: boolean) {
  return new URLSearchParams({ flows: PROCUREMENT_FLOWS.filter(flow => flows.includes(flow)).join(','), ignoreDelivered: ignoreDelivered ? '1' : '0' }).toString();
}
export type OrderedMaterialPreferences = {
  flows: ProcurementFlow[];
  ignoreDelivered: boolean;
  ignored: string[];
};
export const defaultOrderedMaterialPreferences = (): OrderedMaterialPreferences => ({
  flows: [...PROCUREMENT_FLOWS], ignoreDelivered: false, ignored: [],
});
export function parseOrderedMaterialPreferences(raw: string | null): OrderedMaterialPreferences {
  const defaults = defaultOrderedMaterialPreferences();
  try {
    const value = JSON.parse(raw || 'null');
    if (!value || typeof value !== 'object') return defaults;
    return {
      flows: Array.isArray(value.flows) ? PROCUREMENT_FLOWS.filter(flow => value.flows.includes(flow)) : defaults.flows,
      ignoreDelivered: value.ignoreDelivered === true,
      ignored: Array.isArray(value.ignored) ? [...new Set<string>(value.ignored.filter((key: unknown) => typeof key === 'string'))] : [],
    };
  } catch { return defaults; }
}
export function filterOrderedMaterials(items: OrderedMaterial[], preferences: OrderedMaterialPreferences, search: string, showIgnored = false) {
  const ignored = new Set(preferences.ignored), query = search.toLocaleLowerCase('ro-RO').trim();
  return items.filter(item => {
    if (ignored.has(item.key) !== showIgnored) return false;
    if (item.procurementFlow && !preferences.flows.includes(item.procurementFlow)) return false;
    const status = String(item.orderStatus || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (preferences.ignoreDelivered && ['livrat', 'livrata'].includes(status)) return false;
    return `${item.row.nume} ${item.row.cod_produs || ''} ${item.row.furnizor || ''} ${item.orderNumber} ${item.client} ${item.orderTitle}`.toLocaleLowerCase('ro-RO').includes(query);
  });
}
