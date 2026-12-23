"use client";

import React, { useEffect, useMemo, useState } from "react";
import pb from "@/lib/pocketbase";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import {
  buildPersonalTaskDisplayRows,
  fetchPersonalTaskTypologies,
  filterDisplayRowsByCollapsed,
  getTypologyIdFromTask,
  getTypologyMeta,
  PersonalTaskTypology,
} from "@/lib/personalTaskTypologies";

const COLLECTION_TASKS = "personal_tasks";

const PRIORITY_OPTIONS = [
  { value: "mica", label: "Mică", styles: "bg-slate-50 text-slate-700 border-slate-200" },
  { value: "medie", label: "Medie", styles: "bg-blue-50 text-blue-700 border-blue-100" },
  { value: "mare", label: "Mare", styles: "bg-rose-50 text-rose-700 border-rose-100" },
];

function getPriorityMeta(value?: string | null) {
  const v = value || "medie";
  return PRIORITY_OPTIONS.find((p) => p.value === v) || PRIORITY_OPTIONS[1];
}

type TaskPreview = {
  id: string; done?: boolean; deadline?: string; titlu?: string; prioritate?: string; progress?: number;
  typology?: string; comanda?: string | import("@/lib/calendarWeek").OrderPreview;
  expand?: { typology?: PersonalTaskTypology; comanda?: import("@/lib/calendarWeek").OrderPreview };
  done_at?: string; doneAt?: string; completed_at?: string; completedAt?: string; completedAtISO?: string; completion_date?: string;
};
function resolveComandaLabel(com: TaskPreview["comanda"]) {
  if (!com) return "Nelegat";
  if (typeof com === "string") return "Comandă (ID)";
  const client = com?.client || "";
  const titlu = com?.titlu || "";
  if (!client && !titlu) return "Comandă";
  return [client, titlu].filter(Boolean).join(" · ");
}

function normalizeTaskProgress(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export default function ColleagueTasksPreviewModal(props: { userId: string; userName?: string; onClose: () => void }) {
  return <ColleagueTasks key={props.userId} {...props} />;
}

function ColleagueTasks({
  userId,
  userName,
  onClose,
}: {
  userId: string;
  userName?: string;
  onClose: () => void;
}) {
  const [tasks, setTasks] = useState<TaskPreview[]>([]);
  const [typologies, setTypologies] = useState<PersonalTaskTypology[]>([]);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(Boolean(userId));

  useEffect(() => {
    if (!userId) return;
    pb.collection(COLLECTION_TASKS)
      .getFullList<TaskPreview>({
        filter: `user="${userId}"`,
        sort: "-created",
        expand: "comanda,typology",
        requestKey: null,
      })
      .then(setTasks)
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));

    fetchPersonalTaskTypologies(userId)
      .then(setTypologies)
      .catch(() => setTypologies([]));
  }, [userId]);

  const title = useMemo(() => {
    return `Taskuri: ${userName || userId}`;
  }, [userName, userId]);

  const getTaskDoneIso = (t: TaskPreview) => {
    const direct =
      t?.done_at ||
      t?.doneAt ||
      t?.completed_at ||
      t?.completedAt ||
      t?.completion_date ||
      t?.completedAtISO ||
      null;
    if (!direct) return null;
    return String(direct);
  };

  const visibleTasks = useMemo(() => (tasks || []).filter((t) => !t?.done), [tasks]);

  const displayRows = useMemo(
    () => buildPersonalTaskDisplayRows(visibleTasks, typologies, "all", getTaskDoneIso),
    [visibleTasks, typologies]
  );

  const visibleRows = useMemo(
    () => filterDisplayRowsByCollapsed(displayRows, collapsedSections),
    [displayRows, collapsedSections]
  );

  const toggleSection = (sectionKey: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionKey)) next.delete(sectionKey);
      else next.add(sectionKey);
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[210] bg-black/50 backdrop-blur-[1px] flex items-start justify-center pt-[8vh] px-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="font-bold text-slate-800">{title}</div>
          <button onClick={onClose} className="text-slate-500 hover:text-red-600 font-bold px-2 py-1">
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="text-slate-500 text-sm">Se încarcă...</div>
          ) : visibleTasks.length === 0 ? (
            <div className="text-slate-500 text-sm italic">Nu are task-uri.</div>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {visibleRows.map((row, idx) => {
                if (row.kind === "active_section") {
                  return (
                    <div key={`active-${idx}`} className="text-[11px] text-slate-500 font-bold uppercase tracking-wide px-1 pt-1">
                      În lucru ({row.count})
                    </div>
                  );
                }
                if (row.kind === "typology_section") {
                  const dotColor = row.typology?.color || "#94a3b8";
                  const isCollapsed = collapsedSections.has(row.sectionKey);
                  return (
                    <button
                      key={`ty-${row.sectionKey}-${idx}`}
                      type="button"
                      onClick={() => toggleSection(row.sectionKey)}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg border border-slate-200/80 hover:bg-slate-50 text-left transition"
                      title={isCollapsed ? "Deschide tipologia" : "Restrânge tipologia"}
                    >
                      {isCollapsed ? (
                        <ChevronRight size={14} className="text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown size={14} className="text-slate-400 shrink-0" />
                      )}
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                      <span className="text-[11px] text-slate-600 font-bold uppercase tracking-wide flex-1 truncate">
                        {row.label}
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold shrink-0">{row.count}</span>
                    </button>
                  );
                }
                if (row.kind !== "task") return null;
                const t = row.task;
                const taskTitle = t?.titlu || "(fără titlu)";
                const deadlineIso = t?.deadline ? String(t.deadline) : null;
                const deadlineTxt = deadlineIso
                  ? new Date(deadlineIso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short" })
                  : "";
                const pr = getPriorityMeta(t?.prioritate);
                const typologyMeta =
                  getTypologyMeta(getTypologyIdFromTask(t), typologies) ||
                  (t?.expand?.typology && typeof t.expand.typology === "object" ? t.expand.typology : null);
                return (
                  <div
                    key={t.id}
                    className={`p-3 rounded-xl border border-slate-200 hover:bg-slate-50 transition flex items-start justify-between gap-3 ${
                      t?.done ? "opacity-70" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{taskTitle}</div>
                      <div className="text-xs text-slate-500 mt-1 truncate">{resolveComandaLabel(t.expand?.comanda ?? t.comanda)}</div>
                      {typologyMeta && (
                        <div className="mt-1">
                          <span
                            className="text-[10px] font-bold px-2 py-1 rounded-full border"
                            style={{
                              backgroundColor: `${typologyMeta.color || "#6366f1"}18`,
                              borderColor: `${typologyMeta.color || "#6366f1"}55`,
                              color: typologyMeta.color || "#4f46e5",
                            }}
                          >
                            {typologyMeta.name}
                          </span>
                        </div>
                      )}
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
                      {deadlineTxt && (
                        <div className="text-[11px] text-slate-500 mt-1">{deadlineTxt}</div>
                      )}
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <div className={`text-[10px] font-bold px-2 py-1 rounded-full border ${pr.styles}`}>
                        {pr.label}
                      </div>
                      {t?.done && (
                        <div className="text-[10px] font-bold px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-100">
                          Done
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

