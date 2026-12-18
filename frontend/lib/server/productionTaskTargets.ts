import type PocketBase from 'pocketbase';
import { productionTargetValid, productionTaskId, standaloneProductionOrder, linkedProductionOrder } from '../productionTaskTargets';
import { WorkflowIssueError } from './workflowIssuesService';

/** Batch reads retain collection rules, and verify the JSON match against the actual source operation. */
export async function loadProductionTargets(client: PocketBase, targets: string[], fields?: { orders: string; tasks: string; linked: string }) {
  if (targets.some(id => !productionTargetValid(id))) throw new WorkflowIssueError('Lucrare invalidă.');
  const plain = targets.filter(id => !productionTaskId(id)), tasks = targets.map(productionTaskId).filter(Boolean);
  const match = (field: string, values: string[], operator = '=') => values.map(id => client.filter(`${field}${operator}{:id}`, { id })).join(' || ');
  const [orders, records] = await Promise.all([
    plain.length ? client.collection('comenzi').getFullList({ filter: match('id', plain), ...(fields ? { fields: fields.orders } : {}), requestKey: null }) : [],
    tasks.length ? client.collection('calendar_entries').getFullList({ filter: match('id', tasks), ...(fields ? { fields: fields.tasks } : {}), requestKey: null }) : [],
  ]);
  const standalone = records.map(standaloneProductionOrder).filter((row): row is NonNullable<typeof row> => !!row);
  const missing = tasks.filter(id => !standalone.some(row => row.id === 'machine-task:'+id));
  // JSON LIKE only narrows the search. A matching source_task_id and operation suffix are mandatory.
  const linked = missing.length ? await client.collection('comenzi').getFullList({ filter: match('planificare_resurse', missing, '~'), ...(fields ? { fields: fields.linked } : {}), requestKey: null }) : [];
  for (const id of missing) {
    const matches = linked.map(order => linkedProductionOrder(order, id)).filter((row): row is NonNullable<typeof row> => !!row);
    if (matches.length > 1) throw new WorkflowIssueError('Taskul este asociat mai multor comenzi. Verifică legarea înainte de confirmare.', 409);
    if (matches[0]) standalone.push(matches[0]);
  }
  return [...orders, ...standalone];
}
export async function loadProductionTarget(client: PocketBase, id: string) {
  const record = (await loadProductionTargets(client, [id])).find(row => row.id === id);
  if (!record) throw new WorkflowIssueError('Lucrarea nu mai este disponibilă.', 404);
  return record;
}
