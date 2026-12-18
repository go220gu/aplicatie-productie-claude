export const HOME_ROUTES = ['/', '/comenzi', '/calendar', '/productie', '/magazie', '/clienti', '/operator', '/hala', '/pontaj'];
export function userHomePage(value: unknown) { return typeof value === 'string' && HOME_ROUTES.includes(value) ? value : '/comenzi'; }
export function ganttUserIds(defaults: unknown): string[] {
  const value = (defaults as { ui_preferences?: { gantt_user_ids?: unknown } } | null)?.ui_preferences?.gantt_user_ids;
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}
