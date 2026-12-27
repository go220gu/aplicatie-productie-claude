import { addDays, dayKeyDiff, toLocalDateStr } from "@/lib/calendarWeek";

export type MachinePlan = {
  start?: string;
  end?: string;
  status?: string;
  progress?: number;
  problem_desc?: string;
  problem_active?: boolean;
  operator_details?: string;
  source_task_id?: string;
  source_task?: { machineId?: string; title: string; details: string; serverPath: string; printServerPath: string };
  completed_at?: string;
  calendar_slot?: number;
  day_order?: Record<string, number>;
  [key: string]: unknown;
};

export type MachineTag = {
  id: string;
  nume: string;
  culoare?: string;
  linked_operators?: string[];
  expand?: { linked_operators?: { user_associated?: string }[] };
};

export type MachineOrder = {
  id: string;
  titlu?: string;
  client?: string;
  ibee_id?: string; numar?: string;
  data_start?: string;
  termen_limita?: string;
  in_productie?: boolean;
  status?: string;
  tags_utilaje?: string[];
  planificare_resurse?: Record<string, MachinePlan>;
  _standaloneTaskId?: string;
  _workflowRoot?: string;
  _workflowNodeId?: string;
  _workflowOrderId?: string;
  _linkTargetId?: string;
  detalii?: string;
  manual_path?: string;
  path_nas_print?: string;
  mentiuni_operator?: string;
};

export type MachineCalendarTask = {
  order: MachineOrder;
  machine: MachineTag;
  key: string;
  plan: MachinePlan;
};

/** Include workflow jobs stored as calendar tasks, retaining their own IDs for edits. */
export function machineOperationsByOrder(orders: MachineOrder[], machines: MachineTag[], visible: { id: string; expanded?: MachineOrder }[]) {
  const result = new Map<string, MachineCalendarTask[]>();
  const current = new Map(orders.map(order => [order.id, order]));
  const names = machines.map(machine => machine.nume);
  const append = (target: string, order: MachineOrder) => {
    const tasks = result.get(target);
    if (!tasks) return;
    for (const machine of machines) for (const key of machinePlanKeys(order.planificare_resurse || {}, machine.nume, names)) {
      if (!tasks.some(task => task.order.id === order.id && task.key === key)) {
        tasks.push({ order, machine, key, plan: order.planificare_resurse![key] });
      }
    }
  };
  for (const { id, expanded } of visible) {
    if (!result.has(id)) result.set(id, []);
    const order = current.get(id) || (expanded?.in_productie === true ? expanded : undefined);
    if (order) append(id, order);
  }
  for (const order of orders) {
    const target = order._workflowOrderId || order._linkTargetId;
    if (target) append(target, order);
  }
  return result;
}

/** A reopened live operation must not also reappear as a completed history row. */
export function operatorCompletionHistory<T extends { comanda_id?: string; machine_key?: string }>(history: T[], orders: MachineOrder[], completedKeys: Set<string>): T[] {
  const active = new Set(orders.flatMap(order => Object.entries(order.planificare_resurse || {})
    .filter(([, plan]) => plan.status !== 'finished').map(([key]) => `${order.id}:${key}`)));
  return history.filter(item => item.comanda_id && !completedKeys.has(`${item.comanda_id}:${item.machine_key}`) && !active.has(`${item.comanda_id}:${item.machine_key}`));
}

/** Closing a hover drawer unregisters its draggable. Its stable ID still lets
 * us recover the exact operation, including standalone IDs and multi-part keys.
 */
export function machineTaskFromDragId(id: string, orders: MachineOrder[], machines: MachineTag[]): MachineCalendarTask | undefined {
  const match = /^machine-task:(.*):(drawer|calendar):\d{4}-\d{2}-\d{2}$/.exec(id);
  if (!match) return undefined;
  const names = machines.map((machine) => machine.nume);
  for (const order of orders) {
    if (!match[1].startsWith(`${order.id}:`)) continue;
    const key = match[1].slice(order.id.length + 1);
    const plan = order.planificare_resurse || {};
    if (!Object.hasOwn(plan, key) || !plan[key]) continue;
    const machine = machines.find((item) => machinePlanKeys(plan, item.nume, names).includes(key));
    if (machine) return { order, key, plan: plan[key], machine };
  }
  return undefined;
}

export function machinesForOperator(machines: MachineTag[], userId: string, assignedIds: string[]) {
  return machines.filter((machine) => assignedIds.includes(machine.id)
    || machine.expand?.linked_operators?.some((operator) => operator.user_associated === userId))
    .map((machine) => machine.nume.trim());
}

export function machinePlanKeys(plan: Record<string, MachinePlan>, name: string, names: string[] = [name]) {
  return Object.keys(plan).filter((key) => {
    const owner = names.filter((candidate) => key === candidate || key.startsWith(`${candidate}_`))
      .sort((a, b) => b.length - a.length)[0];
    return owner === name;
  });
}

export function machineDay(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toLocalDateStr(date);
}

export function machineTaskDates(task: MachineCalendarTask) {
  const start = machineDay(task.plan.start || task.order.data_start);
  const end = machineDay(task.plan.end || task.order.termen_limita) || start;
  return { start, end: end < start ? start : end };
}

