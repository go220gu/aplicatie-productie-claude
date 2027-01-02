"use client";
import {lucrareTeren} from '@/lib/montaje';

import React, { useEffect, useMemo, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowDownWideNarrow, ArrowUpWideNarrow, Calendar, RotateCcw, Search, X } from "lucide-react";
import pb from "@/lib/pocketbase";
import HalaDepartmentActions from '@/components/HalaDepartmentActions';
import { halaUserMachines, halaOrderIncluded, halaDepartmentRows, type HalaTag } from '@/lib/halaDepartments';
import { useWorkflowContext } from '@/context/WorkflowProvider';
import { watchNotificationRefresh } from '@/lib/notificationRefresh';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { halaOperationRequest } from '@/lib/halaOperationsClient';
import { mapBatches } from '@/lib/refreshWork';
import type { WorkflowView } from '@/lib/workflows';
import HalaShell from "@/components/HalaShell";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";

type ProjectTask = { id: string; done?: boolean; comanda?: string | { id: string } | null };

type ComandaCard = {
  id: string;
  ibee_id?: string; numar?: string;
  client?: string;
  titlu?: string;
  termen_limita?: string;
  status?: string;
  tags_persoane?: string[];
  tags_utilaje?: string[];
  planificare_resurse?: import("@/lib/machineCalendar").MachineOrder["planificare_resurse"];
  created?: string;
};

type SortCreatedDir = "desc" | "asc"; // desc = nou → vechi, asc = vechi → nou

function isLivratComandaStatus(status?: string): boolean {
  const s = String(status ?? "").trim().toLowerCase();
  if (!s) return false;
  return (
    s === "livrat" ||
    s === "livrata" ||
    s === "livrat_partial" ||
    s === "livrat partial" ||
    s.includes("livrat")
  );
}

