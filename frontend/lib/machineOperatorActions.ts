import pb from "@/lib/pocketbase";
import { addDays, dayKeyDiff, toLocalDateStr } from "@/lib/calendarWeek";
import { machineDay, machineHasProblem, machineTaskDates, moveMachinePlan, type MachineOrder, type MachinePlan, type MachineTag } from "@/lib/machineCalendar";
import { standaloneMetadata, standalonePlanPayload, type StandaloneTaskRecord } from "@/lib/machineStandaloneTasks";
import { configuredOperatorAlertRecipients, alertActorName, deliverMachineAlert, type AlertActor, type AlertEnvelope } from "@/lib/machineAlerts";

export function resolvedProblemChange(plan: MachinePlan): MachinePlan {
  return { problem_active: false, problem_desc: "", pending_problem_alert: null, status: plan.status === "problem" ? "paused" : plan.status || "idle" };
}

export function reportedProblemChange(plan: MachinePlan, description: string): MachinePlan {
  if (!description.trim()) throw new Error("Descrie problema întâmpinată.");
  return { problem_active: true, problem_desc: description.trim(), status: plan.status === "finished" ? "finished" : "problem" };
}

export function postponedPlan(plan: MachinePlan, order: MachineOrder, machine: MachineTag, day: string, now = new Date()): MachinePlan {
  if (plan.status === "finished") throw new Error("O operație terminată nu poate fi împinsă.");
  const range = machineTaskDates({ plan, order, machine, key: machine.nume });
  const from = [range.start, day, toLocalDateStr(now)].filter(Boolean).sort().at(-1)!;
  const next = toLocalDateStr(addDays(new Date(`${from}T12:00:00`), 1));
  const moved = moveMachinePlan(plan, next, plan.calendar_slot ?? 0, range.start);
  // Preserve the order on each day as a multi-day task moves across DST/weekends.
  moved.day_order = Object.fromEntries(Object.entries(plan.day_order || {}).map(([key, rank]) => {
    const delta = dayKeyDiff(range.start || from, next);
    return [toLocalDateStr(addDays(new Date(`${key}T12:00:00`), delta)), rank];
  }));
  // Work cannot stay "running" after it leaves today's queue.
  if (moved.status === "running") moved.status = "paused";
  if (machineHasProblem(plan)) moved.problem_active = true;
  return moved;
}

/** A persisted outbox prevents an alert retry from moving the operation again. */
export async function postponeOperatorTask(task: MachineOrder, key: string, machine: MachineTag, actor: AlertActor, day: string) {
  if (!actor.id) throw new Error("Sesiunea operatorului nu este disponibilă.");
  const standaloneId = task._standaloneTaskId;
  const collection = standaloneId ? "calendar_entries" : "comenzi", id = standaloneId || task.id;
  const fresh = await pb.collection(collection).getOne(id, { requestKey: null });
  const old = standaloneId ? standaloneMetadata(fresh as unknown as StandaloneTaskRecord).plan : fresh.planificare_resurse?.[key] as MachinePlan | undefined;
  if (standaloneId && fresh.group_id !== `machine-task:${machine.id}`) throw new Error("Taskul a fost mutat pe alt departament. Reîncarcă lista.");
  if (!old) throw new Error("Operația nu mai există. Reîncarcă lista.");
  if (!standaloneId && fresh.status === "livrat") throw new Error("Comanda a fost deja livrată.");
  const retry = old.pending_postpone_alert as AlertEnvelope | undefined;
  const recipients = await configuredOperatorAlertRecipients();
  if (!recipients.length) throw new Error("Alege destinatarii în Administrare → Utilizatori → Alerte operatori înainte de a folosi «Împinge».");
  const next = retry ? old : postponedPlan(old, standaloneId ? task : fresh as unknown as MachineOrder, machine, day);
  const envelope: AlertEnvelope = retry ? { ...retry, recipients } : {
    kind: "postponed", group: crypto.randomUUID(), machineId: machine.id, machineName: machine.nume, senderId: actor.id, recipients,
    text: `${alertActorName(actor)} a împins ${standaloneId ? "taskul" : "comanda"} ${task.ibee_id || task.numar ? `#${task.ibee_id || task.numar} · ` : ""}${fresh.titlu || fresh.text || task.titlu || task.id} în ziua următoare, pe ${machine.nume}. Noua dată: ${machineDay(next.start)}.`,
  };
  if (!retry) {
    const pending = { ...next, pending_postpone_alert: envelope };
    await pb.collection(collection).update(id, standaloneId ? standalonePlanPayload(fresh as unknown as StandaloneTaskRecord, pending) : { planificare_resurse: { ...fresh.planificare_resurse, [key]: pending } }, { requestKey: null });
  }
  try {
    await deliverMachineAlert(envelope);
    const latest = await pb.collection(collection).getOne(id, { requestKey: null });
    const plan = standaloneId ? standaloneMetadata(latest as unknown as StandaloneTaskRecord).plan : latest.planificare_resurse?.[key];
    if (plan?.pending_postpone_alert?.group === envelope.group) {
      const cleared = { ...plan, pending_postpone_alert: null };
      await pb.collection(collection).update(id, standaloneId ? standalonePlanPayload(latest as unknown as StandaloneTaskRecord, cleared) : { planificare_resurse: { ...latest.planificare_resurse, [key]: cleared } }, { requestKey: null });
    }
  } catch {
    throw new Error("Mutarea a fost salvată, dar alerta către destinatarii aleși nu a fost confirmată de server. Folosește «Retrimite alerta»; comanda nu va fi mutată încă o dată.");
  }
}

