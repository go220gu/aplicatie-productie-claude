import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { quickOptional, quickProgressAccess } from './quickProgressAccess';
import { WorkflowIssueError } from './workflowIssuesService';
import { TYPOGRAPHY_ROLES, normalizeTypography, mergeTypography, type TypographySnapshot, type TypographyValue, type TypographyScope } from '../uiTypography';
const STORE = 'workflow_issue_commits';
const idFor = (key: string) => createHash('sha256').update(`ui-typography:${key}`).digest('hex').slice(0, 15);
export class UiTypographyService {
  constructor(private admin: PocketBase) {}
  private async profile(actor: { id: string }, selection: TypographyScope, includeUsers = false, knownAccess?: Awaited<ReturnType<typeof quickProgressAccess>>) {
    if (!['global', 'user'].includes(selection.scope)) throw new WorkflowIssueError('Configurație de aspect invalidă.');
    const access = knownAccess || await quickProgressAccess(this.admin, actor.id, includeUsers);
    const userId = selection.scope === 'user' ? selection.userId || actor.id : undefined;
    if (userId && userId !== actor.id && !access.canManage) throw new WorkflowIssueError('Poți modifica doar aspectul contului tău.', 403);
    if (userId && (typeof userId !== 'string' || !/^[a-zA-Z0-9]{15}$/.test(userId))) throw new WorkflowIssueError('Utilizator invalid.');
    if (userId && userId !== actor.id) await this.admin.collection('users').getOne(userId, { fields: 'id', requestKey: null });
    return { access, userId, prefix: userId ? `user:${userId}:` : '', key: userId ? `ui-type:${userId}` : 'ui-typography', fingerprint: `ui-typography:role${userId ? ':' + userId : ''}` };
  }
  async read(actor: { id: string }, selection: TypographyScope = { scope: 'global' }, includeUsers = false, knownAccess?: Awaited<ReturnType<typeof quickProgressAccess>>): Promise<TypographySnapshot> {
    const profile = await this.profile(actor, selection, includeUsers, knownAccess);
    const [header, rows] = await Promise.all([quickOptional(this.admin, idFor(profile.prefix + 'header')), this.admin.collection(STORE).getFullList({ filter: `fingerprint="${profile.fingerprint}"`, requestKey: null })]);
    const inherited = profile.userId ? await this.read(actor, { scope: 'global' }, false, profile.access) : undefined;
    return { settings: normalizeTypography(Object.fromEntries(TYPOGRAPHY_ROLES.map(role => [role.id, rows.find(row => row.id === idFor(profile.prefix + role.id))?.cursor]))),
      revision: Number(header?.revision || 0), canManage: !!profile.userId || profile.access.canManage, updatedAt: header?.cursor?.updatedAt,
      scope: selection.scope, userId: profile.userId, personalEnabled: profile.userId ? header?.cursor?.enabled === true : undefined,
      inheritedSettings: inherited?.settings, users: profile.access.users?.map(user => ({ id: user.id, name: user.name })) };
  }
  async effective(actor: { id: string }, access?: Awaited<ReturnType<typeof quickProgressAccess>>): Promise<TypographySnapshot> {
    const personal = await this.read(actor, { scope: 'user' }, false, access);
    return { ...personal, settings: personal.personalEnabled ? mergeTypography(personal.inheritedSettings!, personal.settings) : personal.inheritedSettings! };
  }
  async save(actor: { id: string }, input: Record<string, unknown>) {
    const selection = { scope: input.scope ?? 'global', userId: input.userId } as TypographyScope;
    const previous = await this.read(actor, selection);
    if (!previous.canManage) throw new WorkflowIssueError('Ai nevoie de drept de administrare pentru aspectul firmei.', 403);
    if (!Number.isInteger(input.revision) || input.revision !== previous.revision) throw new WorkflowIssueError('Aspectul a fost modificat între timp. Reîncarcă înainte de salvare.', 409);
    if (selection.scope === 'user' && typeof input.personalEnabled !== 'boolean') throw new WorkflowIssueError('Alege dacă folosești aspectul personalizat.');
    const raw = input.settings;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).length !== TYPOGRAPHY_ROLES.length || TYPOGRAPHY_ROLES.some(role => !Object.hasOwn(raw, role.id))) throw new WorkflowIssueError('Setările textelor sunt incomplete.');
    const settings = normalizeTypography(raw), values = raw as Record<string, TypographyValue>;
    for (const role of TYPOGRAPHY_ROLES) {
      const value = values[role.id];
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 3 || value.size !== settings[role.id].size || value.color !== null && (typeof value.color !== 'string' || value.color.toLowerCase() !== settings[role.id].color) || value.weight !== settings[role.id].weight) throw new WorkflowIssueError(`Setare invalidă pentru „${role.label}”.`);
    }
    const changed = TYPOGRAPHY_ROLES.filter(role => JSON.stringify(previous.settings[role.id]) !== JSON.stringify(settings[role.id]));
    const modeChanged = selection.scope === 'user' && previous.personalEnabled !== input.personalEnabled;
    if (!changed.length && !modeChanged) return previous;
    const profile = await this.profile(actor, selection), batch = this.admin.createBatch(), revision = previous.revision + 1, updatedAt = new Date().toISOString();
    batch.collection(STORE).create({ id: idFor(`${profile.prefix}guard:${previous.revision}`), kind: 'revision', issue_key: profile.key, fingerprint: 'ui-typography:guard', revision: previous.revision });
    // Save personal overrides only; unconfigured properties keep following the firm.
    const written = changed;
    for (const role of written) batch.collection(STORE).upsert({ id: idFor(profile.prefix + role.id), kind: 'revision', issue_key: profile.key, fingerprint: profile.fingerprint, revision, cursor: settings[role.id] });
    batch.collection(STORE).upsert({ id: idFor(profile.prefix + 'header'), kind: 'revision', issue_key: profile.key, fingerprint: 'ui-typography:header', revision, cursor: { updatedAt, updatedBy: actor.id, ...(profile.userId ? { enabled: input.personalEnabled } : {}) } });
    try { await batch.send(); } catch (error) { if ((await this.read(actor, selection)).revision !== previous.revision) throw new WorkflowIssueError('Aspectul s-a schimbat. Reîncarcă pentru a vedea versiunea salvată.', 409); throw error; }
    return { ...previous, settings, revision, updatedAt, ...(profile.userId ? { personalEnabled: input.personalEnabled as boolean } : {}) };
  }
}