function matchesSearch(cmd: ComandaCard, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [cmd.ibee_id, cmd.client, cmd.titlu, cmd.status]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function sortByCreated(a: ComandaCard, b: ComandaCard, dir: SortCreatedDir): number {
  const ta = a.created ? new Date(a.created).getTime() : 0;
  const tb = b.created ? new Date(b.created).getTime() : 0;
  return dir === "desc" ? tb - ta : ta - tb;
}

export default function HalaProiectePage() {
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const { user } = useAuth();
  const canHala = can("mod_hala") !== "none";
  const canEdit = can("mod_hala") === "edit" || can("mod_operator") === "edit";
  const workflow = useWorkflowContext(), workflowsEnabled = useAppFeature('operationDependencies');
  const [fallbackViews, setFallbackViews] = useState<Record<string, WorkflowView>>({});
  const viewMap = workflowsEnabled ? workflow?.views : fallbackViews;
  const [tags, setTags] = useState<HalaTag[]>([]), [machines, setMachines] = useState<HalaTag[]>([]);
  const reloadOrders = useRef<() => Promise<void>>(async () => {});

  const [loading, setLoading] = useState(true);
  const [myTag, setMyTag] = useState<string | null>(null);
  const [orders, setOrders] = useState<ComandaCard[]>([]);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortCreatedDir, setSortCreatedDir] = useState<SortCreatedDir>("desc");
  const [personalTaskDoneByComanda, setPersonalTaskDoneByComanda] = useState<Record<
    string,
    { taskId: string; done: boolean }
  >>({});

  useEffect(() => {
    if (permLoading) return;
    if (!canHala) router.replace(homePage || "/hala");
  }, [permLoading, canHala, homePage, router]);

  const taskVersion = useRef(0);
  const reloadPersonalTasks = React.useCallback(async () => {
    const version = ++taskVersion.current;
    if (!user?.id || !canHala) return;
    try {
      const items = await pb.collection("personal_tasks").getFullList<ProjectTask>({
        filter: `user="${user.id}"`,
        sort: "-created",
        fields: "id,done,comanda",
        requestKey: null,
      });

      const map: Record<string, { taskId: string; done: boolean }> = {};
      for (const t of items) {
        const c = t?.comanda;
        const comandaId = typeof c === "string" ? c : c?.id;
        if (!comandaId) continue;
        if (map[comandaId]) continue; // păstrăm cel mai recent task pentru acea comandă
        map[comandaId] = { taskId: t.id, done: !!t.done };
      }
      if (version === taskVersion.current && pb.authStore.record?.id === user.id) setPersonalTaskDoneByComanda(map);
    } catch {
      if (version === taskVersion.current && pb.authStore.record?.id === user.id) setPersonalTaskDoneByComanda({});
    }
  }, [user, canHala]);

  useEffect(() => {
    if (!user?.id || !canHala) return;
    let cancelled = false;
    const controller = new AbortController();
    const actor = user.id;
    setLoading(true); setOrders([]); setTags([]); setMachines([]); setFallbackViews({}); setPersonalTaskDoneByComanda({}); setError('');
    const work = watchNotificationRefresh(async isCurrent => {
      try {
        const catalog = await pb.collection('global_tags').getFullList<HalaTag>({ expand: 'linked_operators', requestKey: null, signal: controller.signal });
        const record = pb.authStore.record || user;
        const owned = halaUserMachines(catalog, actor, record.assigned_machines);
        const people = catalog.filter(tag => tag.tip === 'persoana' && (Array.isArray(tag.user_associated) ? tag.user_associated.includes(actor) : tag.user_associated === actor));
        const clauses = [...people.flatMap(tag => [pb.filter('tags_persoane ~ {:value}', { value: tag.nume }), pb.filter('tags_persoane ~ {:value}', { value: tag.id })]), ...owned.flatMap(tag => [pb.filter('tags_utilaje ~ {:value}', { value: tag.nume }), pb.filter('tags_utilaje ~ {:value}', { value: tag.id }), pb.filter('planificare_resurse ~ {:value}', { value: tag.nume })])];
        const list = clauses.length ? await pb.collection('comenzi').getFullList({
          sort: '-created', fields: 'id,ibee_id,numar,client,titlu,termen_limita,status,tags_persoane,tags_utilaje,planificare_resurse,created',
          filter: 'status!="anulata" && status!="anulat" && status!="livrat" && status!="livrata" && status!="livrat_partial" && (' + clauses.join(' || ') + ')',
          requestKey: null, signal: controller.signal,
        }) : [];
        const mine = (list as ComandaCard[]).filter(order => !lucrareTeren(order.id) && !isLivratComandaStatus(order.status) && halaOrderIncluded(order, catalog, actor, record.assigned_machines));
        const fallback = !workflowsEnabled && mine.length ? await mapBatches(mine.map(order => order.id), 50, batch => halaOperationRequest<WorkflowView[]>({ action: 'read', orderIds: batch }, controller.signal), 2) : [];
        if (cancelled || !isCurrent() || pb.authStore.record?.id !== actor) return;
        setTags(catalog); setMachines(owned); setMyTag(people.map(tag => tag.nume).join(' · ') || null);
        setOrders(mine); setFallbackViews(Object.fromEntries(fallback.map(view => [view.target, view])));
        setError('');
      } catch (failure) { if (!cancelled && isCurrent()) setError((failure as Error).message || 'Proiectele nu au putut fi încărcate.'); }
      finally { if (!cancelled && isCurrent()) setLoading(false); }
    });
    reloadOrders.current = work.refresh;
    const stops: (() => void)[] = [];
    for (const collection of ['comenzi', 'global_tags', 'personal_tasks']) {
      void pb.collection(collection).subscribe('*', () => { if (collection === 'personal_tasks') void reloadPersonalTasks(); else work.changed(); }).then(stop => { if (cancelled) stop(); else stops.push(stop); }).catch(() => {});
    }
    void work.refresh();
    void reloadPersonalTasks();
    return () => { cancelled = true; work.stop(); controller.abort(); stops.forEach(stop => stop()); if (reloadOrders.current === work.refresh) reloadOrders.current = async () => {}; };
  }, [user, canHala, workflowsEnabled, reloadPersonalTasks]);

  const orderDone = React.useCallback((order: ComandaCard) => {
    const rows = halaDepartmentRows(order, machines, tags, viewMap?.[order.id]);
    return !!personalTaskDoneByComanda[order.id]?.done || rows.length > 0 && rows.every(row => row.status === 'finished');
  }, [machines, tags, viewMap, personalTaskDoneByComanda]);
  const activeOrders = useMemo(
    () =>
      orders
        .filter(
          (o) => !orderDone(o) && matchesSearch(o, searchQuery)
        )
        .sort((a, b) => sortByCreated(a, b, sortCreatedDir)),
    [orders, orderDone, searchQuery, sortCreatedDir]
  );
  const doneOrders = useMemo(
    () =>
      orders
        .filter(
          (o) => !!orderDone(o) && matchesSearch(o, searchQuery)
        )
        .sort((a, b) => sortByCreated(a, b, sortCreatedDir)),
    [orders, orderDone, searchQuery, sortCreatedDir]
  );
  const hasSearch = searchQuery.trim().length > 0;
  const totalMatches = activeOrders.length + doneOrders.length;

  const toggleComandaDone = async (cmd: ComandaCard, nextDone: boolean) => {
    if (!user?.id) return alert("Nu ești logat.");
    try {
      const uid = user.id;
      const list = await pb.collection("personal_tasks").getFullList<ProjectTask>({
        filter: `user="${uid}" && comanda="${cmd.id}"`,
        sort: "-created",
        requestKey: null,
      });

      if (!list.length) {
        const deadlineIso = cmd.termen_limita ? new Date(cmd.termen_limita).toISOString() : undefined;
        await pb.collection("personal_tasks").create({
          user: uid,
          titlu: cmd.titlu || "(fără titlu)",
          comanda: cmd.id,
          prioritate: "medie",
          done: nextDone,
          progress: nextDone ? 100 : 0,
          ...(deadlineIso ? { deadline: deadlineIso } : {}),
        });
      } else {
        const doneAtIso = nextDone ? new Date().toISOString() : null;
        for (const t of list) {
          try {
            await pb.collection("personal_tasks").update(t.id, {
              done: nextDone,
              done_at: doneAtIso,
              progress: nextDone ? 100 : 0,
            });
          } catch {
            await pb.collection("personal_tasks").update(t.id, {
              done: nextDone,
              progress: nextDone ? 100 : 0,
            });
          }
        }
      }

      await reloadPersonalTasks();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la actualizarea statusului.");
    }
  };

  if (permLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500 text-lg">
        Se încarcă...
      </div>
    );
  }
  if (!canHala) return null;

  return (
    <HalaShell guide="hallProjects" title="Proiectele mele" backHref="/hala" showHome wide>
      <div className="mb-4">
        <div className="flex gap-2 items-stretch">
          <div className="relative flex-1 min-w-0">
            <Search
              size={20}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="search" data-tour="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Caută IBEE, client, titlu..."
              className="w-full bg-white border border-slate-200 rounded-2xl pl-11 pr-11 py-3.5 text-base text-slate-800 placeholder:text-slate-400 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
              autoComplete="off"
              enterKeyHint="search"
            />
            {hasSearch && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                title="Șterge căutarea"
                aria-label="Șterge căutarea"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <button
            type="button"
            data-tour="sort" onClick={() =>
              setSortCreatedDir((d) => (d === "desc" ? "asc" : "desc"))
            }
            className="shrink-0 bg-white border border-slate-200 rounded-2xl px-3.5 shadow-sm flex flex-col items-center justify-center gap-0.5 text-slate-700 active:bg-slate-50 hover:border-indigo-300 min-w-[4.5rem]"
            title={
              sortCreatedDir === "desc"
                ? "Sortat: nou → vechi. Apasă pentru vechi → nou."
                : "Sortat: vechi → nou. Apasă pentru nou → vechi."
            }
            aria-label="Sortează după data introducerii"
          >
            {sortCreatedDir === "desc" ? (
              <ArrowDownWideNarrow size={22} className="text-indigo-600" />
            ) : (
              <ArrowUpWideNarrow size={22} className="text-indigo-600" />
            )}
            <span className="text-[11px] font-bold leading-tight text-center text-slate-600">
              {sortCreatedDir === "desc" ? "Nou→Vechi" : "Vechi→Nou"}
            </span>
          </button>
        </div>
        {myTag && (
          <p className="text-base text-slate-600 mt-3">
            Tag: <span className="font-bold text-slate-800">{myTag}</span>
            <span className="text-slate-400">
              {" "}
              ·{" "}
              {hasSearch
                ? `${totalMatches} din ${orders.length} comenzi`
                : `${orders.length} comenzi`}
            </span>
          </p>
        )}
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-500 text-lg">Se încarcă proiectele...</div>
      ) : error && orders.length === 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex gap-3 text-amber-900">
          <AlertCircle className="shrink-0 mt-0.5" size={24} />
          <p className="text-base font-medium">{error}</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-lg">
          Nu există comenzi asociate ție sau departamentelor tale.
        </div>
      ) : hasSearch && totalMatches === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-lg">
          Nicio comandă pentru „{searchQuery.trim()}”.
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-4 block mx-auto text-indigo-600 font-bold text-base"
          >
            Resetează căutarea
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <p data-tour="active" className="text-base text-slate-700 font-bold">În lucru</p>
              <span className="text-xs font-bold text-slate-500">{activeOrders.length}</span>
            </div>
            {activeOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500 text-sm">
                {hasSearch ? "Nicio comandă în lucru pentru căutare." : "Nu ai comenzi în lucru."}
              </div>
            ) : (
              <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {activeOrders.map((cmd) => {
            const deadline = cmd.termen_limita
              ? new Date(cmd.termen_limita).toLocaleDateString("ro-RO")
              : "—";
            const d = cmd.termen_limita ? new Date(cmd.termen_limita) : null;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (d) d.setHours(0, 0, 0, 0);
            const daysLeft = d
              ? Math.ceil((d.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
              : null;
            const deadlineCls =
              daysLeft === null
                ? "text-slate-600"
                : daysLeft < 0
                  ? "text-red-600"
                  : daysLeft <= 3
                    ? "text-amber-600"
                    : "text-slate-700";

            return (
              <div key={cmd.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 transition hover:border-indigo-300 hover:shadow-md">
                <Link data-tour="order" href={`/hala/proiecte/${cmd.id}`} className="block">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-base font-bold bg-slate-100 text-slate-800 px-2.5 py-1 rounded-lg">
                    #{cmd.ibee_id || cmd.numar || "—"}
                  </span>
                  <span className={`flex items-center gap-1.5 text-base font-bold ${deadlineCls}`}>
                    <Calendar size={18} />
                    {deadline}
                  </span>
                </div>
                <div className="text-xl font-bold text-slate-900 leading-snug">{cmd.client || "—"}</div>
                <div className="text-base text-slate-600 mt-1 leading-snug">{cmd.titlu || "—"}</div>
              </Link>
                <HalaDepartmentActions fallbackView={fallbackViews[cmd.id]} order={cmd} machines={machines} tags={tags} canEdit={canEdit} onSaved={action => { void reloadOrders.current(); if (action === 'start' && personalTaskDoneByComanda[cmd.id]?.done) void toggleComandaDone(cmd, false); }} />
              </div>
            );
                })}
              </div>
            )}
          </div>

          <details className="group/finished">
            <summary data-tour="finished" className="mb-3 flex cursor-pointer list-none items-center justify-between rounded-lg py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
              <span className="flex items-center gap-2 text-base font-bold text-slate-700"><span aria-hidden="true" className="text-xs transition-transform group-open/finished:rotate-90">▶</span>Terminate</span>
              <span className="text-xs font-bold text-slate-500">{doneOrders.length}</span>
            </summary>
            {doneOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500 text-sm">
                {hasSearch ? "Nicio comandă terminată pentru căutare." : "Nu ai comenzi terminate încă."}
              </div>
            ) : (
              <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {doneOrders.map((cmd) => {
                  const deadline = cmd.termen_limita
                    ? new Date(cmd.termen_limita).toLocaleDateString("ro-RO")
                    : "—";
                  return (
                    <div key={cmd.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                      <Link
                        href={`/hala/proiecte/${cmd.id}`}
                        className="block"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-mono text-base font-bold bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-lg flex items-center gap-2">
                            <span>#{cmd.ibee_id || cmd.numar || "—"}</span>
                            <span className="text-emerald-600 font-bold">✓</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-base font-bold text-slate-700">
                            <Calendar size={18} />
                            {deadline}
                          </span>
                        </div>
                        <div className="text-xl font-bold text-slate-900 leading-snug">{cmd.client || "—"}</div>
                        <div className="text-base text-slate-600 mt-1 leading-snug">{cmd.titlu || "—"}</div>
                      </Link>

                      <HalaDepartmentActions fallbackView={fallbackViews[cmd.id]} order={cmd} machines={machines} tags={tags} canEdit={canEdit} onSaved={action => { void reloadOrders.current(); if (action === 'start' && personalTaskDoneByComanda[cmd.id]?.done) void toggleComandaDone(cmd, false); }} />
                      {personalTaskDoneByComanda[cmd.id]?.done && <div className="mt-4">
                        <button
                          type="button"
                          data-tour="reopen" className="w-full bg-white border border-amber-200 text-amber-700 hover:bg-amber-50 font-bold py-2.5 rounded-xl flex items-center justify-center gap-2"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleComandaDone(cmd, false);
                          }}
                        >
                          <RotateCcw size={18} /> Redeschide
                        </button>
                      </div>}
                    </div>
                  );
                })}
              </div>
            )}
          </details>
        </div>
      )}
    </HalaShell>
  );
}
