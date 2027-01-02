"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Clock, Package, RefreshCw, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useCalendarToday } from '@/hooks/useCalendarToday';
import { dashboardAttentionLists, type AttentionKind, type AttentionOrder, type AttentionRow } from '@/lib/dashboardAttention';
import type { MachineTag } from '@/lib/machineCalendar';
import { MACHINE_TASK_FILTER, type StandaloneTaskRecord } from '@/lib/machineStandaloneTasks';

type Snapshot = { scope: string; loading: boolean; orders: AttentionOrder[]; machines: MachineTag[]; standalone: StandaloneTaskRecord[]; ordersError: boolean; problemsError: boolean };
const EMPTY: Snapshot = { scope: '', loading: true, orders: [], machines: [], standalone: [], ordersError: false, problemsError: false };
const KINDS: AttentionKind[] = ['late', 'problems', 'prices', 'supplies'];
const COLORS = { late: 'text-red-700 bg-red-50 border-red-100', problems: 'text-amber-800 bg-amber-50 border-amber-100', prices: 'text-indigo-700 bg-indigo-50 border-indigo-100', supplies: 'text-orange-800 bg-orange-50 border-orange-100' };

function DashboardAttentionContent({ canReadOrders, canReadProblems, canReadSupplies, canOpenOrder, canOpenOperator, statuses, english = false }: {
  canReadOrders: boolean; canReadProblems: boolean; canReadSupplies: boolean; canOpenOrder: boolean; canOpenOperator: boolean;
  statuses: { slug?: string; nume?: string }[]; english?: boolean;
}) {
  const today = useCalendarToday(), panelId = useId();
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY), [refresh, setRefresh] = useState(0);
  const [active, setActive] = useState<AttentionKind | null>(null), [page, setPage] = useState(1);
  const scope = `${canReadOrders}:${canReadProblems}:${canReadSupplies}`;
  const anyAccess = canReadOrders || canReadProblems || canReadSupplies;
  useEffect(() => {
    if (!anyAccess) return;
    let alive = true, request = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribers: (() => void)[] = [];
    const load = async () => {
      const current = ++request;
      setSnapshot(previous => ({ ...previous, scope, loading: true }));
      const fields = ['id', 'client', 'titlu', 'ibee_id', 'numar', 'status', 'termen_limita', 'tip_deadline', ...(canReadProblems ? ['planificare_resurse'] : []), ...(canReadSupplies ? ['status_flux', 'necesar_aprovizionare'] : [])].join(',');
      const [orders, tags, standalone] = await Promise.allSettled([
        pb.collection('comenzi').getFullList<AttentionOrder>({ filter: 'status!="anulata" && status!="cerere" && status!="livrat" && id !~ "mtj%"', fields, requestKey: null }),
        canReadProblems ? pb.collection('global_tags').getFullList<MachineTag & { tip?: string; category?: string }>({ fields: 'id,nume,tip,category', requestKey: null }) : Promise.resolve([]),
        canReadProblems ? pb.collection('calendar_entries').getFullList<StandaloneTaskRecord>({ filter: MACHINE_TASK_FILTER, fields: 'id,group_id,text,notes,day,slot,done', requestKey: null }) : Promise.resolve([]),
      ]);
      if (!alive || current !== request) return;
      setSnapshot({ scope, loading: false, orders: orders.status === 'fulfilled' ? orders.value : [],
        machines: tags.status === 'fulfilled' ? tags.value.filter(tag => tag.tip === 'utilaj' || tag.category === 'utilaj') : [],
        standalone: standalone.status === 'fulfilled' ? standalone.value : [],
        ordersError: orders.status === 'rejected', problemsError: tags.status === 'rejected' || standalone.status === 'rejected' });
    };
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void load(), 150); };
    void load();
    for (const collection of canReadProblems ? ['comenzi', 'calendar_entries', 'global_tags'] : ['comenzi']) {
      pb.collection(collection).subscribe('*', schedule).then(unsubscribe => { if (alive) unsubscribers.push(unsubscribe); else unsubscribe(); }).catch(() => {});
    }
    return () => { alive = false; if (timer) clearTimeout(timer); unsubscribers.forEach(unsubscribe => unsubscribe()); };
  }, [anyAccess, canReadProblems, canReadSupplies, scope, refresh]);

  const lists = useMemo(() => dashboardAttentionLists(snapshot.orders, snapshot.standalone, snapshot.machines, today, statuses), [snapshot.orders, snapshot.standalone, snapshot.machines, today, statuses]);
  if (!anyAccess) return null;
  const visible = KINDS.filter(kind => kind === 'problems' ? canReadProblems : kind === 'supplies' ? canReadSupplies : canReadOrders);
  const loading = snapshot.scope !== scope || snapshot.loading;
  const hasError = (kind: AttentionKind) => snapshot.ordersError || kind === 'problems' && snapshot.problemsError;
  const labels = english ? { late: 'Overdue orders', problems: 'Jobs with problems', prices: 'Orders needing prices', supplies: 'Items to order' } : { late: 'Comenzi întârziate', problems: 'Lucrări cu probleme', prices: 'Comenzi de prețuit', supplies: 'Poziții de comandat' };
  const rows = active ? lists[active] : [];
  const totalPages = Math.max(1, Math.ceil(rows.length / 10)), currentPage = Math.min(page, totalPages);
  const linkFor = (row: AttentionRow) => {
    if (active === 'supplies') return `/comenzi/${row.orderId}/estimari?tab=aprovizionare`;
    if (row.orderId && canOpenOrder) return `/comenzi/${row.orderId}`;
    if (active === 'problems') return canOpenOperator ? `/operator?utilaj=${encodeURIComponent(row.machine || '')}` : '/calendar';
    return null;
  };
  return <section aria-label={english ? 'Needs attention' : 'Necesită intervenție'} className="mb-6">
    <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-800">{english ? 'Needs attention' : 'Necesită intervenție'}</h2><button type="button" disabled={loading} aria-label={english ? 'Refresh indicators' : 'Reîncarcă indicatorii'} onClick={() => setRefresh(value => value + 1)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/></button></div>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {visible.map(kind => <button key={kind} type="button" data-attention-kind={kind} aria-expanded={active === kind} aria-controls={panelId} disabled={loading} onClick={() => { setActive(value => value === kind ? null : kind); setPage(1); }} className={`rounded-xl border p-3 text-left transition hover:shadow-md disabled:opacity-60 ${COLORS[kind]} ${active === kind ? 'ring-2 ring-indigo-400 ring-offset-1' : ''}`}>
        <span className="mb-2 flex items-start justify-between gap-2"><span className="text-xs font-semibold leading-snug">{labels[kind]}</span>{kind === 'late' ? <Clock size={15}/> : kind === 'supplies' ? <Package size={15}/> : <AlertTriangle size={15}/>}</span>
        <span className="block text-2xl font-bold tabular-nums">{loading || hasError(kind) ? '—' : lists[kind].length}</span>
        <span className="mt-1 block text-[11px] opacity-75">{hasError(kind) && !loading ? (english ? 'Could not load · open to retry' : 'Încărcare eșuată · deschide pentru reîncercare') : kind === 'supplies' ? (english ? 'Saved procurement items' : 'Din necesarul salvat') : kind === 'problems' ? (english ? 'Including jobs without an order' : 'Inclusiv taskuri fără comandă') : (english ? 'Open filtered list' : 'Deschide lista filtrată')}</span>
      </button>)}
    </div>
    {active && visible.includes(active) && <div id={panelId} className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2"><h3 className="text-xs font-semibold text-slate-700">{labels[active]}{!loading && !hasError(active) && ` · ${rows.length}`}</h3><button type="button" aria-label={english ? 'Close filtered list' : 'Închide lista filtrată'} onClick={() => setActive(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={15}/></button></div>
      {loading ? <p role="status" className="p-4 text-xs text-slate-500">{english ? 'Loading…' : 'Se încarcă…'}</p> : hasError(active) ? <div role="alert" className="p-4 text-xs text-red-700">{english ? 'The list could not be loaded.' : 'Lista nu a putut fi încărcată.'}<button type="button" onClick={() => setRefresh(value => value + 1)} className="ml-2 font-semibold underline">{english ? 'Retry' : 'Reîncearcă'}</button></div> : rows.length === 0 ? <p className="p-4 text-xs text-slate-400">{english ? 'No items in this list.' : 'Nu sunt elemente în această listă.'}</p> : <ul className="divide-y divide-slate-100">
        {rows.slice((currentPage - 1) * 10, currentPage * 10).map(row => { const href = linkFor(row); return <li key={row.id} className="flex items-start justify-between gap-3 px-3 py-3 text-xs"><div className="min-w-0"><p className="break-words font-semibold text-slate-800">{row.title || row.client}</p><p className="mt-0.5 break-words text-slate-500">{[row.client, row.machine].filter(Boolean).join(' · ')}</p>{row.detail && <p className="mt-1 line-clamp-2 break-words text-slate-500" title={row.detail}>{row.detail}</p>}<p className="mt-1 text-[11px] text-slate-400">{row.quantity !== undefined ? `${row.quantity} ${row.format || ''}` : row.date ? new Date(`${row.date}T12:00:00`).toLocaleDateString(english ? 'en-GB' : 'ro-RO') : ''}</p></div>{href && <Link href={href} className="shrink-0 rounded-lg border border-slate-200 px-2 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50">{english ? 'Open' : 'Deschide'}</Link>}</li>; })}
      </ul>}
      {!loading && !hasError(active) && totalPages > 1 && <div className="flex items-center justify-between border-t border-slate-100 p-2 text-xs text-slate-500"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30">←</button><span>{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30">→</button></div>}
    </div>}
  </section>;
}

export default function DashboardAttention(props: ComponentProps<typeof DashboardAttentionContent>) {
  return <FeatureGate id="dashboardAttention"><DashboardAttentionContent {...props} /></FeatureGate>;
}
