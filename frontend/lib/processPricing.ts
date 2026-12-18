import type PocketBase from 'pocketbase';

export type ProcessCurrency = 'RON' | 'EUR';
export function processDefaults(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') { try { return processDefaults(JSON.parse(value)); } catch { throw new Error('Setările existente nu sunt JSON valid.'); } }
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function processCurrency(value: unknown): ProcessCurrency {
  const pricing = processDefaults(value).processPricing;
  return pricing && typeof pricing === 'object' && (pricing as Record<string, unknown>).currency === 'EUR' ? 'EUR' : 'RON';
}
export async function loadProcessCurrency(pb: PocketBase): Promise<ProcessCurrency> {
  const settings = await pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null });
  return processCurrency(settings.items[0]?.comenzi_defaults);
}
export async function saveProcessCurrency(pb: PocketBase, currency: ProcessCurrency): Promise<void> {
  const settings = await pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null }), current = settings.items[0];
  const defaults = processDefaults(current?.comenzi_defaults), pricing = processDefaults(defaults.processPricing);
  const payload = { comenzi_defaults: { ...defaults, processPricing: { ...pricing, currency } } };
  const saved = current ? await pb.collection('app_settings').update(current.id, payload, { requestKey: null }) : await pb.collection('app_settings').create(payload, { requestKey: null });
  if (processDefaults(processDefaults(saved.comenzi_defaults).processPricing).currency !== currency) throw new Error('Moneda nu a fost reținută. Verifică permisiunile pentru app_settings.comenzi_defaults.');
}
export function processSavePayload(row: { nume: string; um: string; pret_implicit: number | null; utilaj_asociat: string }) {
  if (!row.nume.trim() || !row.um.trim()) throw new Error('Completează denumirea și unitatea procesului.');
  if (row.pret_implicit !== null && (!Number.isFinite(row.pret_implicit) || row.pret_implicit < 0)) throw new Error('Prețul trebuie să fie pozitiv sau lăsat gol.');
  return { nume: row.nume.trim(), um: row.um.trim(), pret_implicit: row.pret_implicit ?? 0, utilaj_asociat: row.utilaj_asociat || '' };
}
