export type OperationIdentity = { key: string; sourceTaskId: string };
export type DependencyOperation = OperationIdentity & { label: string; status: string };
export type DependencyRule = { target: OperationIdentity; prerequisites: OperationIdentity[] };
export type DependencyStatus = { state: 'none' | 'ready' | 'waiting' | 'review' | 'unknown'; waiting: string[]; missing: string[] };
export type OperationDependencyView = { orderId: string; revision: number; signature: string; canEdit: boolean; states: Record<string, DependencyStatus>; operations?: DependencyOperation[]; rules?: DependencyRule[]; history?: { actorName: string; at: string; key: string; previous: string[]; next: string[] }[] };
export const OPERATION_DEPENDENCIES_EVENT = 'operation-dependencies-updated';
export const dependencyKeyLabel = (key: string) => key.replace(/__task_[a-z0-9]{15}$/, '').replace(/_[a-z0-9]{15}$/, '') || 'Operație indisponibilă';
const same = (a: OperationIdentity, b: OperationIdentity) => a.key === b.key && a.sourceTaskId === b.sourceTaskId;
export function dependencyCycle(rules: DependencyRule[]): boolean {
  const graph = new Map(rules.map(rule => [rule.target.key, rule.prerequisites.map(item => item.key)]));
  const visited = new Set<string>(), active = new Set<string>();
  const walk = (key: string): boolean => {
    if (active.has(key)) return true;
    if (visited.has(key)) return false;
    active.add(key);
    for (const parent of graph.get(key) || []) if (walk(parent)) return true;
    active.delete(key); visited.add(key); return false;
  };
  return [...graph.keys()].some(walk);
}
/** Check every upstream operation; progress=100 alone is not a completion signal. */
export function evaluateOperationDependencies(key: string, operations: DependencyOperation[], rules: DependencyRule[]): DependencyStatus {
  const initial = rules.find(rule => rule.target.key === key);
  if (!initial?.prerequisites.length) return { state: 'none', waiting: [], missing: [] };
  const waiting = new Set<string>(), missing = new Set<string>(), active = new Set<string>(), checked = new Set<string>();
  const visit = (identity: OperationIdentity) => {
    const operation = operations.find(item => same(item, identity));
    if (!operation) { missing.add(dependencyKeyLabel(identity.key)); return; }
    if (active.has(identity.key)) { missing.add('Legătură circulară'); return; }
    if (checked.has(identity.key)) return;
    active.add(identity.key);
    if (identity.key !== key && operation.status !== 'finished') waiting.add(operation.label);
    const rule = rules.find(item => item.target.key === identity.key);
    if (rule && !same(rule.target, operation)) missing.add(operation.label + ' (operație înlocuită)');
    else for (const parent of rule?.prerequisites || []) visit(parent);
    active.delete(identity.key); checked.add(identity.key);
  };
  visit(initial.target);
  return { state: missing.size ? 'review' : waiting.size ? 'waiting' : 'ready', waiting: [...waiting], missing: [...missing] };
}
export function dependencyStatusText(status: DependencyStatus): string {
  const list = (values: string[]) => values.slice(0, 4).map(value => value.length > 120 ? value.slice(0, 117) + '…' : value).join(', ') + (values.length > 4 ? ` · încă ${values.length - 4} etape` : '');
  if (status.state === 'ready') return 'Etapele anterioare sunt gata';
  if (status.state === 'waiting') return `Așteaptă: ${list(status.waiting)}`;
  if (status.state === 'review') return `Etape de verificat: ${list(status.missing)}`;
  if (status.state === 'unknown') return 'Etapele anterioare nu au putut fi verificate';
  return 'Fără etape anterioare configurate';
}
