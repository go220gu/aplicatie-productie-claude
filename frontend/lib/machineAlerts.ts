import pb from "@/lib/pocketbase";
import type { MachineTag } from "@/lib/machineCalendar";
import { operatorAlertRecipientIds } from "@/lib/operatorAlertSettings";

export type MachineAlertKind = "schedule" | "postponed" | "problem";
export type MachineAlert = { id: string; user_id: string; text: string; link: string; citit: boolean; created?: string };
export type AlertActor = { id: string; nume_complet?: string; name?: string; email?: string };
export type AlertEnvelope = { kind: MachineAlertKind; group: string; machineId: string; machineName: string; senderId: string; text: string; recipients: string[] };

export function machineAlertInfo(link?: string) {
  if (!link?.startsWith("/operator?")) return null;
  const params = new URLSearchParams(link.slice(link.indexOf("?") + 1));
  const kind = params.get("machine_alert");
  if ((kind !== "schedule" && kind !== "postponed" && kind !== "problem") || !params.get("alert_group") || !params.get("machine_sender") || !params.get("machine_id")) return null;
  return { kind: kind as MachineAlertKind, group: params.get("alert_group")!, senderId: params.get("machine_sender")!, machineId: params.get("machine_id")! };
}

export function machineAlertLink(alert: AlertEnvelope) {
  return `/operator?${new URLSearchParams({ utilaj: alert.machineName, machine_alert: alert.kind, alert_group: alert.group, machine_sender: alert.senderId, machine_id: alert.machineId })}`;
}

export function alertActorName(actor: AlertActor) { return actor.nume_complet || actor.name || actor.email || "Un utilizator"; }

export async function machineOperatorIds(machine: MachineTag) {
  const [users, fresh] = await Promise.all([
    pb.collection("users").getFullList({ filter: pb.filter("assigned_machines ?= {:machine}", { machine: machine.id }), fields: "id", requestKey: null }),
    pb.collection("global_tags").getOne(machine.id, { expand: "linked_operators", requestKey: null }),
  ]);
  const ids = new Set(users.map((user) => String(user.id)));
  const linked = fresh.expand?.linked_operators;
  for (const operator of Array.isArray(linked) ? linked : linked ? [linked] : []) {
    if (operator.user_associated) ids.add(String(operator.user_associated));
  }
  return [...ids];
}

export async function configuredOperatorAlertRecipients() {
  const settings = await pb.collection("app_settings").getList(1, 1, { fields: "comenzi_defaults", requestKey: null });
  return operatorAlertRecipientIds(settings.items[0]?.comenzi_defaults);
}

/** Retry safely after partial delivery; never overwrite a recipient's confirmation. */
export async function deliverMachineAlert(envelope: AlertEnvelope): Promise<MachineAlert[]> {
  const recipients = [...new Set(envelope.recipients.filter(Boolean))];
  if (!recipients.length) throw new Error("Nu există destinatari configurați pentru această alertă.");
  const link = machineAlertLink(envelope);
  const existing = await pb.collection("notificari").getFullList({ filter: pb.filter("link = {:link}", { link }), requestKey: null }) as unknown as MachineAlert[];
  const results = await Promise.allSettled(recipients.map(async (userId) => {
    const found = existing.find((item) => item.user_id === userId);
    return found || await pb.collection("notificari").create({ user_id: userId, text: envelope.text, link, citit: false }, { requestKey: null }) as unknown as MachineAlert;
  }));
  if (results.some((result) => result.status === "rejected")) throw new Error("Alerta nu a ajuns la toți destinatarii. Reîncearcă trimiterea.");
  return results.map((result) => (result as PromiseFulfilledResult<MachineAlert>).value);
}