export async function reportOperatorProblem(task: MachineOrder, key: string, machine: MachineTag, actor: AlertActor, description: string) {
  if (!actor.id) throw new Error("Sesiunea operatorului nu mai este disponibilă.");
  const standaloneId = task._standaloneTaskId;
  const collection = standaloneId ? "calendar_entries" : "comenzi", id = standaloneId || task.id;
  const fresh = await pb.collection(collection).getOne(id, { requestKey: null });
  const old: MachinePlan | undefined = standaloneId ? standaloneMetadata(fresh as unknown as StandaloneTaskRecord).plan : fresh.planificare_resurse?.[key];
  if (!old || standaloneId && fresh.group_id !== `machine-task:${machine.id}`) throw new Error("Operația nu mai există pe acest departament. Reîncarcă lista.");
  const retry = old.pending_problem_alert as AlertEnvelope | undefined;
  const change = reportedProblemChange(old, description);
  // Store the problem even if settings or notification delivery are unavailable.
  const envelope: AlertEnvelope = retry || {
    kind: "problem", group: crypto.randomUUID(), machineId: machine.id, machineName: machine.nume, senderId: actor.id, recipients: [],
    text: `${alertActorName(actor)} a raportat o problemă la ${machine.nume}, ${task._standaloneTaskId ? "taskul" : "comanda"} ${fresh.ibee_id || fresh.numar ? `#${fresh.ibee_id || fresh.numar} · ` : ""}${fresh.titlu || fresh.text || task.titlu || task.id}: ${change.problem_desc}`,
  };
  if (!retry) await pb.collection(collection).update(id, standaloneId ? standalonePlanPayload(fresh as unknown as StandaloneTaskRecord, { ...change, pending_problem_alert: envelope }) : {
    planificare_resurse: { ...fresh.planificare_resurse, [key]: { ...old, ...change, pending_problem_alert: envelope } },
  }, { requestKey: null });
  try {
    const recipients = await configuredOperatorAlertRecipients();
    if (!recipients.length) throw new Error("no recipients");
    await deliverMachineAlert({ ...envelope, recipients });
    const latest = await pb.collection(collection).getOne(id, { requestKey: null });
    const plan = standaloneId ? standaloneMetadata(latest as unknown as StandaloneTaskRecord).plan : latest.planificare_resurse?.[key];
    if (plan?.pending_problem_alert?.group === envelope.group) {
      const cleared = { ...plan, pending_problem_alert: null };
      await pb.collection(collection).update(id, standaloneId ? standalonePlanPayload(latest as unknown as StandaloneTaskRecord, cleared) : { planificare_resurse: { ...latest.planificare_resurse, [key]: cleared } }, { requestKey: null });
    }
  } catch {
    throw new Error("Problema a fost salvată, dar alerta nu a putut fi trimisă. Verifică destinatarii din Administrare → Utilizatori → Alerte operatori și folosește «Retrimite alerta despre problemă».");
  }
}
