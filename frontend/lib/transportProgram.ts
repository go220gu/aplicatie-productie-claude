export type Vehicle = {
  id: string;
  alias: string;
  nume?: string;
  tip_masina?: string;
  sofer?: string;
  nr_inmatriculare?: string;
};

export type DeliveryOrder = {
  id: string;
  ibee_id?: string; numar?: string;
  client?: string;
  titlu?: string;
};

export type DeliveryEntry = {
  id: string;
  data: string;
  ordine?: number;
  comanda_id?: string;
  titlu?: string;
  adresa?: string;
  expand?: { comanda_id?: DeliveryOrder };
};

export type LibraryAddress = { id: string; alias: string; adresa: string };

// PocketBase can return a date alone or a timestamp. Keep the calendar day
// as recorded, without converting midnight to the browser's time zone.
export function entriesForDay(entries: DeliveryEntry[], day: string) {
  return entries
    .filter(entry => entry.data?.slice(0, 10) === day)
    .sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
}

export async function expandDeliveryOrders(
  entries: DeliveryEntry[],
  load: (id: string) => Promise<DeliveryOrder>,
): Promise<DeliveryEntry[]> {
  const orders = new Map<string, DeliveryOrder>();
  const ids = new Set<string>();
  for (const entry of entries) {
    if (!entry.comanda_id) continue;
    ids.add(entry.comanda_id);
    const order = entry.expand?.comanda_id;
    if (order) orders.set(order.id, order);
  }
  await Promise.all([...ids].map(async id => {
    if (orders.has(id)) return;
    try {
      orders.set(id, await load(id));
    } catch {
      // An inaccessible order must not hide the rest of the delivery list.
    }
  }));
  return entries.map(entry => {
    const order = entry.comanda_id && orders.get(entry.comanda_id);
    if (!order || entry.expand?.comanda_id) return entry;
    return { ...entry, expand: { ...entry.expand, comanda_id: order } };
  });
}
