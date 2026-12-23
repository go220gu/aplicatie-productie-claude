import pb from "@/lib/pocketbase";

export const COLLECTION_PERSONAL_TASK_TYPOLOGIES = "personal_task_typologies";

export type PersonalTaskTypology = {
  id: string;
  user: string;
  name: string;
  sort_order?: number;
  color?: string | null;
};

export const TYPOLOGY_COLOR_PRESETS = [
  { value: "#6366f1", label: "Indigo" },
  { value: "#0ea5e9", label: "Albastru" },
  { value: "#10b981", label: "Verde" },
  { value: "#f59e0b", label: "Portocaliu" },
  { value: "#ec4899", label: "Roz" },
  { value: "#64748b", label: "Gri" },
];

export function sanitizeFilterTerm(term: string) {
  return term.replaceAll('"', '\\"').trim();
}

export type TaskWithTypology = { typology?: string | { id: string } | null; done?: boolean };

export function getTypologyIdFromTask(task: TaskWithTypology | null | undefined): string | null {
  const t = task?.typology;
  if (!t) return null;
  if (typeof t === "string") return t;
  if (typeof t === "object" && t?.id) return t.id;
  return null;
}

export function sortTypologies(list: PersonalTaskTypology[]) {
  return [...list].sort((a, b) => {
    const sa = Number(a.sort_order ?? 0);
    const sb = Number(b.sort_order ?? 0);
    if (sa !== sb) return sa - sb;
    return (a.name || "").localeCompare(b.name || "", "ro");
  });
}

export async function fetchPersonalTaskTypologies(userId: string): Promise<PersonalTaskTypology[]> {
  const res = await pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).getFullList<PersonalTaskTypology>({
    filter: `user="${sanitizeFilterTerm(userId)}"`,
    sort: "sort_order,name",
    requestKey: null,
  });
  return sortTypologies(res);
}

export function getTypologyMeta(
  typologyId: string | null | undefined,
  typologies: PersonalTaskTypology[]
): PersonalTaskTypology | null {
  if (!typologyId) return null;
  return typologies.find((x) => x.id === typologyId) || null;
}

export function countTasksByTypology(tasks: TaskWithTypology[], typologies: PersonalTaskTypology[]) {
  const counts: Record<string, number> = { __none__: 0 };
  for (const ty of typologies) counts[ty.id] = 0;
  for (const t of tasks) {
    const id = getTypologyIdFromTask(t);
    if (id && counts[id] !== undefined) counts[id]++;
    else counts.__none__++;
  }
  return counts;
}

export type PersonalTaskDisplayRow<T extends TaskWithTypology = TaskWithTypology> =
  | { kind: "active_section"; count: number }
  | {
      kind: "typology_section";
      typology: PersonalTaskTypology | null;
      label: string;
      count: number;
      sectionKey: string;
    }
  | { kind: "done_parent_section"; label: string; count: number; sectionKey: string }
  | { kind: "done_group_section"; label: string; count: number; sectionKey: string }
  | { kind: "task"; task: T };

export function typologySectionKey(typology: PersonalTaskTypology | null | undefined): string {
  return typology?.id ? `ty:${typology.id}` : "ty:__none__";
}

export function doneParentSectionKey(): string {
  return "done:root";
}

export function doneGroupSectionKey(doneKey: string): string {
  return `done:${doneKey}`;
}

/** Filtrează taskurile din secțiunile de tipologie restrânse. */
export function filterDisplayRowsByCollapsed<T extends TaskWithTypology>(
  rows: PersonalTaskDisplayRow<T>[],
  collapsed: Set<string>
): PersonalTaskDisplayRow<T>[] {
  if (!collapsed.size) return rows;
  const out: PersonalTaskDisplayRow<T>[] = [];
  let mode: "active" | "done" | null = null;
  let hideActiveTypologyTasks = false;
  let hideDoneParent = false;
  let hideDoneGroupTasks = false;
  for (const row of rows) {
    if (row.kind === "active_section") {
      mode = "active";
      hideActiveTypologyTasks = false;
      out.push(row);
      continue;
    }
    if (row.kind === "typology_section") {
      mode = "active";
      hideActiveTypologyTasks = collapsed.has(row.sectionKey);
      out.push(row);
      continue;
    }
    if (row.kind === "done_parent_section") {
      mode = "done";
      hideDoneParent = collapsed.has(row.sectionKey);
      hideDoneGroupTasks = false;
      out.push(row);
      continue;
    }
    if (row.kind === "done_group_section") {
      mode = "done";
      if (hideDoneParent) continue;
      hideDoneGroupTasks = collapsed.has(row.sectionKey);
      out.push(row);
      continue;
    }
    if (row.kind === "task") {
      if (mode === "active" && hideActiveTypologyTasks) continue;
      if (mode === "done" && (hideDoneParent || hideDoneGroupTasks)) continue;
    }
    out.push(row);
  }
  return out;
}