/** Extend unfinished work through today without overwriting the original deadline.
 * This also catches up after a weekend or when nobody had the application open.
 */
export function machineTaskVisibleDates(task: MachineCalendarTask, today = toLocalDateStr(new Date())) {
  const planned = machineTaskDates(task);
  const closedOrder = task.order.status === "livrat" || task.order.status === "anulata";
  const through = closedOrder ? "" : task.plan.status === "finished" ? machineDay(task.plan.completed_at) : today;
  return { ...planned, end: planned.start && through > planned.end ? through : planned.end, plannedEnd: planned.end };
}

export function machineCarryoverInfo(task: MachineCalendarTask, day: string, today = toLocalDateStr(new Date())) {
  const range = machineTaskVisibleDates(task, today);
  if (!range.start || !range.plannedEnd || day <= range.plannedEnd || day > range.end || day < range.start) return null;
  return { days: dayKeyDiff(range.plannedEnd, day), plannedEnd: range.plannedEnd, finished: task.plan.status === "finished" };
}

export function machineTasksForDay(orders: MachineOrder[], machine: MachineTag, day: string, names: string[], today = toLocalDateStr(new Date())) {
  return orders.flatMap((order) => machinePlanKeys(order.planificare_resurse || {}, machine.nume, names)
    .map((key) => ({ order, machine, key, plan: order.planificare_resurse![key] })))
    .filter((task) => {
      const dates = machineTaskVisibleDates(task, today);
      return dates.start && dates.start <= day && dates.end >= day;
    })
    .sort((a, b) => compareMachinePlans(a.plan, b.plan, day)
      || (a.order.ibee_id || a.order.id).localeCompare(b.order.ibee_id || b.order.id));
}

export function tasksForMachineOperator<T extends MachineOrder>(records: T[], machine: string, date: Date, names: string[], today = new Date()) {
  const day = toLocalDateStr(date);
  const isToday = day === toLocalDateStr(today);
  return records.flatMap((order) => machinePlanKeys(order.planificare_resurse || {}, machine, names)
    .filter((key) => {
      const plan = order.planificare_resurse![key];
      if (!plan) return false;
      const range = machineTaskVisibleDates({ order, key, plan, machine: { id: machine, nume: machine } }, toLocalDateStr(today));
      return (order._standaloneTaskId && plan.status === "finished" && machineDay(String(plan.completed_at || "")) === day)
        || (isToday && !!plan.pending_postpone_alert)
        || !!range.start && range.start <= day && range.end >= day;
    }).map((key) => ({ ...order, _machineKey: key })))
    .sort((a, b) => compareMachinePlans(a.planificare_resurse![a._machineKey], b.planificare_resurse![b._machineKey], day)
      || (a.ibee_id || a.id).localeCompare(b.ibee_id || b.id));
}

export function machineExecutionRank(plan: MachinePlan, day: string) {
  return plan.day_order?.[day] ?? plan.calendar_slot ?? 0;
}

export function compareMachinePlans(a: MachinePlan, b: MachinePlan, day: string) {
  const finished = Number(a.status === 'finished') - Number(b.status === 'finished');
  if (finished) return finished;
  if (a.status === 'finished' && b.status === 'finished') {
    const completed = (Date.parse(a.completed_at || '') || 0) - (Date.parse(b.completed_at || '') || 0);
    if (completed) return completed;
  }
  return machineExecutionRank(a, day) - machineExecutionRank(b, day);
}

export function reorderMachineBar(ids: string[], source: string, target: string) {
  const from = ids.indexOf(source), to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function machineProgress(plan: MachinePlan) {
  if (plan.status === "finished") return 100;
  return Math.min(100, Math.max(0, Number(plan.progress) || 0));
}

export function machineHasProblem(plan: MachinePlan) {
  return plan.problem_active === true || plan.status === "problem";
}

export const MACHINE_STATUS = {
  idle: { label: "Planificat", card: "bg-slate-50 border-slate-300 text-slate-800", bar: "bg-slate-500" },
  running: { label: "În lucru", card: "bg-green-50 border-green-400 text-green-900", bar: "bg-green-500" },
  paused: { label: "Pauză", card: "bg-yellow-50 border-yellow-400 text-yellow-900", bar: "bg-yellow-400" },
  problem: { label: "Problemă", card: "bg-red-50 border-red-400 text-red-900", bar: "bg-red-500" },
  finished: { label: "Terminat", card: "bg-blue-50 border-blue-400 text-blue-900", bar: "bg-blue-500" },
};

export function machineStatus(status?: string) {
  return MACHINE_STATUS[status as keyof typeof MACHINE_STATUS] || MACHINE_STATUS.idle;
}

export function moveMachinePlan(plan: MachinePlan, day: string, slot: number, originalStart?: string): MachinePlan {
  const startKey = machineDay(plan.start) || originalStart || day;
  const endKey = machineDay(plan.end) || startKey;
  const duration = Math.max(0, dayKeyDiff(startKey, endKey));
  const start = new Date(`${day}T12:00:00`);
  if (Number.isNaN(start.getTime())) throw new Error("Data planificării este invalidă.");
  return { ...plan, start: start.toISOString(), end: addDays(start, duration).toISOString(), calendar_slot: slot };
}
