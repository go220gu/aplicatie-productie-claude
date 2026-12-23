import pb from "@/lib/pocketbase";

const getVisualStartOfDay = (dateSource: string | Date | undefined): Date => {
  if (!dateSource) return new Date(new Date().setHours(0, 0, 0, 0));
  if (typeof dateSource === "string" && dateSource.includes("T")) {
    const dateOnly = dateSource.split("T")[0];
    const [year, month, day] = dateOnly.split("-").map(Number);
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }
  const d = new Date(dateSource);
  if (Number.isNaN(d.getTime())) return new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const formatForDb = (date: Date): string => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};

export function getMachinesOnOrder(order: { tags_utilaje?: string[] | null }): string[] {
  return Array.isArray(order.tags_utilaje) ? order.tags_utilaje.filter(Boolean) : [];
}

/** Utilaje de pe comandă care nu sunt încă în planificare_resurse (Gantt). */
export function getMachinesNotInGantt(order: {
  tags_utilaje?: string[] | null;
  planificare_resurse?: Record<string, unknown> | null;
}): string[] {
  const machines = getMachinesOnOrder(order);
  const savedPlan = order.planificare_resurse || {};
  return machines.filter((name) => {
    const isActive = Object.keys(savedPlan).some(
      (k) => k === name || k.startsWith(`${name}__`)
    );
    return !isActive;
  });
}

export function canAddOrderToGantt(order: {
  in_productie?: boolean;
  tip_deadline?: string;
  termen_limita?: string;
}): { ok: boolean; reason?: string } {
  if (order.in_productie) return { ok: true };
  if (order.tip_deadline === "tbd" || (!order.termen_limita && order.tip_deadline !== "in_transe")) {
    return { ok: false, reason: "Comanda are termen TBD sau fără dată – nu poate intra în Gantt." };
  }
  return { ok: true };
}

/** Adaugă utilaj în Gantt; pune comanda în producție dacă nu era deja. */
export async function activateMachineOnOrder(
  orderId: string,
  machineName: string
): Promise<{ addedToProduction: boolean; alreadyActive: boolean }> {
  const record = await pb.collection("comenzi").getOne<Parameters<typeof canAddOrderToGantt>[0] & {
    planificare_resurse?: Record<string, unknown>;
    data_start?: string;
    created: string;
  }>(orderId);
  const plan = { ...(record.planificare_resurse || {}) };
  const alreadyActive = Object.keys(plan).some(
    (k) => k === machineName || k.startsWith(`${machineName}__`)
  );
  if (alreadyActive) return { addedToProduction: false, alreadyActive: true };

  const gate = canAddOrderToGantt(record);
  if (!gate.ok) throw new Error(gate.reason || "Nu se poate adăuga în Gantt.");

  const startCmd = getVisualStartOfDay(record.data_start || record.created);
  const endCmd = new Date(startCmd);
  endCmd.setDate(startCmd.getDate() + 1);
  const dbEnd = new Date(endCmd);
  dbEnd.setDate(dbEnd.getDate() - 1);

  plan[machineName] = {
    start: formatForDb(startCmd),
    end: formatForDb(dbEnd),
    progress: 0,
    status: "idle",
  };

  const update: Record<string, unknown> = { planificare_resurse: plan };
  const addedToProduction = !record.in_productie;
  if (addedToProduction) update.in_productie = true;

  await pb.collection("comenzi").update(orderId, update);
  return { addedToProduction, alreadyActive: false };
}
