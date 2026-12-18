import { machinePlanKeys, machineProgress, type MachineOrder, type MachinePlan } from './machineCalendar';
import type { WorkflowView } from './workflows';

export type HalaTag = { id: string; nume: string; tip: string; activ?: boolean; culoare?: string; user_associated?: unknown; linked_operators?: unknown; expand?: { linked_operators?: unknown } };
export type HalaOrder = MachineOrder & { tags_persoane?: string[]; created?: string };
export type HalaDepartmentRow = { id: string; machine: HalaTag; key?: string; nodeId?: string; label: string; instructions: string; status: string; progress: number; scheduled: boolean; problem: boolean; start: string; end: string };
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? [value] : [];

/** Use the same person-tag links as administration; never infer membership from names. */
export function halaUserMachines(tags: HalaTag[], userId: string, assigned: unknown): HalaTag[] {
  const linkedToUser = (value: unknown, seen = new Set<string>()): boolean => {
    if (typeof value === 'string') {
      if (value === userId) return true;
      const tag = tags.find(tag => tag.id === value);
      return !!tag && linkedToUser(tag, seen);
    }
    if (!value || typeof value !== 'object') return false;
    const tag = value as HalaTag;
    if (seen.has(tag.id)) return false;
    seen.add(tag.id);
    if (strings(tag.user_associated).includes(userId)) return true;
    const raw = tag.expand?.linked_operators ?? tag.linked_operators;
    return (Array.isArray(raw) ? raw : raw ? [raw] : []).some(item => linkedToUser(item, seen));
  };
  return tags.filter(tag => tag.tip === 'utilaj' && tag.activ !== false && (strings(assigned).includes(tag.id) || linkedToUser(tag)));
}

export function halaOrderDepartments(order: HalaOrder, machines: HalaTag[], allTags: HalaTag[]): HalaTag[] {
  const names = allTags.filter(tag => tag.tip === 'utilaj').map(tag => tag.nume);
  return machines.filter(machine => strings(order.tags_utilaje).some(tag => tag === machine.id || tag === machine.nume)
    || machinePlanKeys(order.planificare_resurse || {}, machine.nume, names).length > 0);
}

export function halaOrderIncluded(order: HalaOrder, tags: HalaTag[], userId: string, assigned: unknown): boolean {
  const people = tags.filter(tag => tag.tip === 'persoana' && strings(tag.user_associated).includes(userId));
  return people.some(tag => strings(order.tags_persoane).some(value => value === tag.id || value === tag.nume))
    || halaOrderDepartments(order, halaUserMachines(tags, userId, assigned), tags).length > 0;
}

export function halaDepartmentRows(order: HalaOrder, machines: HalaTag[], allTags: HalaTag[], view?: WorkflowView): HalaDepartmentRow[] {
  const names = allTags.filter(tag => tag.tip === 'utilaj').map(tag => tag.nume);
  return halaOrderDepartments(order, machines, allTags).flatMap(machine => {
    const nodes = view?.nodes.filter(node => node.kind !== 'dummy' && node.machineId === machine.id) || [];
    const rows: HalaDepartmentRow[] = nodes.map(node => ({
      id: node.id, machine, nodeId: node.id, ...(node.binding?.type === 'order' ? { key: node.binding.key } : {}),
      label: node.label, instructions: node.instructions, status: node.missing ? 'idle' : node.status,
      progress: node.progress, scheduled: node.scheduled, problem: node.problem, start: node.start, end: node.end,
    }));
    for (const key of machinePlanKeys(order.planificare_resurse || {}, machine.nume, names)) {
      if (nodes.some(node => node.binding?.type === 'order' && node.binding.orderId === order.id && node.binding.key === key)) continue;
      const plan: MachinePlan = order.planificare_resurse![key];
      rows.push({ id: `plan:${key}`, machine, key, label: plan.source_task?.title || machine.nume,
        instructions: String(plan.operator_details || ''), status: plan.status || 'idle', progress: machineProgress(plan),
        scheduled: !!plan.start, problem: plan.problem_active === true || plan.status === 'problem', start: plan.start || '', end: plan.end || plan.start || '' });
    }
    return rows.length ? rows : [{ id: `machine:${machine.id}`, machine, label: machine.nume, instructions: '', status: 'idle', progress: 0, scheduled: false, problem: false, start: '', end: '' }];
  });
}

export type HalaOperationAction = 'start' | 'pause' | 'finish' | 'problem' | 'resolve';
export type HalaActionInput = { orderId: string; machineId: string; nodeId?: string; key?: string; action: HalaOperationAction; expected: { status: string; progress: number }; description?: string; confirmDependencies?: boolean; eventId: string };
