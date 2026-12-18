import type PocketBase from 'pocketbase';

export type ActivityColleague = { id: string; name?: string; nume_complet?: string; email?: string };
export type ColleagueActivity = { id: string; user: string; start?: string; expand?: { comanda?: { id: string; ibee_id?: string; client?: string; titlu?: string } } };
export const colleagueName = (user: ActivityColleague) => user.nume_complet || user.name || user.email || user.id;
const pinnedIds = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && !!id))] : [];

export async function loadTeamDirectory(pb: PocketBase, userId: string, signal?: AbortSignal) {
  const options = { requestKey: null, signal };
  const [users, profile] = await Promise.all([
    pb.collection('users').getFullList<ActivityColleague>({ ...options, fields: 'id,name,nume_complet,email' }),
    pb.collection('users').getOne(userId, { ...options, fields: 'id,pinned_colleagues' }),
  ]);
  return { users: users.filter(user => user.id !== userId).sort((a, b) => colleagueName(a).localeCompare(colleagueName(b), 'ro')), pinned: pinnedIds(profile.pinned_colleagues) };
}
export async function loadColleagueActivities(pb: PocketBase, signal?: AbortSignal) {
  const sessions = await pb.collection('work_sessions').getFullList<ColleagueActivity>({ filter: 'end=""', sort: '-start', expand: 'comanda', fields: 'id,user,start,expand.comanda.id,expand.comanda.ibee_id,expand.comanda.client,expand.comanda.titlu', requestKey: null, signal });
  const result: Record<string, ColleagueActivity> = {};
  for (const session of sessions) if (!result[session.user]) result[session.user] = session;
  return result;
}
/** Patch only favorites, preserving current remote favorites and all other account fields. */
export async function changePinnedColleague(pb: PocketBase, userId: string, colleagueId: string, add: boolean) {
  if (!userId || !colleagueId || userId === colleagueId) throw Error('Colegul selectat nu este valid.');
  const profile = await pb.collection('users').getOne(userId, { fields: 'id,pinned_colleagues', requestKey: null });
  const current = pinnedIds(profile.pinned_colleagues);
  const next = add ? [...new Set([...current, colleagueId])] : current.filter(id => id !== colleagueId);
  if (JSON.stringify(next) === JSON.stringify(current)) return current;
  await pb.collection('users').update(userId, { pinned_colleagues: next }, { requestKey: null });
  return next;
}
