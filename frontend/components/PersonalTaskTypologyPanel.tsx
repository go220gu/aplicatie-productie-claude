"use client";

import React, { useState } from "react";
import pb from "@/lib/pocketbase";
import {
  COLLECTION_PERSONAL_TASK_TYPOLOGIES,
  PersonalTaskTypology,
  type TaskWithTypology,
  TYPOLOGY_COLOR_PRESETS,
  countTasksByTypology,
  sortTypologies,
} from "@/lib/personalTaskTypologies";
import { ChevronDown, ChevronUp, FolderOpen, Plus, Trash2, Pencil } from "lucide-react";

export type TypologyFilter = "all" | "none" | string;

type Props = {
  userId: string;
  typologies: PersonalTaskTypology[];
  tasks: TaskWithTypology[];
  selectedFilter: TypologyFilter;
  onSelectFilter: (filter: TypologyFilter) => void;
  onTypologiesChange: () => void | Promise<void>;
  /** Task tras pentru mutare între tipologii */
  draggingTaskId?: string | null;
  /** Zonă evidențiată la drag (ty:__none__ sau ty:<id>) */
  typologyDropHighlight?: string | null;
  onTypologyDropHighlight?: (key: string | null) => void;
  onMoveTaskToTypology?: (taskId: string, typologyId: string | null) => void | Promise<void>;
};

