import { machineTaskDates, moveMachinePlan, type MachineCalendarTask, type MachineTag } from "@/lib/machineCalendar";

export type MachineCloneDraft = {
  source: MachineCalendarTask;
  machine: MachineTag;
  title: string;
  details: string;
  serverPath: string;
  printServerPath: string;
  operatorDetails: string;
  start: string;
  end: string;
};

export function machineCloneDraft(source: MachineCalendarTask, machine: MachineTag, day: string): MachineCloneDraft {
  const range = machineTaskDates(source);
  const moved = moveMachinePlan({ start: range.start, end: range.end }, day, 0);
  return {
    source, machine, title: source.order.titlu || "", details: source.order.detalii || "",
    serverPath: source.order.manual_path || "", printServerPath: source.order.path_nas_print || "",
    operatorDetails: source.plan.operator_details || "", start: machineTaskDates({ ...source, plan: moved }).start, end: machineTaskDates({ ...source, plan: moved }).end,
  };
}

export function machineClonePlan(draft: MachineCloneDraft, position: number) {
  const start = new Date(`${draft.start}T12:00:00`), end = new Date(`${draft.end}T12:00:00`);
  if (!draft.start || !draft.end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) throw new Error("Intervalul copiei este invalid.");
  if (draft.operatorDetails.length > 10000) throw new Error("Detaliile pot avea cel mult 10.000 de caractere.");
  // A clone is a new operation. Never inherit progress, problems, completion,
  // notification outboxes or ordering from the source machine.
  return { start: start.toISOString(), end: end.toISOString(), status: "idle", progress: 0,
    operator_details: draft.operatorDetails.trim(), calendar_slot: position, day_order: { [draft.start]: position } };
}