export function collectTypologySectionKeys(rows: PersonalTaskDisplayRow[]): string[] {
  return rows
    .filter(
      (r) =>
        r.kind === "typology_section" ||
        r.kind === "done_parent_section" ||
        r.kind === "done_group_section"
    )
    .map((r) => r.sectionKey);
}

export function buildPersonalTaskDisplayRows<T extends TaskWithTypology>(
  tasks: T[],
  typologies: PersonalTaskTypology[],
  selectedTypologyFilter: "all" | "none" | string,
  getTaskDoneIso: (t: T) => string | null
): PersonalTaskDisplayRow<T>[] {
  const matchesTypologyFilter = (t: T) => {
    const tid = getTypologyIdFromTask(t);
    if (selectedTypologyFilter === "all") return true;
    if (selectedTypologyFilter === "none") return !tid;
    return tid === selectedTypologyFilter;
  };

  const filtered = tasks.filter(matchesTypologyFilter);
  const active = filtered.filter((t) => !t?.done);
  const doneRaw = filtered.filter((t) => !!t?.done);

  const getDoneKey = (task: T) => {
    const iso = getTaskDoneIso(task);
    return iso ? String(iso).slice(0, 10) : "unknown";
  };

  const doneSorted = [...doneRaw].sort((a, b) => {
    const tb = getTaskDoneIso(b);
    const ta = getTaskDoneIso(a);
    const msB = tb ? new Date(tb).getTime() : 0;
    const msA = ta ? new Date(ta).getTime() : 0;
    if (msB !== msA) return msB - msA;
    return 0;
  });

  const rows: PersonalTaskDisplayRow<T>[] = [];
  const sortedTy = sortTypologies(typologies);

  if (selectedTypologyFilter === "all") {
    // În modul "toate", secțiunile de tipologie trebuie să rămână vizibile chiar și când sunt goale.
    rows.push({ kind: "active_section", count: active.length });
    const noneGroup = active.filter((t) => !getTypologyIdFromTask(t));
    rows.push({
      kind: "typology_section",
      typology: null,
      label: "Fără tipologie",
      count: noneGroup.length,
      sectionKey: typologySectionKey(null),
    });
    for (const task of noneGroup) rows.push({ kind: "task", task });

    for (const ty of sortedTy) {
      const group = active.filter((t) => getTypologyIdFromTask(t) === ty.id);
      rows.push({
        kind: "typology_section",
        typology: ty,
        label: ty.name,
        count: group.length,
        sectionKey: typologySectionKey(ty),
      });
      for (const task of group) rows.push({ kind: "task", task });
    }
  } else if (active.length > 0) {
    for (const task of active) rows.push({ kind: "task", task });
  }

  if (doneSorted.length > 0) {
    rows.push({
      kind: "done_parent_section",
      label: "Completate",
      count: doneSorted.length,
      sectionKey: doneParentSectionKey(),
    });
    let lastDoneKey: string | null = null;
    for (const t of doneSorted) {
      const key = getDoneKey(t);
      if (key !== lastDoneKey) {
        const count = doneSorted.filter((x) => getDoneKey(x) === key).length;
        const label =
          key === "unknown"
            ? "Fără dată"
            : new Date(key + "T00:00:00").toLocaleDateString("ro-RO", { day: "2-digit", month: "short" });
        rows.push({
          kind: "done_group_section",
          label,
          count,
          sectionKey: doneGroupSectionKey(key),
        });
        lastDoneKey = key;
      }
      rows.push({ kind: "task", task: t });
    }
  }

  return rows;
}
