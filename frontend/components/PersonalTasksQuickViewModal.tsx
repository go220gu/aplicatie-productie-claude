"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { OrderPreview } from "@/lib/calendarWeek";
import pb from "@/lib/pocketbase";
import { useAuth } from "@/context/AuthProvider";
import { useRouter } from "next/navigation";
import { useActivity } from "@/context/ActivityContext";
import { X, Play, PauseCircle, CheckSquare, Square } from "lucide-react";

type QuickTask = {
  id: string; titlu?: string; deadline?: string; progress?: number; prioritate?: string;
  done?: boolean; comanda?: string | OrderPreview | null;
};

const COLLECTION_TASKS = "personal_tasks";

const DONE_AT_LS_PREFIX = "personal_task_done_at_";

const PRIORITY_OPTIONS = [
  { value: "mica", label: "Mică", styles: "bg-slate-50 text-slate-700 border-slate-200" },
  { value: "medie", label: "Medie", styles: "bg-blue-50 text-blue-700 border-blue-100" },
  { value: "mare", label: "Mare", styles: "bg-rose-50 text-rose-700 border-rose-100" },
];

function getPriorityMeta(value?: string | null) {
  const v = value || "medie";
  return PRIORITY_OPTIONS.find((p) => p.value === v) || PRIORITY_OPTIONS[1];
}

function sanitizeFilterTerm(term: string) {
  return term.replaceAll('"', '\\"').trim();
}

