import { machineDay, type MachineOrder, type MachinePlan, type MachineTag } from "@/lib/machineCalendar";

/** Reserved group namespace; these rows are excluded from the main calendar. */
export const MACHINE_TASK_PREFIX = "machine-task:";
export const MACHINE_TASK_FILTER = 'group_id ~ "machine-task:"';

export type StandaloneTaskInput = {
  machineId: string;
  title: string;
  details: string;
  serverPath: string;
  printServerPath?: string;
  start: string;
  end: string;
};

export type StandaloneTaskRecord = {
  id: string;
  group_id: string;
  text: string;
  notes: string;
  day: string;
  slot: number;
  done?: boolean;
};

type Metadata = { version: 1; details: string; serverPath: string; printServerPath: string; plan: MachinePlan; linkTargetId?: string; workflowRoot?: string; workflowNodeId?: string; workflowOrderId?: string; orderClient?: string; orderNumber?: string };

export function standaloneRecordId(orderId: string) {
  return orderId.startsWith(MACHINE_TASK_PREFIX) ? orderId.slice(MACHINE_TASK_PREFIX.length) : null;
}

export function standaloneMetadata(record: StandaloneTaskRecord): Metadata {
  if (!record.group_id?.startsWith(MACHINE_TASK_PREFIX)) throw new Error("Înregistrarea nu este un task de departament.");
  const parsed = JSON.parse(record.notes);
  if (parsed?.version !== 1 || !parsed.plan || typeof parsed.plan !== "object") throw new Error("Datele taskului de departament sunt invalide.");
  return { ...parsed, details: String(parsed.details || ""), serverPath: String(parsed.serverPath || ""), printServerPath: String(parsed.printServerPath || "") };
}

export function standaloneTaskPayload(input: StandaloneTaskInput, previous?: StandaloneTaskRecord) {
  if (!input.title.trim()) throw new Error("Completează titlul taskului.");
  const start = new Date(`${input.start}T12:00:00`), end = new Date(`${input.end}T12:00:00`);
  if (!input.start || !input.end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) throw new Error("Intervalul taskului este invalid.");
  const old = previous ? standaloneMetadata(previous) : null;
  const metadata: Metadata = {
    ...old, version: 1, details: input.details.trim(), serverPath: input.serverPath.trim(),
    printServerPath: (input.printServerPath ?? old?.printServerPath ?? "").trim(),
    plan: { ...(old?.plan || { progress: 0, status: "idle" }), start: start.toISOString(), end: end.toISOString() },
  };
  return {
    group_id: `${MACHINE_TASK_PREFIX}${input.machineId}`, text: input.title.trim(), notes: JSON.stringify(metadata),
    day: input.start, slot: previous?.slot ?? 0, done: metadata.plan.status === "finished",
  };
}

export function standalonePlanPayload(record: StandaloneTaskRecord, change: MachinePlan) {
  const metadata = standaloneMetadata(record);
  const completedAt = metadata.plan.status === 'finished' ? metadata.plan.completed_at : undefined;
  metadata.plan = { ...metadata.plan, ...change };
  if (change.status === "finished") metadata.plan.completed_at = completedAt || new Date().toISOString();
  else if (change.status) delete metadata.plan.completed_at;
  return { notes: JSON.stringify(metadata), day: machineDay(metadata.plan.start) || record.day,
    slot: metadata.plan.calendar_slot ?? record.slot, done: metadata.plan.status === "finished" };
}

export function standaloneTasksAsOrders(records: StandaloneTaskRecord[], machines: MachineTag[]): MachineOrder[] {
  return records.flatMap((record) => {
    const machine = machines.find((item) => record.group_id === `${MACHINE_TASK_PREFIX}${item.id}`);
    if (!machine) return [];
    try {
      const metadata = standaloneMetadata(record);
      return [{ id: `${MACHINE_TASK_PREFIX}${record.id}`, _standaloneTaskId: record.id, _linkTargetId: metadata.linkTargetId, ...(metadata.workflowRoot ? { _workflowRoot: metadata.workflowRoot } : {}), ...(metadata.workflowNodeId ? { _workflowNodeId: metadata.workflowNodeId } : {}), ...(metadata.workflowOrderId ? { _workflowOrderId: metadata.workflowOrderId } : {}), ...(metadata.orderNumber ? { ibee_id: metadata.orderNumber } : {}), titlu: record.text,
        client: metadata.orderClient || "Task fără comandă", detalii: metadata.details, manual_path: metadata.serverPath, path_nas_print: metadata.printServerPath, mentiuni_operator: metadata.details,
        data_start: metadata.plan.start, termen_limita: metadata.plan.end,
        planificare_resurse: { [machine.nume.trim()]: metadata.plan } }];
    } catch { return []; }
  });
}
