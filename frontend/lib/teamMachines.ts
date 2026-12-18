import type PocketBase from 'pocketbase';
import { createWarehouseRecord, type WarehouseCreationProgress } from './warehouseSaving';

export type TeamTag = { id: string; nume: string; tip?: string; category?: string; activ?: boolean; culoare?: string; user_associated?: string; linked_operators?: string[] };
export type TeamUser = { id: string; name?: string; nume_complet?: string; email?: string; assigned_machines?: string[] };
export type TeamTagDraft = { nume: string; tip: string; activ: boolean; culoare: string; user_associated: string; linked_operators: string[] };
export const TEAM_COLORS = ['#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e','#10b981','#14b8a6','#06b6d4','#0ea5e9','#3b82f6','#6366f1','#8b5cf6','#a855f7','#d946ef','#ec4899','#64748b','#71717a','#1e293b','#0f172a'];
export const teamUserName = (user: TeamUser) => user.nume_complet || user.name || user.email || user.id;
export const teamTagType = (tag: TeamTag) => tag.tip || tag.category || 'comanda';
export function teamTagDraft(tag: TeamTag | null, type = 'utilaj'): TeamTagDraft {
  return { nume: tag?.nume || '', tip: tag ? teamTagType(tag) : type, activ: tag?.activ !== false, culoare: tag?.culoare || '#3b82f6', user_associated: tag?.user_associated || '', linked_operators: [...(tag?.linked_operators || [])] };
}
export function machineAccess(machine: TeamTag, tags: TeamTag[], users: TeamUser[]) {
  return users.map(user => ({ user, direct: !!user.assigned_machines?.includes(machine.id), people: tags.filter(tag => teamTagType(tag) === 'persoana' && tag.user_associated === user.id && machine.linked_operators?.includes(tag.id)) }))
    .filter(row => row.direct || row.people.length > 0);
}
export async function saveTeamTag(pb: PocketBase, id: string | null, draft: TeamTagDraft, progress: WarehouseCreationProgress, canEdit: boolean) {
  if (!canEdit) throw new Error('Ai acces doar pentru vizualizare.');
  if (!draft.nume.trim()) throw new Error('Completează denumirea.');
  if (!['utilaj','persoana','comanda'].includes(draft.tip)) throw new Error('Alege un tip valid.');
  const payload = { nume: draft.nume.trim(), tip: draft.tip, activ: draft.activ, culoare: draft.culoare,
    ...(draft.tip === 'utilaj' ? { linked_operators: [...new Set(draft.linked_operators)] } : {}),
    ...(draft.tip === 'persoana' ? { user_associated: draft.user_associated } : {}) };
  if (id) return await pb.collection('global_tags').update<TeamTag>(id, payload, { requestKey: null });
  const created = await createWarehouseRecord(pb, 'global_tags', 'tag', payload, progress);
  const record = await pb.collection('global_tags').getOne<TeamTag>(created, { requestKey: null });
  if (Object.entries(payload).some(([key, value]) => JSON.stringify((record as unknown as Record<string, unknown>)[key]) !== JSON.stringify(value))) return await pb.collection('global_tags').update<TeamTag>(created, payload, { requestKey: null });
  return record;
}
/** Change only this machine in each user's fresh assignment list; preserve other machines and account fields. */
export async function saveDirectMachineUsers(pb: PocketBase, machineId: string, users: TeamUser[], desiredIds: string[], onSaved: (user: TeamUser) => void, canEdit: boolean) {
  if (!canEdit) throw new Error('Ai acces doar pentru vizualizare.');
  if (desiredIds.some(id => !users.some(user => user.id === id))) throw new Error('Un utilizator nu mai este disponibil. Reîncarcă lista.');
  for (const user of users) {
    if (!!user.assigned_machines?.includes(machineId) === desiredIds.includes(user.id)) continue;
    const fresh = await pb.collection('users').getOne<TeamUser>(user.id, { fields: 'id,name,nume_complet,email,assigned_machines', requestKey: null });
    const assigned = fresh.assigned_machines || [], wanted = desiredIds.includes(user.id);
    if (assigned.includes(machineId) === wanted) { onSaved(fresh); continue; }
    const assigned_machines = wanted ? [...assigned, machineId] : assigned.filter(id => id !== machineId);
    const saved = await pb.collection('users').update<TeamUser>(user.id, { assigned_machines }, { requestKey: null });
    onSaved({ ...fresh, ...saved });
  }
}
