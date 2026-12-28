import { machineHasProblem, machinePlanKeys, type MachineOrder, type MachineTag } from './machineCalendar';
import { standaloneTasksAsOrders, type StandaloneTaskRecord } from './machineStandaloneTasks';

export type AttentionKind = 'late' | 'problems' | 'prices' | 'supplies';
export type AttentionOrder = MachineOrder & {
  tip_deadline?: string;
  status_flux?: Record<string, string>;
  necesar_aprovizionare?: unknown;
};
export type AttentionRow = {
  id: string; orderId?: string; client: string; title: string; detail: string;
  date?: string; machine?: string; quantity?: number; format?: string;
};
export type AttentionLists = Record<AttentionKind, AttentionRow[]>;

const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function dateKey(value?: string) {
  const key = value?.slice(0, 10) || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
  const parsed = new Date(`${key}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === key ? key : '';
}
function supplyRows(raw: unknown): Record<string, unknown>[] {
  try {
    const rows = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object') : [];
  } catch { return []; }
}

/** Read-only classifications; counts and the displayed lists share the same rows. */
export function dashboardAttentionLists(orders: AttentionOrder[], standalone: StandaloneTaskRecord[], machines: MachineTag[], today: string, statuses: { slug?: string; nume?: string }[] = []): AttentionLists {
  const lists: AttentionLists = { late: [], problems: [], prices: [], supplies: [] };
  const priceCodes = new Set(['necesar_preturi', ...statuses.filter(status => normalized(status.nume || '') === 'necesarpreturi' || normalized(status.slug || '') === 'necesarpreturi').map(status => status.slug || '')]);
  const unique = [...new Map(orders.map(order => [order.id, order])).values()];
  const open = unique.filter(order => order.status !== 'livrat' && order.status !== 'anulata');
  for (const order of open) {
    const row = { id: order.id, orderId: order.id, client: order.client || '', title: order.titlu || '', detail: order.ibee_id || order.numar ? `#${order.ibee_id || order.numar}` : '', date: dateKey(order.termen_limita) };
    if (order.status !== 'cotatie' && order.tip_deadline !== 'tbd' && row.date && row.date < today) lists.late.push(row);
    if (priceCodes.has(order.status || '')) lists.prices.push(row);
    if (!['oprit', 'in_curs', 'terminat'].includes(order.status_flux?.aprovizionare || '')) continue;
    supplyRows(order.necesar_aprovizionare).forEach((item, index) => {
      const name = String(item.nume || '').trim();
      const quantity = Number(String(item.cantitate ?? '').replace(',', '.'));
      if (!name || !Number.isFinite(quantity) || quantity <= 0 || item.status && item.status !== 'necomandat') return;
      lists.supplies.push({ ...row, id: `${order.id}:supply:${index}`, title: name, detail: order.titlu || '', quantity, format: String(item.format || '') });
    });
  }
  const names = machines.map(machine => machine.nume);
  const seenProblems = new Set<string>();
  for (const order of [...open, ...standaloneTasksAsOrders(standalone, machines)]) {
    const plans = order.planificare_resurse || {};
    for (const machine of machines) for (const key of machinePlanKeys(plans, machine.nume, names)) {
      const plan = plans[key];
      const id = `${order.id}:${key}`;
      if (!plan || typeof plan !== 'object' || !machineHasProblem(plan) || seenProblems.has(id)) continue;
      seenProblems.add(id);
      lists.problems.push({ id, orderId: order._standaloneTaskId ? undefined : order.id,
        client: order.client || '', title: plan.source_task?.title || order.titlu || '',
        detail: plan.problem_desc || '', machine: machine.nume, date: dateKey(plan.end) });
    }
  }
  lists.late.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.title.localeCompare(b.title));
  return lists;
}