function normalizeTaskProgress(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export default function PersonalTasksQuickViewModal() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const userId = user?.id as string | undefined;
  const { currentSession, startActivity, stopActivity } = useActivity();

  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<QuickTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [comenziMetaById, setComenziMetaById] = useState<Record<string, OrderPreview>>({});
  const [taskContextMenu, setTaskContextMenu] = useState<{ taskId: string; x: number; y: number } | null>(null);

  const version = React.useRef(0);
  const reloadTasks = React.useCallback(async () => {
    const current = ++version.current;
    if (!userId) return;
    setLoading(true);
    try {
      const res = await pb.collection(COLLECTION_TASKS).getFullList<QuickTask>({
        filter: `user="${userId}"`,
        sort: "-created",
        expand: "comanda",
        requestKey: null,
      });
      if (current === version.current) setTasks(res);
    } catch {
      if (current === version.current) setTasks([]);
    } finally {
      if (current === version.current) setLoading(false);
    }
  }, [userId]);

  const invalidateTasks = React.useCallback(() => { version.current++; }, []);
  useEffect(() => {
    const onOpen = () => {
      if (isLoading) return;
      if (!userId) return;
      if (open) void reloadTasks();
      else setOpen(true);
    };
    window.addEventListener("personal-task-quick-view", onOpen);
    return () => window.removeEventListener("personal-task-quick-view", onOpen);
  }, [isLoading, userId, open, reloadTasks]);

  useEffect(() => {
    if (!open || !userId) return;
    void reloadTasks();
    return invalidateTasks;
  }, [open, userId, reloadTasks, invalidateTasks]);

  // Rezolvă ID-urile de comenzi (dacă expand nu a întors obiectul complet)
  useEffect(() => {
    if (!open) return;
    const comandaIds = Array.from(
      new Set(
        (tasks || [])
          .map((t) => {
            const c = t?.comanda;
            if (!c) return null;
            if (typeof c === "string") return c;
            if (typeof c === "object" && c?.id) return c.id;
            return null;
          })
          .filter(Boolean)
      )
    ) as string[];

    if (!comandaIds.length) {
      setComenziMetaById({});
      return;
    }

    const filter = comandaIds.map((id) => `id="${sanitizeFilterTerm(id)}"`).join(" || ");

    let cancelled = false;
    pb.collection("comenzi")
      .getFullList<OrderPreview>({
        filter,
        fields: "id,client,titlu,termen_limita,ibee_id,numar",
        requestKey: null,
      })
      .then(items => {
        if (!cancelled) setComenziMetaById(Object.fromEntries(items.map(c => [c.id, c])));
      })
      .catch(() => { if (!cancelled) setComenziMetaById({}); });
    return () => { cancelled = true; };
  }, [open, tasks]);

  useEffect(() => {
    if (!open) return;
    const onRefresh = () => reloadTasks();
    window.addEventListener("personal-tasks-refresh", onRefresh);
    return () => window.removeEventListener("personal-tasks-refresh", onRefresh);
  }, [open, reloadTasks]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const title = useMemo(() => {
    const activeCount = (tasks || []).filter((t) => !t?.done).length;
    if (activeCount === 0) return "Taskuri personale";
    return `Taskuri personale (${activeCount})`;
  }, [tasks]);

  if (!open) return null;

  const resolveTaskComandaId = (task: QuickTask) => {
    const c = task?.comanda;
    if (!c) return null;
    if (typeof c === "string") return c;
    if (typeof c === "object" && c?.id) return c.id;
    return null;
  };

  const toggleTaskDone = async (taskId: string, currentDone: boolean) => {
    const nextDone = !currentDone;
    const doneAtIso = nextDone ? new Date().toISOString() : null;

    if (typeof window !== "undefined") {
      if (doneAtIso) window.localStorage.setItem(`${DONE_AT_LS_PREFIX}${taskId}`, doneAtIso);
      else window.localStorage.removeItem(`${DONE_AT_LS_PREFIX}${taskId}`);
    }

    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, done: nextDone, done_at: doneAtIso } : t))
    );
    try {
      await pb.collection(COLLECTION_TASKS).update(taskId, { done: nextDone });

      // Opțional: dacă există câmp în DB, încercăm și done_at.
      try {
        await pb.collection(COLLECTION_TASKS).update(taskId, { done_at: doneAtIso });
      } catch {}
    } catch {
      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
      alert("Eroare la actualizarea statusului (done).");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/50 flex items-start justify-center pt-[10vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="font-bold text-slate-800">{title}</div>
          <button onClick={() => setOpen(false)} className="text-slate-500 hover:text-red-600 font-bold px-2 py-1">
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="text-slate-500 text-sm">Se încarcă...</div>
          ) : (tasks || []).filter((t) => !t?.done).length === 0 ? (
            <div className="text-slate-500 text-sm italic">Nu ai task-uri.</div>
          ) : (
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {tasks
                .filter((t) => !t?.done)
                .map((t) => {
                const title = t.titlu || "(fără titlu)";
                const deadlineIso = t.deadline ? String(t.deadline) : null;
                const deadlineTxt = deadlineIso
                  ? new Date(deadlineIso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short" })
                  : "";

                const com = t.comanda;
                const comandaId =
                  typeof com === "string" ? com : com && typeof com === "object" ? com.id : null;
                const resolved =
                  com && typeof com === "object" ? com : comandaId ? comenziMetaById[comandaId] : null;
                const metaFromId = comandaId ? comenziMetaById[comandaId] : null;
                const comandaLabel = (() => {
                  if (!comandaId) return "Nelegat";
                  if (!resolved) return "Comandă (ID)";
                  const useMeta =
                    metaFromId && (metaFromId?.client || metaFromId?.titlu)
                      ? metaFromId
                      : resolved;
                  const client = useMeta?.client || "";
                  const titlu = useMeta?.titlu || "";
                  return [client, titlu].filter(Boolean).join(" · ") || "Comandă";
                })();

                const pr = getPriorityMeta(t.prioritate);
                return (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    className="w-full text-left p-3 rounded-md border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setTaskContextMenu({ taskId: t.id, x: e.clientX, y: e.clientY });
                    }}
                    onClick={() => {
                      setOpen(false);
                      router.push("/personal-tasks");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpen(false);
                        router.push("/personal-tasks");
                      }
                    }}
                    title="Deschide pagina taskuri"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{title}</div>
                        <div className="text-xs text-slate-500 mt-1 truncate">{comandaLabel}</div>
                        <div className="mt-2">
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-indigo-500 transition-all"
                              style={{ width: `${normalizeTaskProgress(t?.progress)}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1">
                            Progres: {normalizeTaskProgress(t?.progress)}%
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTaskDone(t.id, !!t.done);
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                          className="p-1 rounded hover:bg-slate-50"
                          title={t.done ? "Marchează ca neterminat" : "Marchează ca terminat"}
                        >
                          {t.done ? <CheckSquare size={14} className="text-green-600" /> : <Square size={14} className="text-slate-300" />}
                        </button>
                        {deadlineTxt ? (
                          <div className="text-[10px] font-bold px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                            {deadlineTxt}
                          </div>
                        ) : (
                          <div className="text-[10px] font-bold px-2 py-1 rounded-full bg-slate-50 text-slate-600 border border-slate-200">
                            Fără dată
                          </div>
                        )}
                        <div className={`text-[10px] font-bold px-2 py-1 rounded-full border ${pr.styles}`}>
                          {pr.label}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {taskContextMenu && tasks.some(task => task.id === taskContextMenu.taskId) && (
        <div
          className="fixed inset-0 z-[260] bg-black/20 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTaskContextMenu(null);
          }}
        >
          {(() => {
            const ctxTask = tasks.find((x) => x.id === taskContextMenu.taskId);
            if (!ctxTask) return null;
            const comandaId = resolveTaskComandaId(ctxTask);
            const canStop = !!currentSession;

            return (
              <div
                className="absolute z-[270] bg-white border border-slate-200 rounded-xl shadow-lg p-2 w-48 pointer-events-auto"
                style={{ left: taskContextMenu.x, top: taskContextMenu.y, transform: "translate(-50%, 0)" }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="text-[10px] text-slate-500 font-bold uppercase px-2 py-1">Start/Stop</div>
                <div className="space-y-2 px-2 pb-2">
                  <button
                    type="button"
                    disabled={!ctxTask?.id}
                    onClick={async () => {
                      if (!ctxTask?.id) return;
                      const taskLabel = ctxTask?.titlu || "(fără titlu)";
                      try {
                        await startActivity(comandaId, { label: taskLabel, taskId: ctxTask.id });
                      } catch {
                        alert("Eroare la pornirea activității pentru task.");
                      }
                      setTaskContextMenu(null);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="w-full bg-green-600 hover:bg-green-700 text-white px-2 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Pornește activitatea pe task"
                  >
                    <Play size={12} fill="currentColor" /> START
                  </button>

                  <button
                    type="button"
                    disabled={!canStop}
                    onClick={async () => {
                      try {
                        await stopActivity();
                      } catch {
                        alert("Eroare la oprirea activității.");
                      }
                      setTaskContextMenu(null);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-2 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Oprește activitatea"
                  >
                    <PauseCircle size={12} /> STOP
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

