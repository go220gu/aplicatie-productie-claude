type Data = Record<string, unknown>;
const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : typeof value === 'string' ? [value] : [];
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};

/** Match the same machine-name ownership used by operator scheduling (longest prefix wins). */
export function operatorOwnsProductionOrder(order: Data, userId: string, assignedMachines: unknown, tags: Data[]) {
  const machines = tags.filter(tag => tag.tip === 'utilaj' && typeof tag.nume === 'string');
  const planOwners = new Set(Object.keys(object(order.planificare_resurse)).map(key => machines.filter(tag => key === tag.nume || key.startsWith(String(tag.nume)+'_')).sort((a,b) => String(b.nume).length-String(a.nume).length)[0]?.id));
  return machines.some(machine => {
    if (!ids(order.tags_utilaje).includes(String(machine.nume)) && !ids(order.tags_utilaje).includes(String(machine.id)) && !planOwners.has(machine.id)) return false;
    const linked = object(machine.expand).linked_operators;
    return ids(assignedMachines).includes(String(machine.id)) || (Array.isArray(linked) ? linked : linked ? [linked] : []).some(operator => ids(object(operator).user_associated).includes(userId));
  });
}
