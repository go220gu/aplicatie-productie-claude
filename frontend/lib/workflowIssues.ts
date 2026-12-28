import pb from '@/lib/pocketbase';

export type IssueUser = { id: string; name?: string; nume_complet?: string; email?: string };
export type IssueHistory = { id: string; at: string; actor: string; action: string; details?: string; deadline_mode?: 'asap' | 'date' };
export type IssueRecipientGroup = { id: string; name: string; members: string[] };
export type IssueRecipientGroups = { groups: IssueRecipientGroup[]; revision: number };
export const issueIsAsap = (issue: WorkflowIssue) => [...(issue.history || [])].reverse().find(event => event.deadline_mode)?.deadline_mode === 'asap';
export type WorkflowIssue = {
  id: string; title: string; description: string; category: string; severity: 'normal' | 'critical'; state: 'new' | 'claimed' | 'resolved';
  owner: string; reporter: string; watchers: string[]; escalate_to: string; response_due: string; taken_at: string; resolved_at: string; escalated_at: string;
  order_ref: string; source_collection: string; source_record: string; source_key: string; source_ref: string; resolution: string;
  revision: number; history: IssueHistory[]; created?: string; updated?: string;
  expand?: { owner?: IssueUser; reporter?: IssueUser; escalate_to?: IssueUser; order_ref?: { id: string; titlu?: string; client?: string; ibee_id?: string } };
};
export const ISSUE_STATES = { new: 'Nouă', claimed: 'Preluată', resolved: 'Rezolvată' };
export const ISSUE_CATEGORIES: Record<string, string> = { material: 'Materiale', files: 'Fișiere', graphics: 'Grafică', technical: 'Tehnic', schedule: 'Programare', other: 'Altele' };
export const issueUserName = (user?: IssueUser) => user?.nume_complet || user?.name || user?.id || '—';
export async function workflowIssueRequest<T = unknown>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(`/api/workflow-issues${path}`, {
    method: options.method || 'GET', signal: options.signal, cache: 'no-store',
    headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Operațiunea nu a reușit.');
  return data as T;
}
export function issuePendingLate(issue: WorkflowIssue, at = Date.now()) { return issue.state === 'new' && !!issue.response_due && new Date(issue.response_due).getTime() < at; }
export async function loadWorkflowIssues(resolved: boolean) {
  const options = { filter: resolved ? 'state="resolved"' : 'state!="resolved"', sort: resolved ? '-resolved_at' : '-created', expand: 'owner,reporter,escalate_to,order_ref', requestKey: null };
  return resolved ? (await pb.collection('workflow_issues').getList<WorkflowIssue>(1, 100, options)).items : pb.collection('workflow_issues').getFullList<WorkflowIssue>(options);
}
/** Problemele deschise în care altcineva a făcut ceva după `vazute` (ISO). Fără istoric contează cine și când a semnalat. */
export function problemeNoi(lista: readonly Pick<WorkflowIssue, 'history' | 'reporter' | 'state' | 'created'>[], eu: string, vazute: string): number {
  const dela = Date.parse(vazute) || 0;
  return lista.filter(x => { const u = x.history?.at(-1) || { actor: x.reporter, at: x.created || '' }; return x.state !== 'resolved' && u.actor !== eu && Date.parse(u.at.replace(' ', 'T')) > dela; }).length;
}
export function workflowIssueAction(issue: WorkflowIssue, action: string, body: Record<string, unknown> = {}) {
  return workflowIssueRequest<WorkflowIssue>(`/${encodeURIComponent(issue.id)}/action`, { method: 'POST', body: { action, revision: issue.revision, ...body } });
}
export function newWorkflowIssue(body: Record<string, unknown>) { return workflowIssueRequest<WorkflowIssue>('', { method: 'POST', body }); }
export function deleteWorkflowIssue(issue: WorkflowIssue) { return workflowIssueRequest<{ id: string; deleted: boolean }>(`/${encodeURIComponent(issue.id)}/delete`, { method: 'POST', body: { revision: issue.revision } }); }
export function localIssueDate(value: string) {
  const date = value ? new Date(value) : new Date(Date.now() + 30 * 60000);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function workflowIssueAlertLink(link?: string) {
  if (!link?.startsWith('/probleme?')) return null;
  const params = new URLSearchParams(link.slice(link.indexOf('?') + 1)), id = params.get('issue');
  return params.get('workflow_alert') === 'critical' && id && /^[a-z0-9]{15}$/.test(id) ? `/probleme?issue=${id}` : null;
}
