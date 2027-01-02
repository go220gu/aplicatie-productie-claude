import type PocketBase from 'pocketbase';

export type WorkflowKind = 'status' | 'prioritate';
export type WorkflowDefinition = { id: string; nume: string; slug: string; culoare: string; ordine?: number; nivel?: number; is_system?: boolean; created?: string };
export type WorkflowForm = { nume: string; slug: string; culoare: string; ordine: string; nivel: string };
export const workflowCollection = (kind: WorkflowKind) => kind === 'status' ? 'workflow_statuses' : 'workflow_priorities';
export const SYSTEM_STATUS_SLUGS = ['noua', 'in_lucru', 'terminat', 'anulata'];
export const isProtectedDefinition = (kind: WorkflowKind, record: WorkflowDefinition) => !!record.is_system || kind === 'status' && SYSTEM_STATUS_SLUGS.includes(record.slug);
export const WORKFLOW_COLORS = [
  { hex: '#3b82f6', legacy: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  { hex: '#10b981', legacy: 'bg-green-100 text-green-800 border-green-200' },
  { hex: '#eab308', legacy: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
  { hex: '#ef4444', legacy: 'bg-red-100 text-red-800 border-red-200' },
  { hex: '#a855f7', legacy: 'bg-purple-100 text-purple-800 border-purple-200' },
  { hex: '#f97316', legacy: 'bg-orange-100 text-orange-800 border-orange-200' },
  { hex: '#64748b', legacy: 'bg-slate-100 text-slate-800 border-slate-200' },
  { hex: '#6366f1', legacy: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
];
export const workflowSlug = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const orderOf = (kind: WorkflowKind, record: WorkflowDefinition) => Number.isFinite(record.ordine) ? record.ordine! : kind === 'prioritate' && Number.isFinite(record.nivel) ? record.nivel! : 0;
export function sortWorkflowDefinitions(kind: WorkflowKind, records: WorkflowDefinition[]) {
  return [...records].sort((a, b) => orderOf(kind, a) - orderOf(kind, b) || (a.created || '').localeCompare(b.created || '') || a.id.localeCompare(b.id));
}
export function workflowForm(kind: WorkflowKind, record?: WorkflowDefinition, nextOrder = 10): WorkflowForm {
  return { nume: record?.nume || '', slug: record?.slug || '', culoare: record?.culoare || (kind === 'status' ? '#3b82f6' : '#10b981'), ordine: String(record ? orderOf(kind, record) : nextOrder), nivel: String(record?.nivel ?? 1) };
}
export function workflowPayload(kind: WorkflowKind, form: WorkflowForm, existing?: WorkflowDefinition) {
  const nume = form.nume.trim(), slug = existing ? existing.slug : form.slug.trim() || workflowSlug(nume);
  if (!nume) throw new Error('Completează denumirea.');
  if (!existing && !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) throw new Error('Codul trebuie să conțină litere fără diacritice, cifre, liniuțe sau underscore.');
  if (!form.culoare.trim()) throw new Error('Alege o culoare.');
  if (!form.ordine.trim() || !Number.isFinite(Number(form.ordine))) throw new Error('Completează o ordine numerică validă.');
  const payload: Record<string, unknown> = { nume, culoare: form.culoare };
  // Codes and system flags already referenced elsewhere remain untouched on edit.
  if (!existing) { payload.slug = slug; payload.is_system = false; }
  if (!existing || existing.ordine != null || form.ordine !== workflowForm(kind, existing).ordine) payload.ordine = Number(form.ordine);
  if (kind === 'prioritate') {
    const unchangedLegacyLevel = existing?.nivel != null && form.nivel === String(existing.nivel);
    if (!form.nivel.trim() || !Number.isFinite(Number(form.nivel)) || Number(form.nivel) < 1 && !unchangedLegacyLevel) throw new Error('Nivelul priorității trebuie să fie cel puțin 1.');
    if (!existing || existing.nivel != null || form.nivel !== workflowForm(kind, existing).nivel) payload.nivel = Number(form.nivel);
  }
  return { payload, normalized: { ...form, nume, slug } };
}
export async function saveWorkflowDefinition(pb: PocketBase, kind: WorkflowKind, form: WorkflowForm, id: string | null, createId: string) {
  const collection = pb.collection(workflowCollection(kind));
  const existing = id ? await collection.getOne<WorkflowDefinition>(id, { requestKey: null }) : undefined;
  const { payload, normalized } = workflowPayload(kind, form, existing);
  if (existing) return collection.update<WorkflowDefinition>(existing.id, payload, { requestKey: null });
  const records = await collection.getFullList<WorkflowDefinition>({ requestKey: null });
  if (records.some(record => record.id !== (id || createId) && record.slug === normalized.slug)) throw new Error('Există deja o definiție cu acest cod. Alege un cod diferit.');
  const matchesCreate = (record: WorkflowDefinition) => Object.entries(payload).every(([key, value]) => (record as unknown as Record<string, unknown>)[key] === value);
  const recovered = records.find(record => record.id === createId);
  if (recovered) {
    if (!matchesCreate(recovered)) throw new Error('O încercare anterioară a creat deja această înregistrare. Reîncarcă lista și deschide-o pentru editare.');
    return recovered;
  }
  try { return await collection.create<WorkflowDefinition>({ ...payload, id: createId }, { requestKey: null }); }
  catch (error) {
    try {
      const record = await collection.getOne<WorkflowDefinition>(createId, { requestKey: null });
      if (matchesCreate(record)) return record;
    } catch { /* A later retry retains the ID and checks for a persisted record. */ }
    throw error;
  }
}
const quoteFilter = (value: string) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
export async function deleteWorkflowDefinition(pb: PocketBase, kind: WorkflowKind, id: string) {
  const collection = pb.collection(workflowCollection(kind));
  const record = await collection.getOne<WorkflowDefinition>(id, { requestKey: null });
  if (isProtectedDefinition(kind, record)) throw new Error('Definițiile de sistem nu pot fi șterse.');
  const field = kind === 'status' ? 'status' : 'prioritate';
  const used = await pb.collection('comenzi').getList(1, 1, { filter: `${field}="${quoteFilter(record.slug)}"`, fields: 'id', requestKey: null });
  if (used.totalItems > 0 || used.items.length) throw new Error('Definiția este folosită de comenzi și nu poate fi ștearsă.');
  await collection.delete(id, { requestKey: null });
}
