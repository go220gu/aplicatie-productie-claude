/** Inbox read/clear events must not invalidate unrelated production modules.
 * Missing fields remain conservative, e.g. a restricted delete payload. */
export function notificationRefreshRelevant(record: Record<string, unknown>, scope: 'machine' | 'production', actor?: string, action?: string) {
  if (actor && typeof record.user_id === 'string' && record.user_id !== actor) return false;
  if (typeof record.link !== 'string') return true;
  // Reading/clearing a revision notice does not acknowledge the revision.
  // Only the explicit acknowledgement changes the pending production queue.
  if (scope === 'production' && action === 'update' && record.citit === true && !record.link.includes('production_revision_ack=1')) return false;
  return scope === 'production' ? record.link.includes('production_revision=')
    : record.link.includes('machine_alert=') || record.link.includes('workflow_alert=critical') || record.link.startsWith('/probleme?issue=');
}
