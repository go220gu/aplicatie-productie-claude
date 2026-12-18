import { dependencyCycle, evaluateOperationDependencies, type DependencyStatus } from './operationDependencies';
export type WorkflowBinding = { type: 'order'; orderId: string; key: string; sourceTaskId: string } | { type: 'task'; taskId: string };
export type WorkflowNode = { id: string; machineId: string; label: string; instructions: string; x: number; y: number; incoming: string[]; binding?: WorkflowBinding; kind?: 'machine' | 'dummy'; showOnCalendar?: boolean; requiresScheduling?: boolean; manualProgress?: { status: string; progress: number; completedAt?: string }; dummyState?: 'grey' | 'yellow' | 'green'; groupId?: string; locked?: boolean };
export type WorkflowRegion = { imageId?: string; id: string; title: string; color: string; x: number; y: number; width: number; height: number; groupId?: string; locked?: boolean };
export const WORKFLOW_DUMMY_COLOR = '#64748b';
export const workflowDummyColor = (state?: string) => state === 'green' ? '#16a34a' : state === 'yellow' ? '#ca8a04' : WORKFLOW_DUMMY_COLOR;
export const workflowDummyLabel = (state?: string) => state === 'green' ? 'Terminat' : state === 'yellow' ? 'În derulare' : 'Neînceput';
export const workflowShowsOnCalendar = (node: Pick<WorkflowNode, 'kind' | 'showOnCalendar'>) => node.showOnCalendar ?? node.kind !== 'dummy';
export const workflowRequiresScheduling = (node: Pick<WorkflowNode, 'kind' | 'requiresScheduling'>) => node.requiresScheduling ?? node.kind !== 'dummy';
export const workflowNodeOptions = (node: Pick<WorkflowNode, 'kind' | 'showOnCalendar' | 'requiresScheduling' | 'dummyState' | 'groupId' | 'locked'>): Pick<WorkflowNode, 'kind' | 'showOnCalendar' | 'requiresScheduling' | 'dummyState' | 'groupId' | 'locked'> => ({ ...(node.groupId ? { groupId: node.groupId } : {}), ...(node.locked ? { locked: true } : {}), showOnCalendar: workflowShowsOnCalendar(node), requiresScheduling: workflowRequiresScheduling(node), ...(node.kind === 'dummy' ? { kind: 'dummy', dummyState: node.dummyState || 'grey' } : {}) });
export type WorkflowNodeView = WorkflowNode & { machineName: string; color: string; scheduled: boolean; start: string; end: string; status: string; progress: number; problem: boolean; missing: boolean; dependency: DependencyStatus };
export type WorkflowMachine = { id: string; name: string; color: string };
export type WorkflowView = { target: string; root: string; revision: number; signature: string; saved: boolean; canEdit: boolean; closed?: boolean; title: string; linkedOrderId?: string; client?: string; number?: string; machines: WorkflowMachine[]; nodes: WorkflowNodeView[]; regions?: WorkflowRegion[] };
export type WorkflowTemplate = { id: string; name: string; revision: number; nodes: WorkflowNode[]; regions?: WorkflowRegion[] };
export const WORKFLOW_EVENT = 'visual-workflow-updated';
export const workflowTargetValid = (value: unknown): value is string => typeof value === 'string' && /^(?:machine-task:)?[a-z0-9]{15}$/.test(value);
export function workflowCycle(nodes: WorkflowNode[]) { return dependencyCycle(nodes.map(node => ({ target: { key: node.id, sourceTaskId: '' }, prerequisites: node.incoming.map(key => ({ key, sourceTaskId: '' })) }))); }
export function workflowStatuses(nodes: WorkflowNodeView[]): WorkflowNodeView[] {
  // Visual nodes are transparent: traverse their real predecessors without ever waiting for a dummy to finish.
  const operations = nodes.filter(node => !node.missing || !workflowRequiresScheduling(node)).map(node => ({ key: node.id, sourceTaskId: '', label: node.label || node.machineName, status: node.kind === 'dummy' || !workflowRequiresScheduling(node) ? 'finished' : node.status }));
  const rules = nodes.map(node => ({ target: { key: node.id, sourceTaskId: '' }, prerequisites: node.incoming.map(key => ({ key, sourceTaskId: '' })) }));
  return nodes.map(node => { const dependency = node.kind === 'dummy' || !workflowRequiresScheduling(node) ? { state: 'none' as const, waiting: [], missing: [] } : evaluateOperationDependencies(node.id, operations, rules); return { ...node, dependency: { ...dependency, missing: [...new Set(dependency.missing.map(id => nodes.find(item => item.id === id)?.label || 'Etapă dispărută sau înlocuită'))] } }; });
}
export function findWorkflowNode(view: WorkflowView, target: string, key?: string) {
  return view.nodes.find(node => node.binding?.type === 'task' ? target === `machine-task:${node.binding.taskId}` : node.binding?.type === 'order' && node.binding.orderId === target && (!key || node.binding.key === key));
}
/** Templates are independent copies and never carry record bindings or old progress. */
export function copyWorkflowTemplate(nodes: WorkflowNode[], random: () => string): WorkflowNode[] {
  const ids = new Map(nodes.map(node => [node.id, random()]));
  return nodes.map(node => ({ id: ids.get(node.id)!, machineId: node.machineId, label: node.label, instructions: node.instructions, x: node.x, y: node.y, incoming: node.incoming.map(id => ids.get(id)!).filter(Boolean), ...workflowNodeOptions(node), ...(node.kind === 'dummy' ? { dummyState: 'grey' as const } : {}) }));
}
export function orderedWorkflowNodes(nodes: WorkflowNodeView[]) {
  const levels = new Map<string, number>();
  const level = (id: string, seen = new Set<string>()): number => { if (levels.has(id)) return levels.get(id)!; if (seen.has(id)) return 0; const next = new Set(seen); next.add(id); const parents = nodes.find(node => node.id === id)?.incoming.filter(parent => nodes.some(node => node.id === parent)) || []; const result = parents.length ? 1 + Math.max(...parents.map(parent => level(parent, next))) : 0; levels.set(id, result); return result; };
  return [...nodes].sort((a, b) => level(a.id) - level(b.id) || a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
}
export function arrangeWorkflow(nodes: WorkflowNode[]): WorkflowNode[] {
  const levels = new Map<string, number>();
  const level = (id: string, seen = new Set<string>()): number => {
    if (levels.has(id)) return levels.get(id)!;
    if (seen.has(id)) return 0;
    const next = new Set(seen); next.add(id);
    const parents = nodes.find(node => node.id === id)?.incoming || [];
    const value = parents.length ? Math.max(...parents.map(parent => level(parent, next))) + 1 : 0;
    levels.set(id, value); return value;
  };
  const rows = new Map<number, number>();
  return nodes.map(node => { const column = level(node.id), row = rows.get(column) || 0; rows.set(column, row + 1); return { ...node, x: 40 + column * 260, y: 40 + row * 160 }; });
}
