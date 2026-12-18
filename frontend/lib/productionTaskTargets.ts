/** Stable identity for a free machine task, including after it is linked to an order. */
type Data = Record<string, unknown>;
const object = (v: unknown): Data => v && typeof v === 'object' && !Array.isArray(v) ? v as Data : {};
export const PRODUCTION_TASK_PREFIX = 'machine-task:';
export const productionTargetValid = (id: string) => /^(?:machine-task:)?[a-z0-9]{15}$/.test(id);
export const productionTaskId = (id: string) => /^machine-task:([a-z0-9]{15})$/.exec(id)?.[1] || '';

/** Only production specifications; scheduling, progress and problem signals remain independent. */
export function standaloneProductionProjection(row: Data) {
  if (!/^machine-task:[a-z0-9]{15}$/.test(String(row.group_id || ''))) return null;
  try {
    const metadata = typeof row.notes === 'string' ? JSON.parse(row.notes) : row.notes;
    if (metadata?.version !== 1 || !metadata.plan || typeof metadata.plan !== 'object' || Array.isArray(metadata.plan)) return null;
    return { title: String(row.text || ''), details: String(metadata.details || ''), processing: String(metadata.serverPath || '').trim(),
      print: String(metadata.printServerPath || '').trim(), operatorDetails: String(metadata.plan.operator_details || ''), machine: String(row.group_id).slice(PRODUCTION_TASK_PREFIX.length) };
  } catch { return null; }
}

export function standaloneProductionOrder(row: Data): Data | null {
  const projection = standaloneProductionProjection(row); if (!projection) return null;
  const metadata = typeof row.notes === 'string' ? JSON.parse(row.notes) : row.notes;
  return taskOrder(String(row.id), projection, object(metadata.plan), row.updated);
}
function taskOrder(id: string, p: NonNullable<ReturnType<typeof standaloneProductionProjection>>, plan: Data, updated: unknown, linkedOrderId?: string): Data {
  return { id: PRODUCTION_TASK_PREFIX+id, _productionTask: true, _linkedOrderId: linkedOrderId, _taskMachine: p.machine,
    titlu: p.title, descriere: p.details, operator_details: p.operatorDetails, manual_path: p.processing, path_nas_print: p.print,
    tags_utilaje: [p.machine], planificare_resurse: { [p.machine]: plan }, updated };
}
export function linkedProductionOrder(order: Data, taskId: string): Data | null {
  const operations = Object.entries(object(order.planificare_resurse)).filter(([key, value]) => key.endsWith('__task_'+taskId) && object(value).source_task_id === taskId);
  if (operations.length !== 1) return null;
  const [key, raw] = operations[0], plan = object(raw), source = object(plan.source_task);
  if (!Object.keys(source).length) return null;
  return taskOrder(taskId, { title: String(source.title || ''), details: String(source.details || ''), processing: String(order.manual_path ?? source.serverPath ?? '').trim(),
    print: String(order.path_nas_print ?? source.printServerPath ?? '').trim(), operatorDetails: String(plan.operator_details || ''),
    machine: String(source.machineId || key.slice(0, -('__task_'+taskId).length)) }, plan, order.updated, String(order.id));
}

export function machineProductionTarget(order: Data, operationKey: string) {
  if (productionTaskId(String(order.id))) return String(order.id);
  const plan = object(object(order.planificare_resurse)[operationKey]), id = String(plan.source_task_id || '');
  return /^[a-z0-9]{15}$/.test(id) && operationKey.endsWith('__task_'+id) ? PRODUCTION_TASK_PREFIX+id : String(order.id || '');
}