export default function PersonalTaskTypologyPanel({
  userId,
  typologies,
  tasks,
  selectedFilter,
  onSelectFilter,
  onTypologiesChange,
  draggingTaskId,
  typologyDropHighlight,
  onTypologyDropHighlight,
  onMoveTaskToTypology,
}: Props) {
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(TYPOLOGY_COLOR_PRESETS[0].value);
  const [pbMissing, setPbMissing] = useState(false);

  const counts = countTasksByTypology(tasks, typologies);
  const sorted = sortTypologies(typologies);

  const addTypology = async () => {
    const name = newName.trim();
    if (!name) return;
    setSaving(true);
    setPbMissing(false);
    try {
      const maxOrder = sorted.reduce((m, t) => Math.max(m, Number(t.sort_order ?? 0)), 0);
      await pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).create({
        user: userId,
        name,
        sort_order: maxOrder + 1,
        color: TYPOLOGY_COLOR_PRESETS[sorted.length % TYPOLOGY_COLOR_PRESETS.length].value,
      });
      setNewName("");
      await onTypologiesChange();
    } catch (e) {
      console.error(e);
      if ((typeof e === "object" && e !== null && "status" in e && e.status === 404) || (e instanceof Error && e.message.includes("collection"))) {
        setPbMissing(true);
        alert(
          "Colecția personal_task_typologies lipsește în PocketBase. Vezi docs/PERSONAL_TASK_TYPOLOGIES.md"
        );
      } else {
        alert((e instanceof Error && e.message) || "Eroare la adăugare tipologie.");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (id: string) => {
    const name = editName.trim();
    if (!name) return;
    setSaving(true);
    try {
      await pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).update(id, {
        name,
        color: editColor || null,
      });
      setEditingId(null);
      await onTypologiesChange();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la salvare.");
    } finally {
      setSaving(false);
    }
  };

  const deleteTypology = async (id: string, name: string) => {
    if (!confirm(`Ștergi tipologia „${name}"? Taskurile rămân, dar fără această tipologie.`)) return;
    setSaving(true);
    try {
      await pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).delete(id);
      if (selectedFilter === id) onSelectFilter("all");
      await onTypologiesChange();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la ștergere.");
    } finally {
      setSaving(false);
    }
  };

  const moveTypology = async (id: string, dir: -1 | 1) => {
    const idx = sorted.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const a = sorted[idx];
    const b = sorted[swapIdx];
    setSaving(true);
    try {
      await Promise.all([
        pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).update(a.id, { sort_order: swapIdx }),
        pb.collection(COLLECTION_PERSONAL_TASK_TYPOLOGIES).update(b.id, { sort_order: idx }),
      ]);
      await onTypologiesChange();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la reordonare.");
    } finally {
      setSaving(false);
    }
  };

  const filterBtn = (active: boolean, dropHighlight?: boolean) =>
    `w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition ${
      dropHighlight
        ? "bg-emerald-100 text-emerald-900 ring-2 ring-emerald-400"
        : active
          ? "bg-indigo-600 text-white shadow-sm"
          : "hover:bg-slate-100 text-slate-700"
    }`;

  const bindTypologyDrop = (sectionKey: string, typologyId: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!draggingTaskId || !onMoveTaskToTypology) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      onTypologyDropHighlight?.(sectionKey);
    },
    onDragLeave: () => {
      if (typologyDropHighlight === sectionKey) onTypologyDropHighlight?.(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      onTypologyDropHighlight?.(null);
      const taskId = e.dataTransfer.getData("text/plain") || draggingTaskId;
      if (!taskId || !onMoveTaskToTypology) return;
      onMoveTaskToTypology(taskId, typologyId);
    },
  });

  return (
    <aside className="w-full md:w-56 shrink-0 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col max-h-[calc(100vh-8rem)]">
      <div className="p-3 border-b border-slate-100 bg-slate-50">
        <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
          <FolderOpen size={16} className="text-indigo-600" />
          Tipologii
        </div>
        <p className="text-[11px] text-slate-500 mt-1">
          Filtrează · trage un task aici pentru a-l muta
        </p>
      </div>

      <div className="p-2 space-y-1 overflow-y-auto flex-1 min-h-0">
        <button type="button" className={filterBtn(selectedFilter === "all")} onClick={() => onSelectFilter("all")}>
          Toate ({tasks.length})
        </button>
        <button
          type="button"
          className={filterBtn(selectedFilter === "none", typologyDropHighlight === "ty:__none__")}
          onClick={() => onSelectFilter("none")}
          {...bindTypologyDrop("ty:__none__", null)}
        >
          Fără tipologie ({counts.__none__})
        </button>

        {sorted.map((ty) => (
          <div key={ty.id} className="group">
            {editingId === ty.id ? (
              <div className="p-2 border border-indigo-200 rounded-lg bg-indigo-50/50 space-y-2">
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1 text-sm"
                  autoFocus
                />
                <div className="flex flex-wrap gap-1">
                  {TYPOLOGY_COLOR_PRESETS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setEditColor(c.value)}
                      className={`w-5 h-5 rounded-full border-2 ${editColor === c.value ? "border-slate-900" : "border-white"}`}
                      style={{ backgroundColor: c.value }}
                      title={c.label}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => saveEdit(ty.id)}
                    disabled={saving}
                    className="flex-1 bg-indigo-600 text-white text-xs font-bold py-1 rounded"
                  >
                    Salvează
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-2 text-xs text-slate-600"
                  >
                    Anulează
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-stretch gap-0.5">
                <button
                  type="button"
                  className={`${filterBtn(selectedFilter === ty.id, typologyDropHighlight === `ty:${ty.id}`)} flex-1 flex items-center gap-2 min-w-0`}
                  onClick={() => onSelectFilter(ty.id)}
                  {...bindTypologyDrop(`ty:${ty.id}`, ty.id)}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: ty.color || "#0d5f66" }}
                  />
                  <span className="truncate">{ty.name}</span>
                  <span className="text-[11px] opacity-80 shrink-0">({counts[ty.id] ?? 0})</span>
                </button>
                <div className="flex flex-col opacity-0 group-hover:opacity-100 transition shrink-0">
                  <button
                    type="button"
                    onClick={() => moveTypology(ty.id, -1)}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                    title="Sus"
                  >
                    <ChevronUp size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTypology(ty.id, 1)}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                    title="Jos"
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(ty.id);
                    setEditName(ty.name);
                    setEditColor(ty.color || TYPOLOGY_COLOR_PRESETS[0].value);
                  }}
                  className="p-1.5 text-slate-400 hover:text-indigo-600 opacity-0 group-hover:opacity-100"
                  title="Editează"
                >
                  <Pencil size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteTypology(ty.id, ty.name)}
                  className="p-1.5 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100"
                  title="Șterge"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="p-2 border-t border-slate-100 bg-slate-50 space-y-2">
        {pbMissing && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
            Creează colecția în PocketBase (vezi PERSONAL_TASK_TYPOLOGIES.md).
          </p>
        )}
        <div className="flex gap-1">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTypology()}
            placeholder="Ex: Proiectare, DTP..."
            className="flex-1 border border-slate-300 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={addTypology}
            disabled={saving || !newName.trim()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg disabled:opacity-50"
            title="Adaugă tipologie"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
