import { restoreQuoteRules, type QuickQuoteRules } from './quickQuoteRules';

export const RULE_SHARING_KEY = 'quickQuoteRulesV1';
export function quoteUserSettings(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { throw new Error('Configurarea utilizatorului este invalidă; nu a fost suprascrisă.'); } }
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Configurarea utilizatorului este invalidă.');
  return value as Record<string, unknown>;
}
export type SharedQuoteRules = { version: 1; rules: QuickQuoteRules; followUserId: string | null };
export function readSharedQuoteRules(config: unknown): SharedQuoteRules | null {
  const value = quoteUserSettings(config)[RULE_SHARING_KEY] as SharedQuoteRules | undefined;
  if (!value) return null;
  if (value.version !== 1 || value.followUserId !== null && !/^[a-zA-Z0-9]{15}$/.test(value.followUserId)) throw new Error('Configurare de sincronizare invalidă.');
  return { version: 1, rules: restoreQuoteRules(value.rules), followUserId: value.followUserId };
}
export function mergeSharedQuoteRules(config: unknown, rules: QuickQuoteRules, followUserId: string | null) {
  const value: SharedQuoteRules = { version: 1, rules: restoreQuoteRules(rules), followUserId };
  readSharedQuoteRules({ [RULE_SHARING_KEY]: value });
  return { ...quoteUserSettings(config), [RULE_SHARING_KEY]: value };
}
export async function resolveSharedQuoteRules(userId: string, read: (id: string) => Promise<unknown>, visited = new Set<string>()): Promise<QuickQuoteRules> {
  if (visited.has(userId) || visited.size >= 10) throw new Error('Sincronizarea ar crea un circuit între utilizatori.');
  visited.add(userId);
  const config = readSharedQuoteRules(await read(userId));
  if (!config) throw new Error('Utilizatorul ales nu are reguli publicate. Roagă-l să salveze regulile din fereastra Reguli.');
  return config.followUserId ? resolveSharedQuoteRules(config.followUserId, read, visited) : config.rules;
}
