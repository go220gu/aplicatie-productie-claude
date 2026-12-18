import type { WorkflowMachine, WorkflowNode } from './workflows';
export function mergeMachineTagEdits(current: string[], previous: string[], desired: string[]) {
  const removed = previous.filter(tag => !desired.includes(tag)), added = desired.filter(tag => !previous.includes(tag));
  return [...new Set([...current.filter(tag => !removed.includes(tag)), ...added])];
}
export function taggedMachineIds(tags: unknown, machines: WorkflowMachine[]) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.flatMap(tag => { const machine = machines.find(machine => machine.id === tag || machine.name.toLocaleLowerCase('ro') === String(tag).trim().toLocaleLowerCase('ro')); return machine ? [machine.id] : []; }))];
}
export function reconcileMachineTags(nodes: WorkflowNode[], selected: string[], previous: string[], machines: WorkflowMachine[], idFor: (machineId: string) => string) {
  const removed = new Set(previous.filter(id => !selected.includes(id)));
  const protectedNode = (node: WorkflowNode) => !!node.binding || !!node.locked || !!node.manualProgress?.progress;
  const protectedIds = [...new Set(nodes.filter(node => node.kind !== 'dummy' && removed.has(node.machineId) && protectedNode(node)).map(node => node.machineId))];
  const kept = nodes.filter(node => node.kind === 'dummy' || !removed.has(node.machineId) || protectedNode(node)), deleted = new Set(nodes.filter(node => !kept.includes(node)).map(node => node.id));
  const result = kept.map(node => ({ ...node, incoming: node.incoming.filter(id => !deleted.has(id)) }));
  for (const id of selected) {
    if (result.some(node => node.kind !== 'dummy' && node.machineId === id)) continue;
    const machine = machines.find(machine => machine.id === id); if (!machine) continue;
    result.push({ id: idFor(id), machineId: id, label: machine.name, instructions: '', incoming: [], x: 40 + result.length % 4 * 260, y: 440 + Math.floor(result.length / 4) * 200 });
  }
  return { nodes: result, protectedIds };
}
