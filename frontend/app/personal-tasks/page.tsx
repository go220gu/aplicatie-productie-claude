"use client";

import { EscapeInchide } from '@/hooks/useEscape';
import { filtruCautare } from '@/lib/cautare';
import GhidPagina from '@/components/GhidPagina';
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import pb from "@/lib/pocketbase";
import Sidebar from "@/components/Sidebar";
import PersonalTaskFiles from "@/components/PersonalTaskFiles";
import PersonalTaskTypologyPanel, { TypologyFilter } from "@/components/PersonalTaskTypologyPanel";
import {
  buildPersonalTaskDisplayRows,
  collectTypologySectionKeys,
  doneParentSectionKey,
  fetchPersonalTaskTypologies,
  filterDisplayRowsByCollapsed,
  getTypologyIdFromTask,
  getTypologyMeta,
  PersonalTaskTypology,
} from "@/lib/personalTaskTypologies";
import { useAuth } from "@/context/AuthProvider";
import { useUiCustomization } from "@/context/UiCustomizationProvider";
import { shortcutLabel } from "@/lib/uiCustomization";
import { useActivity } from "@/context/ActivityContext";
import {
  Search,
  Link as LinkIcon,
  ExternalLink,
  Trash2,
  Save,
  Play,
  PauseCircle,
  FileDown,
  CheckSquare,
  Square,
  GripVertical,
  Palette,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import jsPDF from "@/lib/limba/jspdf";
import autoTable from "@/lib/limba/autotable";
import { appendReferintaUploadFields, getReferintaDisplayName } from "@/lib/referinteVizualeFiles";

import type { OrderPreview } from "@/lib/calendarWeek";

type PersonalTask = {
  id: string; titlu?: string; detalii?: string; done?: boolean; progress?: number;
  deadline?: string | null; prioritate?: string; task_color?: string | null; typology?: string | null;
  comanda?: string | OrderPreview | null;
  expand?: { comanda?: OrderPreview; typology?: PersonalTaskTypology | null };
  created?: string; modified?: string; updated?: string; done_at?: string | null; doneAt?: string;
  completed_at?: string; completedAt?: string; completion_date?: string; completedAtISO?: string;
};

const COLLECTION_TASKS = "personal_tasks";
const COLLECTION_TASK_FILES = "personal_task_files";
const COLLECTION_COMANDA_SIMULARI = "comenzi_simulari";

const DONE_AT_LS_PREFIX = "personal_task_done_at_";
const TASK_COLOR_LS_PREFIX = "personal_task_color_";
const TYPOLOGY_COLLAPSE_LS_KEY = "personal_task_typology_collapsed_v1";

function loadCollapsedTypologySections(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(TYPOLOGY_COLLAPSE_LS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveCollapsedTypologySections(set: Set<string>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TYPOLOGY_COLLAPSE_LS_KEY, JSON.stringify([...set]));
}

const PRIORITY_OPTIONS = [
  { value: "mica", label: "Mică", styles: "bg-slate-50 text-slate-700 border-slate-200" },
  { value: "medie", label: "Medie", styles: "bg-blue-50 text-blue-700 border-blue-100" },
  { value: "mare", label: "Mare", styles: "bg-rose-50 text-rose-700 border-rose-100" },
];

const TASK_COLOR_OPTIONS = [
  { value: "green_1", label: "Verde 1", bgClass: "bg-green-50", borderClass: "border-green-200", rgb: [220, 252, 231] as [number, number, number] },
  { value: "green_2", label: "Verde 2", bgClass: "bg-emerald-100", borderClass: "border-emerald-300", rgb: [209, 250, 229] as [number, number, number] },
  { value: "yellow_1", label: "Galben 1", bgClass: "bg-yellow-50", borderClass: "border-yellow-200", rgb: [254, 249, 195] as [number, number, number] },
  { value: "yellow_2", label: "Galben 2", bgClass: "bg-amber-100", borderClass: "border-amber-300", rgb: [254, 243, 199] as [number, number, number] },
  { value: "red_1", label: "Roșu 1", bgClass: "bg-rose-50", borderClass: "border-rose-200", rgb: [255, 228, 230] as [number, number, number] },
  { value: "red_2", label: "Roșu 2", bgClass: "bg-red-100", borderClass: "border-red-300", rgb: [254, 226, 226] as [number, number, number] },
];

function getPriorityMeta(value?: string | null) {
  const v = value || "medie";
  return PRIORITY_OPTIONS.find((p) => p.value === v) || PRIORITY_OPTIONS[1];
}

function getTaskColorMeta(value?: string | null) {
  if (!value) return null;
  return TASK_COLOR_OPTIONS.find((c) => c.value === value) || null;
}

function normalizeTaskProgress(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function toAsciiPdfText(value: unknown): string {
  const text = String(value ?? "");
  // jsPDF default font nu randareaza sigur diacritice; normalizam la ASCII.
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ");
}

const isoToInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const inputToIso = (input?: string | null) => {
  if (!input) return null;
  const d = new Date(input + "T23:59:00");
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
};

function sanitizeFilterTerm(term: string) {
  // PocketBase filter e construit cu string; facem o igienizare minimă ca să nu spargem expresia.
  return term.replaceAll('"', '\\"').trim();
}

async function syncTaskFilesToCommand(taskId: string, comandaId: string) {
  const files = await pb.collection(COLLECTION_TASK_FILES).getFullList({
    filter: `task="${taskId}"`,
    sort: "created",
    requestKey: null,
  }).catch(() => []);

  const createdIds: string[] = [];
  for (const f of files) {
    if (!f?.imagine) continue;
    const url = pb.files.getUrl(f, f.imagine);
    const resp = await fetch(url, {
      headers: pb.authStore.token ? { Authorization: pb.authStore.token } : undefined,
    }).catch(() => null);
    if (!resp) continue;
    const blob = await resp.blob();
    const originalName = getReferintaDisplayName(f.id, f.imagine, f.nume_original);
    const file = new File([blob], originalName, { type: blob.type || "application/octet-stream" });

    const formData = new FormData();
    formData.append("comanda", comandaId);
    appendReferintaUploadFields(formData, file);
    const rec = await pb.collection(COLLECTION_COMANDA_SIMULARI).create(formData);
    createdIds.push(rec.id);
  }

  if (createdIds.length === 0) return;

  // Preluăm referințele existente și pre-pend-uim noile id-uri (fără să atingem obiectele/separatoarele).
  const com = await pb.collection("comenzi").getOne(comandaId, { fields: "referinte_ordine", requestKey: null }).catch(() => null);
  const existing = com?.referinte_ordine || [];
  await pb.collection("comenzi").update(comandaId, {
    referinte_ordine: [...createdIds, ...(Array.isArray(existing) ? existing : [])],
  });
}

function LinkCommandModal({
  taskId,
  onClose,
  onLinked,
}: {
  taskId: string;
  onClose: () => void;
  onLinked: (comandaId: string) => void | Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<OrderPreview[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [hoverTip, setHoverTip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    tip: Omit<OrderPreview, "id"> | null;
  }>({ visible: false, x: 0, y: 0, tip: null });

  const hoverCacheRef = useRef<Record<string, OrderPreview>>({});

  const ensureHoverTipData = async (comandaId: string) => {
    if (hoverCacheRef.current[comandaId]) return hoverCacheRef.current[comandaId];
    const rec = await pb.collection("comenzi").getOne<OrderPreview>(comandaId, {
      fields: "id,titlu,client,descriere,elemente_oferta",
      requestKey: null,
    });
    hoverCacheRef.current[comandaId] = rec;
    return rec;
  };

  const search = async (term: string) => {
    const t = term.trim();
    if (!t) {
      setResults([]);
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const res = await pb.collection("comenzi").getList<OrderPreview>(1, 12, {
        filter: `status != "anulata" && status != "cerere" && ${filtruCautare(pb, t, ['client', 'titlu', 'ibee_id', 'numar'], '?~')}`,
        sort: "-updated",
        fields: "id,titlu,client,ibee_id,numar",
        requestKey: null,
      });
      setResults(res.items || []);
    } catch (e) {
      setErr((e instanceof Error && e.message) || "Eroare căutare comenzi.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => search(q), 180);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const link = async (comandaId: string) => {
    try {
      await pb.collection(COLLECTION_TASKS).update(taskId, { comanda: comandaId });
      await syncTaskFilesToCommand(taskId, comandaId);
      await onLinked(comandaId);
      onClose();
    } catch (e) {
      console.error(e);
      alert((e instanceof Error && e.message) || "Eroare la legare/sync.");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[120] flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Editează taskul" className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <EscapeInchide inchide={onClose}/>
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LinkIcon size={18} className="text-indigo-600" />
            <div className="font-bold text-slate-800">Leagă task de comandă</div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-red-600 font-bold px-2 py-1">✕</button>
        </div>
        <div className="p-4 space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Caută după client / titlu / ibee..."
              className="w-full border border-slate-200 rounded-lg px-9 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          {err && <div className="text-sm text-red-600">{err}</div>}
          {loading && <div className="text-sm text-slate-500">Se caută...</div>}
          {results.length === 0 && !loading && !!q.trim() && (
            <div className="text-sm text-slate-500 italic">Nu am găsit rezultate.</div>
          )}

          <div className="max-h-[45vh] overflow-y-auto space-y-2">
            {results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => link(r.id)}
                onMouseLeave={() => setHoverTip((p) => ({ ...p, visible: false }))}
                onMouseEnter={async (e) => {
                  if (!e.ctrlKey) return;
                  try {
                    const tipRec = await ensureHoverTipData(r.id);
                    setHoverTip({
                      visible: true,
                      x: e.clientX,
                      y: e.clientY,
                      tip: {
                        elemente_oferta: tipRec?.elemente_oferta || [],
                        descriere: tipRec?.descriere || "",
                        titlu: tipRec?.titlu,
                      },
                    });
                  } catch {
                    // ignore tooltip errors
                  }
                }}
                className="w-full text-left p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition"
              >
                <div className="font-bold text-slate-800 truncate">{r.titlu || "(fără titlu)"}</div>
                <div className="text-xs text-slate-500 truncate">
                  {r.client || ""} {r.ibee_id ? `#${r.ibee_id}` : ""}
                </div>
              </button>
            ))}
          </div>

          {hoverTip.visible && hoverTip.tip && (
            <div
              className="fixed z-[160] bg-white border border-slate-200 rounded-xl shadow-xl p-3 max-w-[460px]"
              style={{ left: hoverTip.x, top: hoverTip.y, transform: "translate(0%, 10%)" }}
              onMouseLeave={() => setHoverTip((p) => ({ ...p, visible: false }))}
            >
              <div className="font-bold text-slate-800 text-sm truncate">{hoverTip.tip.titlu || "Comandă"}</div>
              <div className="mt-2">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Articole</div>
                <div className="max-h-28 overflow-y-auto mt-1 space-y-1">
                  {(hoverTip.tip.elemente_oferta || []).slice(0, 12).map((l, idx: number) => (
                    <div key={idx} className="text-[11px] text-slate-700">
                      <span className="font-bold">{l?.denumire || l?.articol || "—"}</span>{" "}
                      <span className="text-slate-500">
                        ({l?.cantitate ?? ""} {l?.um || ""})
                      </span>
                      {l?.descriere ? <div className="text-[10px] text-slate-500 mt-0.5">{l.descriere}</div> : null}
                    </div>
                  ))}
                  {(hoverTip.tip.elemente_oferta || []).length > 12 && (
                    <div className="text-[10px] text-slate-400 italic">... (afișate primele 12)</div>
                  )}
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Detalii</div>
                <div className="mt-1 text-[11px] text-slate-700 whitespace-pre-wrap max-h-24 overflow-y-auto">
                  {hoverTip.tip.descriere || "—"}
                </div>
              </div>
            </div>
          )}
          <div className="text-[11px] text-slate-400">
            La legare facem și sync fișiere task → referințe comanda (comenzi_simulari).
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PersonalTasksPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();
  const { preferences } = useUiCustomization();
  const userId = user?.id as string | undefined;

  const [tasks, setTasks] = useState<PersonalTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);

  const [doneAtById, setDoneAtById] = useState<Record<string, string | null>>({});

  const activeTasks = useMemo(() => (tasks || []).filter((t) => !t?.done), [tasks]);

  const getTaskDoneIso = useCallback((t: PersonalTask) => {
    const direct =
      t?.done_at ||
      t?.doneAt ||
      t?.completed_at ||
      t?.completedAt ||
      t?.completion_date ||
      t?.completedAtISO ||
      null;
    if (direct) return String(direct);
    return doneAtById?.[t?.id] || null;
  }, [doneAtById]);

  const doneTasks = useMemo(() => {
    const list = (tasks || []).filter((t) => !!t?.done);
    const withIdx = list.map((t: PersonalTask, idx: number) => ({ t, idx }));
    const getTime = (x: PersonalTask) => {
      const iso = getTaskDoneIso(x);
      const ms = iso ? new Date(iso).getTime() : NaN;
      return Number.isFinite(ms) ? ms : 0;
    };
    withIdx.sort((a, b) => {
      const tb = getTime(b.t);
      const ta = getTime(a.t);
      if (tb !== ta) return tb - ta;
      // Stable-ish tie-breaker keeps previous order
      return a.idx - b.idx;
    });
    return withIdx.map((x) => x.t);
  }, [tasks, getTaskDoneIso]);

  const orderedTasks = useMemo(() => [...activeTasks, ...doneTasks], [activeTasks, doneTasks]);

  const reloadTypologies = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await fetchPersonalTaskTypologies(userId);
      setTypologies(list);
    } catch {
      setTypologies([]);
    }
  }, [userId]);

  const [comenziMetaById, setComenziMetaById] = useState<Record<string, OrderPreview>>({});

  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const expandedTask = useMemo(() => tasks.find((t) => t.id === expandedTaskId) || null, [tasks, expandedTaskId]);

  const [detailsDraft, setDetailsDraft] = useState<string>("");
  const [titleDraft, setTitleDraft] = useState<string>("");
  const [deadlineDraft, setDeadlineDraft] = useState<string>("");
  const [priorityDraft, setPriorityDraft] = useState<string>("medie");
  const [taskColorDraft, setTaskColorDraft] = useState<string>("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [typologyDropHighlight, setTypologyDropHighlight] = useState<string | null>(null);
  const [collapsedTypologySections, setCollapsedTypologySections] = useState<Set<string>>(() => new Set());
  const [movingTypologyTaskId, setMovingTypologyTaskId] = useState<string | null>(null);

  const [showFiles, setShowFiles] = useState(true);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedColorFilter, setSelectedColorFilter] = useState<string>("all");
  const [selectedTypologyFilter, setSelectedTypologyFilter] = useState<TypologyFilter>("all");
  const [typologies, setTypologies] = useState<PersonalTaskTypology[]>([]);
  const [typologyDraft, setTypologyDraft] = useState<string>("");
  const [localTaskColors, setLocalTaskColors] = useState<Record<string, string>>({});
  const linkTaskIdFromQuery = searchParams.get("linkTask");
  const startAfterLinkParam = searchParams.get("startAfterLink");
  const [exportingPdf, setExportingPdf] = useState(false);

  const { currentSession, startActivity, stopActivity } = useActivity();
  const [taskContextMenu, setTaskContextMenu] = useState<{ taskId: string; x: number; y: number } | null>(null);

  const startAfterLinkRef = useRef<{ enabled: boolean; label: string | null }>({ enabled: false, label: null });
  const skipTypologyHeaderClickRef = useRef(false);

  const resolveTaskComandaId = (task?: PersonalTask) => {
    const c = task?.comanda;
    if (!c) return null;
    if (typeof c === "string") return c;
    if (typeof c === "object" && c?.id) return c.id;
    return null;
  };

  const getEffectiveTaskColor = useCallback(
    (task: PersonalTask) => {
      if (!task?.id) return "";
      return task?.task_color || localTaskColors[task.id] || "";
    },
    [localTaskColors]
  );

  const colorFilteredTasks = useMemo(() => {
    if (selectedColorFilter === "all") return orderedTasks;
    return orderedTasks.filter((t) => getEffectiveTaskColor(t) === selectedColorFilter);
  }, [orderedTasks, selectedColorFilter, getEffectiveTaskColor]);

  const displayRows = useMemo(
    () => buildPersonalTaskDisplayRows(colorFilteredTasks, typologies, selectedTypologyFilter, getTaskDoneIso),
    [colorFilteredTasks, typologies, selectedTypologyFilter, getTaskDoneIso]
  );

  const visibleDisplayRows = useMemo(
    () => filterDisplayRowsByCollapsed(displayRows, collapsedTypologySections),
    [displayRows, collapsedTypologySections]
  );

  const hasRenderableRows = useMemo(() => visibleDisplayRows.length > 0, [visibleDisplayRows]);

  useEffect(() => {
    setCollapsedTypologySections(loadCollapsedTypologySections());
  }, []);

  const toggleTypologySectionCollapsed = useCallback((sectionKey: string) => {
    setCollapsedTypologySections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionKey)) next.delete(sectionKey);
      else next.add(sectionKey);
      saveCollapsedTypologySections(next);
      return next;
    });
  }, []);

  const collapseAllTypologySections = useCallback(() => {
    const keys = collectTypologySectionKeys(displayRows);
    if (!keys.length) return;
    const next = new Set(keys);
    setCollapsedTypologySections(next);
    saveCollapsedTypologySections(next);
  }, [displayRows]);

  const expandAllTypologySections = useCallback(() => {
    const next = new Set<string>([doneParentSectionKey()]);
    setCollapsedTypologySections(next);
    saveCollapsedTypologySections(next);
  }, []);

  const moveTaskToTypology = useCallback(
    async (taskId: string, typologyId: string | null) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const current = getTypologyIdFromTask(task);
      if ((current || null) === (typologyId || null)) return;

      setMovingTypologyTaskId(taskId);

      try {
        await pb.collection(COLLECTION_TASKS).update(taskId, { typology: typologyId });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  typology: typologyId,
                  expand: {
                    ...(t.expand || {}),
                    typology: typologyId ? getTypologyMeta(typologyId, typologies) : null,
                  },
                }
              : t
          )
        );
        if (expandedTaskId === taskId) setTypologyDraft(typologyId || "");
      } catch (e) {
        console.error(e);
        alert((e instanceof Error && e.message) || "Eroare la mutarea taskului.");
      } finally {
        setMovingTypologyTaskId(null);
        setDraggingTaskId(null);
        setTypologyDropHighlight(null);
      }
    },
    [tasks, typologies, expandedTaskId]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!tasks?.length) return;
    const map: Record<string, string> = {};
    for (const t of tasks) {
      if (t?.task_color) {
        map[t.id] = t.task_color;
        window.localStorage.setItem(`${TASK_COLOR_LS_PREFIX}${t.id}`, t.task_color);
      } else {
        const stored = window.localStorage.getItem(`${TASK_COLOR_LS_PREFIX}${t.id}`) || "";
        if (stored) map[t.id] = stored;
      }
    }
    setLocalTaskColors((prev) => ({ ...prev, ...map }));
  }, [tasks]);

  useEffect(() => {
    if (isLoading) return;
    if (!userId) return;

    setLoadingTasks(true);
    pb.collection(COLLECTION_TASKS)
      .getFullList<PersonalTask>({
        filter: `user="${userId}"`,
        sort: "-created",
        expand: "comanda,typology",
        requestKey: null,
      })
      .then(setTasks)
      .catch(() => setTasks([]))
      .finally(() => setLoadingTasks(false));

    reloadTypologies();

    let unsub: (() => void) | null = null;
    pb.collection(COLLECTION_TASKS)
      .subscribe("*", (e) => {
        const recUser = e?.record?.user;
        if (recUser === userId || recUser?.id === userId) {
          pb.collection(COLLECTION_TASKS)
            .getFullList<PersonalTask>({ filter: `user="${userId}"`, sort: "-created", expand: "comanda,typology", requestKey: null })
            .then(setTasks)
            .catch(() => {});
        }
      })
      .then((u) => {
        unsub = u;
      })
      .catch(() => {});

    return () => unsub?.();
  }, [isLoading, userId, reloadTypologies]);

  // Populăm local "doneAt" (dacă nu există câmp în DB) ca să putem grupa "Completate" pe zile.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!tasks?.length) {
      setDoneAtById({});
      return;
    }
    const map: Record<string, string | null> = {};
    for (const t of tasks) {
      if (!t?.done) continue;
      const stored = window.localStorage.getItem(`${DONE_AT_LS_PREFIX}${t.id}`);
      if (stored) {
        map[t.id] = stored;
        continue;
      }
      const fallback = t?.done_at || t?.doneAt || t?.completed_at || t?.completedAt || t?.updated || t?.modified || t?.created || null;
      map[t.id] = fallback ? String(fallback) : null;
    }
    setDoneAtById(map);
  }, [tasks]);

  // Refresh automat când se creează task nou din modal global.
  useEffect(() => {
    if (isLoading) return;
    if (!userId) return;

    const reloadTasks = async () => {
      setLoadingTasks(true);
      try {
        const res = await pb.collection(COLLECTION_TASKS).getFullList<PersonalTask>({
          filter: `user="${userId}"`,
          sort: "-created",
          expand: "comanda,typology",
          requestKey: null,
        });
        setTasks(res);
      } catch {
        setTasks([]);
      } finally {
        setLoadingTasks(false);
      }
    };

    const onRefresh = () => {
      // Nu blocăm UI-ul; dacă se suprapun refresh-urile, ultima finalizare va câștiga.
      reloadTasks();
    };

    window.addEventListener("personal-tasks-refresh", onRefresh);
    return () => window.removeEventListener("personal-tasks-refresh", onRefresh);
  }, [isLoading, userId]);

  // Rezolvă ID-urile de comenzi (dacă expand nu a întors obiectul complet)
  useEffect(() => {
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
    pb.collection("comenzi")
      .getFullList<OrderPreview>({
        filter,
        fields: "id,client,titlu,termen_limita",
        requestKey: null,
      })
      .then((items) => {
        const map: Record<string, OrderPreview> = {};
        items.forEach((c) => {
          if (c?.id) map[c.id] = c;
        });
        setComenziMetaById(map);
      })
      .catch(() => setComenziMetaById({}));
  }, [tasks]);

  // Dacă veniți aici cu ?linkTask=<id>, deschidem automat modalul de legare.
  useEffect(() => {
    if (!linkTaskIdFromQuery) return;
    const found = tasks.find((t) => t?.id === linkTaskIdFromQuery);
    if (!found) return;
    const shouldStartAfterLink = startAfterLinkParam === "1";
    if (shouldStartAfterLink) {
      startAfterLinkRef.current = { enabled: true, label: found.titlu || "(fără titlu)" };
    } else {
      startAfterLinkRef.current = { enabled: false, label: null };
    }
    setExpandedTaskId(linkTaskIdFromQuery);
    setShowLinkModal(true);
    // Scoatem parametrul din URL ca să nu reapăra la refresh.
    router.replace("/personal-tasks");
  }, [linkTaskIdFromQuery, startAfterLinkParam, tasks, router]);

  useEffect(() => {
    if (!expandedTask) return;
    setTitleDraft(expandedTask.titlu || "");
    setDetailsDraft(expandedTask.detalii || "");
    setDeadlineDraft(isoToInput(expandedTask.deadline));
    setPriorityDraft(expandedTask.prioritate || "medie");
    setTaskColorDraft(expandedTask.task_color || "");
    setTypologyDraft(getTypologyIdFromTask(expandedTask) || "");
    setShowFiles(true);
  }, [expandedTaskId]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveDetails = async () => {
    if (!expandedTask) return;
    setSavingDetails(true);
    try {
      await pb.collection(COLLECTION_TASKS).update(expandedTask.id, {
        titlu: titleDraft.trim() || expandedTask.titlu,
        detalii: detailsDraft,
        deadline: inputToIso(deadlineDraft),
        prioritate: priorityDraft,
        task_color: taskColorDraft || null,
        typology: typologyDraft || null,
      });
      if (typeof window !== "undefined") {
        if (taskColorDraft) window.localStorage.setItem(`${TASK_COLOR_LS_PREFIX}${expandedTask.id}`, taskColorDraft);
        else window.localStorage.removeItem(`${TASK_COLOR_LS_PREFIX}${expandedTask.id}`);
      }
      setLocalTaskColors((prev) => ({ ...prev, [expandedTask.id]: taskColorDraft || "" }));
      // Optimistic update
      setTasks((prev) =>
        prev.map((t) =>
          t.id === expandedTask.id
            ? {
                ...t,
                titlu: titleDraft.trim() || expandedTask.titlu,
                detalii: detailsDraft,
                deadline: inputToIso(deadlineDraft),
                prioritate: priorityDraft,
                task_color: taskColorDraft || null,
                typology: typologyDraft || null,
              }
            : t
        )
      );
    } catch (e) {
      console.error(e);
      alert("Eroare la salvare detalii.");
    } finally {
      setSavingDetails(false);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!confirm("Ștergi acest task?")) return;
    try {
      await pb.collection(COLLECTION_TASKS).delete(taskId);
      if (expandedTaskId === taskId) setExpandedTaskId(null);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (e) {
      console.error(e);
      alert("Eroare la ștergere.");
    }
  };

  const toggleTaskDone = async (taskId: string, currentDone: boolean) => {
    try {
      const nextDone = !currentDone;
      const doneAtIso = nextDone ? new Date().toISOString() : null;

      if (typeof window !== "undefined") {
        if (doneAtIso) window.localStorage.setItem(`${DONE_AT_LS_PREFIX}${taskId}`, doneAtIso);
        else window.localStorage.removeItem(`${DONE_AT_LS_PREFIX}${taskId}`);
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                done: nextDone,
                done_at: doneAtIso,
              }
            : t
        )
      );
      await pb.collection(COLLECTION_TASKS).update(taskId, { done: nextDone });

      // Opțional: dacă există câmp în DB, încercăm să-l setăm.
      try {
        await pb.collection(COLLECTION_TASKS).update(taskId, { done_at: doneAtIso });
      } catch {}
    } catch (e) {
      console.error(e);
      alert("Eroare la actualizarea statusului (done).");
      // Reîncercăm să readucem starea din backend prin refresh rapid.
      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
    }
  };

  const updateTaskProgress = async (taskId: string, nextProgress: number) => {
    const normalized = normalizeTaskProgress(nextProgress);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, progress: normalized } : t)));
    try {
      await pb.collection(COLLECTION_TASKS).update(taskId, { progress: normalized });
    } catch (e) {
      console.error(e);
      alert("Eroare la salvarea progresului task-ului.");
      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
    }
  };

  const cycleTaskColor = async (task: PersonalTask) => {
    const current = getEffectiveTaskColor(task);
    const colorCycle = [...TASK_COLOR_OPTIONS.map((c) => c.value), ""];
    const idx = colorCycle.findIndex((c) => c === current);
    const nextValue = colorCycle[(idx + 1 + colorCycle.length) % colorCycle.length];

    if (typeof window !== "undefined") {
      if (nextValue) window.localStorage.setItem(`${TASK_COLOR_LS_PREFIX}${task.id}`, nextValue);
      else window.localStorage.removeItem(`${TASK_COLOR_LS_PREFIX}${task.id}`);
    }
    setLocalTaskColors((prev) => ({ ...prev, [task.id]: nextValue }));
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, task_color: nextValue || null } : t)));
    try {
      await pb.collection(COLLECTION_TASKS).update(task.id, { task_color: nextValue || null });
    } catch (e) {
      console.error(e);
      alert("Eroare la setarea culorii task-ului.");
      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
    }
  };

  const exportTasksPdf = async () => {
    if (!userId) return;
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      // Pentru headerele fără diacritice, evităm texte cu caractere diacritice.
      doc.setFont("helvetica");
      doc.setFontSize(14);
      doc.text("Taskuri personale", 14, 12);

      const headerY = 18;
      doc.setFontSize(9);
      doc.text(`Data exportului: ${toAsciiPdfText(new Date().toLocaleString("ro-RO"))}`, 14, headerY);

      const exportTasks = (() => {
        const base = colorFilteredTasks;
        const onlyActive = base.filter((t) => !t?.done);
        if (selectedTypologyFilter === "all") return onlyActive;
        if (selectedTypologyFilter === "none") return onlyActive.filter((t) => !getTypologyIdFromTask(t));
        return onlyActive.filter((t) => getTypologyIdFromTask(t) === selectedTypologyFilter);
      })();

      const rows = exportTasks.map((t) => {
        const title = t.titlu || "(fara titlu)";
        const comandaId = resolveTaskComandaId(t);
        const comObj = t.comanda && typeof t.comanda === "object" ? t.comanda : null;
        const resolved = comObj || (comandaId ? comenziMetaById[comandaId] : null);

        const comandaTitlu = resolved?.titlu || "";
        const progress = normalizeTaskProgress(t.progress);
        const ty =
          getTypologyMeta(getTypologyIdFromTask(t), typologies) ||
          (t?.expand?.typology && typeof t.expand.typology === "object" ? t.expand.typology : null);

        return {
          title: toAsciiPdfText(title),
          comanda: toAsciiPdfText(comandaTitlu || "Nelegat"),
          tipologie: toAsciiPdfText(ty?.name || "Fara tipologie"),
          prioritate: "",
          progress: `${progress}%`,
          progressValue: progress,
          taskColor: getEffectiveTaskColor(t),
        };
      });

      autoTable(doc, {
        startY: 24,
        head: [["Titlu", "Comanda", "Tipologie", "Prioritate", "Progres"]],
        body: rows,
        columns: [
          { header: "Titlu", dataKey: "title" },
          { header: "Comanda", dataKey: "comanda" },
          { header: "Tipologie", dataKey: "tipologie" },
          { header: "Prioritate", dataKey: "prioritate" },
          { header: "Progres", dataKey: "progress" },
        ],
        theme: "grid",
        headStyles: { fillColor: [50, 50, 50], textColor: [255, 255, 255] },
        styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" },
        columnStyles: {
          0: { cellWidth: 62 },
          1: { cellWidth: 84 },
          2: { cellWidth: 50 },
          3: { cellWidth: 24, halign: "center" },
          4: { cellWidth: 38, halign: "center" },
        },
        margin: { left: 10, right: 10 },
        didParseCell: (hook) => {
          if (hook.section !== "body") return;
          if (hook.column.index === 4) {
            // Coloana Progres rămâne albă; bara este desenată separat.
            hook.cell.styles.fillColor = [255, 255, 255];
            hook.cell.styles.valign = "top";
            return;
          }
          const raw = hook.row.raw as (typeof rows)[number];
          const colorMeta = getTaskColorMeta(raw?.taskColor);
          if (colorMeta) {
            hook.cell.styles.fillColor = colorMeta.rgb;
          }
        },
        didDrawCell: (hook) => {
          if (hook.section !== "body") return;
          if (hook.column.index !== 4) return;
          const raw = hook.row.raw as (typeof rows)[number];
          const progress = normalizeTaskProgress(raw?.progressValue);
          const x = hook.cell.x + 1.5;
          const y = hook.cell.y + hook.cell.height - 2.4;
          const w = hook.cell.width - 3;
          const h = 1.2;
          doc.setFillColor(226, 232, 240);
          doc.rect(x, y, w, h, "F");
          doc.setFillColor(79, 70, 229);
          doc.rect(x, y, (w * progress) / 100, h, "F");
        },
      });

      doc.save(`taskuri_personale_${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        Se încarcă...
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        Trebuie să fii logat.
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 w-full overflow-hidden">
      <Sidebar />
      <main className="flex-1 w-full overflow-y-auto overflow-x-hidden h-full transition-all duration-300 pt-16">
        <div className="p-4 md:p-8">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2"><h1 className="text-2xl font-bold text-slate-800">Taskuri personale</h1><GhidPagina id="tasks"/></div>
              <p className="text-slate-500 text-sm mt-1">
                Tipologii restrânse/deschise per secțiune · trage taskul pe altă tipologie · detalii + fișiere (Ctrl+V).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div data-tour="sarcini-culori" className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedColorFilter("all")}
                  className={`w-5 h-5 rounded border-2 ${selectedColorFilter === "all" ? "border-slate-900 bg-slate-100" : "border-slate-300 bg-white"}`}
                  title="Toate culorile"
                />
                {TASK_COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setSelectedColorFilter(c.value)}
                    className={`w-5 h-5 rounded border-2 ${c.bgClass} ${selectedColorFilter === c.value ? "border-slate-900" : c.borderClass}`}
                    title={`Filtru ${c.label}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={exportTasksPdf}
                disabled={
                  exportingPdf ||
                  loadingTasks ||
                  (selectedTypologyFilter === "all"
                    ? colorFilteredTasks.length === 0
                    : selectedTypologyFilter === "none"
                      ? colorFilteredTasks.filter((t) => !getTypologyIdFromTask(t)).length === 0
                      : colorFilteredTasks.filter((t) => getTypologyIdFromTask(t) === selectedTypologyFilter).length === 0)
                }
                className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Export PDF"
              >
                <FileDown size={18} /> {exportingPdf ? "..." : "Export PDF"}
              </button>
              <button
                type="button"
                onClick={collapseAllTypologySections}
                className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                title="Restrânge toate secțiunile"
              >
                <ChevronsDownUp size={16} /> Strânge tot
              </button>
              <button
                type="button"
                onClick={expandAllTypologySections}
                className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                title="Deschide toate secțiunile"
              >
                <ChevronsUpDown size={16} /> Extinde tot
              </button>
              <div data-tour="sarcini-nou" className="text-[11px] text-slate-400 font-bold bg-white border border-slate-200 rounded-lg px-3 py-2">
                {preferences.shortcuts.newTask && <span><span className="font-mono">{shortcutLabel(preferences.shortcuts.newTask)}</span> task nou </span>}
                {preferences.shortcuts.quickTasks && <span> · <span className="font-mono">{shortcutLabel(preferences.shortcuts.quickTasks)}</span> quick view</span>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(260px,300px)_1fr] gap-6 items-start">
            <PersonalTaskTypologyPanel
              userId={userId}
              typologies={typologies}
              tasks={tasks}
              selectedFilter={selectedTypologyFilter}
              onSelectFilter={setSelectedTypologyFilter}
              onTypologiesChange={reloadTypologies}
              draggingTaskId={draggingTaskId}
              typologyDropHighlight={typologyDropHighlight}
              onTypologyDropHighlight={setTypologyDropHighlight}
              onMoveTaskToTypology={moveTaskToTypology}
            />
            <div data-tour="sarcini-lista">
          {loadingTasks ? (
            <div className="text-center text-slate-400 text-sm py-10">Se încarcă...</div>
          ) : tasks.length === 0 ? (
            <div className="text-center text-slate-400 text-sm py-10 italic">Nu ai task-uri.</div>
          ) : !hasRenderableRows ? (
            <div className="text-center text-slate-400 text-sm py-10 italic">Niciun task pentru filtrele selectate.</div>
          ) : (
            <div className="space-y-3 text-left">
              {visibleDisplayRows.map((row, rowIdx) => {
                if (row.kind === "active_section") {
                  return (
                    <div key="active-section" className="pt-1 text-left flex items-center justify-between gap-2 px-1 mb-2">
                      <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wide">
                        În lucru ({row.count})
                      </div>
                    </div>
                  );
                }
                if (row.kind === "typology_section") {
                  const dotColor = row.typology?.color || "#94a3b8";
                  const isCollapsed = collapsedTypologySections.has(row.sectionKey);
                  const isDropTarget = typologyDropHighlight === row.sectionKey;
                  const targetTypologyId = row.typology?.id ?? null;
                  return (
                    <div key={`ty-${row.sectionKey}-${rowIdx}`} className="pt-2 text-left">
                      <button
                        type="button"
                        onClick={() => {
                          if (skipTypologyHeaderClickRef.current) {
                            skipTypologyHeaderClickRef.current = false;
                            return;
                          }
                          toggleTypologySectionCollapsed(row.sectionKey);
                        }}
                        onDragOver={(e) => {
                          if (!draggingTaskId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setTypologyDropHighlight(row.sectionKey);
                        }}
                        onDragLeave={() => {
                          if (typologyDropHighlight === row.sectionKey) setTypologyDropHighlight(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          skipTypologyHeaderClickRef.current = true;
                          const taskId = e.dataTransfer.getData("text/plain") || draggingTaskId;
                          if (!taskId) return;
                          moveTaskToTypology(taskId, targetTypologyId);
                        }}
                        className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg border text-left transition ${
                          isDropTarget
                            ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200"
                            : "border-slate-200/80 hover:bg-slate-50 hover:border-slate-300"
                        }`}
                        title={
                          draggingTaskId
                            ? "Eliberează pentru a muta taskul aici"
                            : isCollapsed
                              ? "Deschide secțiunea"
                              : "Restrânge secțiunea"
                        }
                      >
                        {isCollapsed ? (
                          <ChevronRight size={14} className="text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown size={14} className="text-slate-400 shrink-0" />
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span className="text-[11px] text-slate-600 font-bold uppercase tracking-wide flex-1 truncate">
                          {row.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold shrink-0">{row.count}</span>
                      </button>
                      {isCollapsed && (
                        <p className="text-[10px] text-slate-400 px-2 pt-1 italic">
                          Restrâns — trage un task aici sau click pentru a deschide
                        </p>
                      )}
                    </div>
                  );
                }
                if (row.kind === "done_parent_section") {
                  const isCollapsed = collapsedTypologySections.has(doneParentSectionKey());
                  return (
                    <div key="done-root" className="pt-6 text-left">
                      <button
                        type="button"
                        onClick={() => toggleTypologySectionCollapsed(row.sectionKey)}
                        className="w-full flex items-center gap-2 px-2 py-2 rounded-lg border border-slate-200/80 hover:bg-slate-50 hover:border-slate-300 text-left transition"
                        title={isCollapsed ? "Deschide completatele" : "Restrânge completatele"}
                      >
                        {isCollapsed ? (
                          <ChevronRight size={14} className="text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown size={14} className="text-slate-400 shrink-0" />
                        )}
                        <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wide flex-1">
                          {row.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold shrink-0">({row.count})</span>
                      </button>
                    </div>
                  );
                }
                if (row.kind === "done_group_section") {
                  return (
                    <div key={`done-${row.label}-${rowIdx}`} className="pt-2 text-left">
                      <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wide px-3 mb-2 text-left">
                        Completate ({row.label}) ({row.count})
                      </div>
                    </div>
                  );
                }
                if (row.kind !== "task") return null;
                const t = row.task;
                const isOpen = t.id === expandedTaskId;
                const colorMeta = getTaskColorMeta(getEffectiveTaskColor(t));
                const title = t.titlu || "(fără titlu)";
                const deadlineIso = t.deadline ? String(t.deadline) : null;
                const typologyMeta =
                  getTypologyMeta(getTypologyIdFromTask(t), typologies) ||
                  (t?.expand?.typology && typeof t.expand.typology === "object" ? t.expand.typology : null);
                return (
                  <div
                    key={t.id}
                    className={`${colorMeta?.bgClass || "bg-white"} rounded-2xl border shadow-sm ${isOpen ? "border-indigo-300" : colorMeta?.borderClass || "border-slate-200"} ${t.done ? "opacity-90" : ""} ${movingTypologyTaskId === t.id ? "opacity-50 pointer-events-none" : ""}`}
                    onContextMenu={(e) => {
                      // Right-click pe task -> meniu contextual.
                      const target = e.target as HTMLElement | null;
                      if (target?.closest?.("button")) return;
                      e.preventDefault();
                      setTaskContextMenu({ taskId: t.id, x: e.clientX, y: e.clientY });
                    }}
                    onDragOver={(e) => {
                      if (!draggingTaskId) return;
                      const dragged = tasks.find((x) => x.id === draggingTaskId);
                      if (!dragged) return;
                      if (!!dragged.done !== !!t.done) return;
                      e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromId = e.dataTransfer.getData("text/plain") || draggingTaskId;
                      if (!fromId || fromId === t.id) return;
                      const dragged = tasks.find((x) => x.id === fromId);
                      if (!dragged) return;
                      if (!!dragged.done !== !!t.done) return;

                      const active = tasks.filter((x) => !x?.done);
                      const done = tasks.filter((x) => !!x?.done);
                      const group = dragged.done ? done : active;
                      const fromIdx = group.findIndex((x) => x.id === fromId);
                      const toIdx = group.findIndex((x) => x.id === t.id);
                      if (fromIdx < 0 || toIdx < 0) return;

                      const nextGroup = [...group];
                      const [moved] = nextGroup.splice(fromIdx, 1);
                      nextGroup.splice(toIdx, 0, moved);

                      if (dragged.done) {
                        setTasks([...active, ...nextGroup]);
                      } else {
                        setTasks([...nextGroup, ...done]);
                      }
                      setDraggingTaskId(null);
                      setTypologyDropHighlight(null);
                    }}
                  >
                      <div
                        className="p-4 flex items-start justify-between gap-3 cursor-pointer text-left !text-left"
                      onClick={() => setExpandedTaskId(isOpen ? null : t.id)}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0 text-left">
                        <div
                          data-task-drag-handle="1"
                          draggable
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDraggingTaskId(t.id);
                            e.dataTransfer.setData("text/plain", t.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setTypologyDropHighlight(null);
                          }}
                          className="shrink-0 p-2 rounded-lg cursor-grab text-slate-300 hover:text-slate-600 active:cursor-grabbing select-none"
                          title="Trage pe alt task: reordonare · pe antet tipologie sau panoul stânga: mută tipologia"
                        >
                          <GripVertical size={18} />
                        </div>

                        <div className="min-w-0 text-left">
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-bold text-slate-900 truncate text-left">
                              {title}
                            </div>
                            {deadlineIso && (
                              <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                                {new Date(deadlineIso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short" })}
                              </span>
                            )}
                            {(() => {
                              const meta = getPriorityMeta(t.prioritate);
                              return (
                                <span
                                  className={`text-[10px] font-bold px-2 py-1 rounded-full border ${meta.styles}`}
                                  title="Prioritate"
                                >
                                  {meta.label}
                                </span>
                              );
                            })()}
                            {typologyMeta && (
                              <span
                                className="text-[10px] font-bold px-2 py-1 rounded-full border"
                                style={{
                                  backgroundColor: `${typologyMeta.color || "#6366f1"}18`,
                                  borderColor: `${typologyMeta.color || "#6366f1"}55`,
                                  color: typologyMeta.color || "#4f46e5",
                                }}
                                title="Tipologie"
                              >
                                {typologyMeta.name}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 text-left">
                            {(() => {
                              const com = t.comanda;
                              const comandaId =
                                typeof com === "string" ? com : com && typeof com === "object" ? com.id : null;
                              const comObj = com && typeof com === "object" ? com : null;
                              const resolved = comObj || (comandaId ? comenziMetaById[comandaId] : null);

                              const client = resolved?.client || "";
                              const titlu = resolved?.titlu || "";
                              const deadlineIso = resolved?.termen_limita ? String(resolved.termen_limita) : null;
                              const deadlineTxt = deadlineIso
                                ? new Date(deadlineIso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short" })
                                : "";

                              if (!comandaId) return "Nelegat";
                              if (!resolved) return "Comandă (ID)";
                              return [client, titlu].filter(Boolean).join(" · ") + (deadlineTxt ? ` · ${deadlineTxt}` : "");
                            })()}
                          </div>
                          <div className="mt-2">
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-indigo-500 transition-all"
                                style={{ width: `${normalizeTaskProgress(t.progress)}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-slate-500 mt-1">
                              Progres: {normalizeTaskProgress(t.progress)}%
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cycleTaskColor(t);
                          }}
                          className={`p-2 rounded-lg border ${colorMeta?.borderClass || "border-slate-200"} ${colorMeta?.bgClass || "bg-white"} text-slate-600 hover:text-indigo-700`}
                          title="Schimbă culoarea task-ului"
                        >
                          <Palette size={16} />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={normalizeTaskProgress(t.progress)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const val = normalizeTaskProgress(e.target.value);
                            setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, progress: val } : x)));
                          }}
                          onMouseUp={(e) =>
                            updateTaskProgress(t.id, normalizeTaskProgress((e.target as HTMLInputElement).value))
                          }
                          onTouchEnd={(e) =>
                            updateTaskProgress(t.id, normalizeTaskProgress((e.target as HTMLInputElement).value))
                          }
                          className="w-24 h-2 accent-indigo-600 cursor-pointer"
                          title="Setează progresul task-ului"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTaskDone(t.id, !!t.done);
                          }}
                          className={`p-2 rounded-lg ${t.done ? "text-green-600 hover:bg-green-50" : "text-slate-400 hover:bg-slate-50 hover:text-blue-700"}`}
                          title={t.done ? "Marchează ca neterminat" : "Marchează ca terminat"}
                        >
                          {t.done ? <CheckSquare size={16} /> : <Square size={16} />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTaskContextMenu({ taskId: t.id, x: e.clientX, y: e.clientY });
                          }}
                          className="p-2 text-slate-400 hover:text-indigo-700 rounded-lg hover:bg-slate-50"
                          title="Meniu task"
                        >
                          ⋯
                        </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteTask(t.id);
                        }}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                        title="Șterge"
                      >
                        <Trash2 size={16} />
                      </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-100 p-4">
                        <div className="space-y-3">
                          <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                            <div className="flex items-start gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="mb-2">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Titlu task
                                  </label>
                                  <input
                                    value={titleDraft}
                                    onChange={(e) => setTitleDraft(e.target.value)}
                                    className="w-full border border-slate-300 rounded-[3px] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                                    placeholder="Ex: Urgent: ..."
                                  />
                                </div>
                                <div className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">
                                  Detalii
                                </div>
                                <div className="mb-2">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Deadline (opțional)
                                  </label>
                                  <input
                                    type="date"
                                    value={deadlineDraft}
                                    onChange={(e) => setDeadlineDraft(e.target.value)}
                                    className="w-full border border-slate-300 rounded-[3px] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                                  />
                                </div>
                                <div className="mb-2">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Prioritate
                                  </label>
                                  <select
                                    value={priorityDraft}
                                    onChange={(e) => setPriorityDraft(e.target.value)}
                                    className="w-full border border-slate-300 rounded-[3px] px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
                                  >
                                    {PRIORITY_OPTIONS.map((p) => (
                                      <option key={p.value} value={p.value}>
                                        {p.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="mb-2">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Tipologie
                                  </label>
                                  <select
                                    value={typologyDraft}
                                    onChange={(e) => setTypologyDraft(e.target.value)}
                                    className="w-full border border-slate-300 rounded-[3px] px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
                                  >
                                    <option value="">Fără tipologie</option>
                                    {typologies.map((ty) => (
                                      <option key={ty.id} value={ty.id}>
                                        {ty.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="mb-3">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Culoare task
                                  </label>
                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setTaskColorDraft("")}
                                      className={`px-2 py-1 text-[11px] rounded border ${taskColorDraft ? "bg-white border-slate-200 text-slate-600" : "bg-slate-800 border-slate-800 text-white"}`}
                                    >
                                      Fără culoare
                                    </button>
                                    {TASK_COLOR_OPTIONS.map((c) => (
                                      <button
                                        key={c.value}
                                        type="button"
                                        onClick={() => setTaskColorDraft(c.value)}
                                        className={`w-8 h-8 rounded border-2 ${c.bgClass} ${taskColorDraft === c.value ? "border-slate-900" : c.borderClass}`}
                                        title={c.label}
                                      />
                                    ))}
                                  </div>
                                </div>
                                <div className="mb-3">
                                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Progres ({normalizeTaskProgress(t.progress)}%)
                                  </label>
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={normalizeTaskProgress(t.progress)}
                                    onChange={(e) => {
                                      const val = normalizeTaskProgress(e.target.value);
                                      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, progress: val } : x)));
                                    }}
                                    onMouseUp={(e) =>
                                      updateTaskProgress(
                                        t.id,
                                        normalizeTaskProgress((e.target as HTMLInputElement).value)
                                      )
                                    }
                                    onTouchEnd={(e) =>
                                      updateTaskProgress(
                                        t.id,
                                        normalizeTaskProgress((e.target as HTMLInputElement).value)
                                      )
                                    }
                                    className="w-full h-2 bg-slate-200 rounded-lg accent-indigo-600 cursor-pointer"
                                  />
                                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-2">
                                    <div
                                      className="h-full rounded-full bg-indigo-500 transition-all"
                                      style={{ width: `${normalizeTaskProgress(t.progress)}%` }}
                                    />
                                  </div>
                                </div>
                                <textarea
                                  value={detailsDraft}
                                  onChange={(e) => setDetailsDraft(e.target.value)}
                                  className="w-full border border-slate-300 rounded-none px-3 py-2 text-sm outline-none focus:border-indigo-500 resize-none min-h-[90px]"
                                />
                              </div>
                              <div className="shrink-0 flex items-end">
                                <button
                                  type="button"
                                  onClick={saveDetails}
                                  disabled={savingDetails}
                                  className="bg-white border border-slate-200 hover:bg-slate-50 px-4 py-2 rounded-lg font-bold text-slate-700 flex items-center gap-2 disabled:opacity-50"
                                >
                                  <Save size={16} /> {savingDetails ? "..." : "Salvează"}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                              Comandă legată
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setShowLinkModal(true)}
                                className="bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                              >
                                <LinkIcon size={16} /> Leagă
                              </button>
                              {(() => {
                                const comandaId =
                                  typeof t.comanda === "string" ? t.comanda : t.comanda?.id;
                                if (!comandaId) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => router.push(`/comenzi/${comandaId}`)}
                                    className="bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                                  >
                                    <ExternalLink size={16} /> Deschide
                                  </button>
                                );
                              })()}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">Fișiere</div>
                            <button
                              type="button"
                              onClick={() => setShowFiles((s) => !s)}
                              className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg font-bold text-sm"
                            >
                              {showFiles ? "Ascunde" : "Arată"}
                            </button>
                          </div>

                          {showFiles && <PersonalTaskFiles taskId={t.id} enablePasteZone />}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
            </div>
          </div>
        </div>
      </main>

      {taskContextMenu && (
        <div
          className="fixed inset-0 z-[160] bg-black/20 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTaskContextMenu(null);
          }}
        >
          <EscapeInchide inchide={() => setTaskContextMenu(null)}/>
          {(() => {
            const ctxTask = tasks.find((x) => x.id === taskContextMenu.taskId);
            const comandaId = resolveTaskComandaId(ctxTask);

            return (
              <div
                role="dialog" aria-label="Acțiuni task"
                className="absolute z-[170] bg-white border border-slate-200 rounded-xl shadow-lg p-2 w-48 pointer-events-auto"
                style={{ left: taskContextMenu.x, top: taskContextMenu.y, transform: "translate(-50%, 0)" }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="text-[10px] text-slate-500 font-bold uppercase px-2 py-1">
                  Start/Stop
                </div>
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
                    disabled={!currentSession}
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

      {expandedTaskId && showLinkModal && (
        <LinkCommandModal
          taskId={expandedTaskId}
          onClose={() => setShowLinkModal(false)}
          onLinked={async (comandaId: string) => {
            // Dacă START a fost cerut pe un task încă nelegat, pornim automat activitatea după legare.
            if (startAfterLinkRef.current.enabled) {
              startAfterLinkRef.current.enabled = false;
              const label = startAfterLinkRef.current.label || "(fără titlu)";
              startAfterLinkRef.current.label = null;
              try {
                await startActivity(comandaId, { label });
              } catch {}
            }

            // Reîncărcăm taskurile ca să reflectăm noua legare.
            await pb.collection(COLLECTION_TASKS)
              .getFullList<PersonalTask>({ filter: `user="${userId}"`, sort: "-created", expand: "comanda,typology", requestKey: null })
              .then(setTasks)
              .catch(() => {});
          }}
        />
      )}
    </div>
  );
}

