"use client";

import { EscapeInchide } from '@/hooks/useEscape';
import React, { useEffect, useState } from "react";
import { Pencil, Plus, Trash2, Truck, X } from "lucide-react";
import pb from "@/lib/pocketbase";

export type Furnizor = {
  id: string;
  nume: string;
  persoana_contact?: string;
  telefon?: string;
  email?: string;
  note?: string;
};

type FormState = {
  nume: string;
  persoana_contact: string;
  telefon: string;
  email: string;
  note: string;
};

const emptyForm: FormState = {
  nume: "",
  persoana_contact: "",
  telefon: "",
  email: "",
  note: "",
};

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged?: (list: Furnizor[]) => void;
};

export default function FurnizoriManageModal({ open, onClose, onChanged }: Props) {
  const [list, setList] = useState<Furnizor[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const version = React.useRef(0);
  const changed = React.useRef(onChanged);
  useEffect(() => { changed.current = onChanged; }, [onChanged]);
  const invalidate = React.useCallback(() => { version.current++; }, []);
  const load = React.useCallback(async () => {
    const request = ++version.current;
    setLoading(true);
    setError("");
    try {
      const items = await pb.collection("furnizori").getFullList<Furnizor>({
        sort: "nume",
        requestKey: null,
      });
      if (request !== version.current) return;
      const mapped = items.map((r) => ({
        id: r.id,
        nume: r.nume || "",
        persoana_contact: r.persoana_contact || "",
        telefon: r.telefon || "",
        email: r.email || "",
        note: r.note || "",
      }));
      setList(mapped);
      changed.current?.(mapped);
    } catch (e) {
      if (request !== version.current) return;
      setError(
        (e instanceof Error && e.message.includes("Missing collection")) || (typeof e === "object" && e !== null && "status" in e && e.status === 404)
          ? 'Colecția PocketBase „furnizori” lipsește. Rulează migrarea pe server.'
          : (e instanceof Error && e.message) || "Eroare la încărcarea furnizorilor"
      );
      setList([]);
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setForm(emptyForm);
      setEditId(null);
      void load();
    }
    return invalidate;
  }, [open, load, invalidate]);

  if (!open) return null;

  const startEdit = (f: Furnizor) => {
    setEditId(f.id);
    setForm({
      nume: f.nume || "",
      persoana_contact: f.persoana_contact || "",
      telefon: f.telefon || "",
      email: f.email || "",
      note: f.note || "",
    });
  };

  const cancelEdit = () => {
    setEditId(null);
    setForm(emptyForm);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nume = form.nume.trim();
    if (!nume) {
      alert("Numele furnizorului este obligatoriu.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nume,
        persoana_contact: form.persoana_contact.trim(),
        telefon: form.telefon.trim(),
        email: form.email.trim(),
        note: form.note.trim(),
      };
      if (editId) {
        await pb.collection("furnizori").update(editId, payload);
      } else {
        await pb.collection("furnizori").create(payload);
      }
      cancelEdit();
      await load();
    } catch (err) {
      alert((err instanceof Error && err.message) || "Eroare la salvare");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, nume: string) => {
    if (!confirm(`Ștergi furnizorul „${nume}"?`)) return;
    try {
      await pb.collection("furnizori").delete(id);
      if (editId === id) cancelEdit();
      await load();
    } catch (err) {
      alert((err instanceof Error && err.message) || "Eroare la ștergere");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[8vh] px-4 bg-black/40"
      onClick={onClose}
    >
      <div
        role="dialog" aria-modal="true" aria-label="Furnizori" className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[84vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <EscapeInchide inchide={onClose}/>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <Truck className="text-amber-600" size={20} />
            <h2 className="text-lg font-bold text-slate-900">Furnizori</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-200 text-slate-500"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 grid md:grid-cols-2 gap-4 overflow-y-auto flex-1 min-h-0">
          <form onSubmit={handleSave} className="space-y-3 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
            <p className="text-xs font-bold uppercase text-slate-500">
              {editId ? "Editează furnizor" : "Furnizor nou"}
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nume *</label>
              <input
                value={form.nume}
                onChange={(e) => setForm((f) => ({ ...f, nume: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-500"
                placeholder="Ex: Papetărie XYZ"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Persoană contact</label>
              <input
                value={form.persoana_contact}
                onChange={(e) => setForm((f) => ({ ...f, persoana_contact: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-500"
                placeholder="Nume contact"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Telefon</label>
                <input
                  value={form.telefon}
                  onChange={(e) => setForm((f) => ({ ...f, telefon: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Note</label>
              <textarea
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                rows={2}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-500 resize-y"
                placeholder="Observații..."
              />
            </div>
            <div className="flex gap-2">
              {editId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Anulează
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {editId ? <Pencil size={14} /> : <Plus size={14} />}
                {saving ? "..." : editId ? "Salvează" : "Adaugă"}
              </button>
            </div>
          </form>

          <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-0">
            <div className="px-3 py-2 bg-slate-50 border-b text-xs font-bold text-slate-600 uppercase">
              Listă ({list.length})
            </div>
            {loading ? (
              <p className="p-4 text-sm text-slate-400">Se încarcă...</p>
            ) : error ? (
              <p className="p-4 text-sm text-amber-800 bg-amber-50">{error}</p>
            ) : list.length === 0 ? (
              <p className="p-4 text-sm text-slate-400 italic">Niciun furnizor definit.</p>
            ) : (
              <ul className="divide-y overflow-y-auto flex-1 max-h-[50vh]">
                {list.map((f) => (
                  <li
                    key={f.id}
                    className={`px-3 py-2.5 text-sm hover:bg-slate-50 ${
                      editId === f.id ? "bg-amber-50" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{f.nume}</p>
                        {(f.persoana_contact || f.telefon || f.email) && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {[f.persoana_contact, f.telefon, f.email].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        {f.note ? (
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{f.note}</p>
                        ) : null}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          title="Editează"
                          onClick={() => startEdit(f)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          title="Șterge"
                          onClick={() => handleDelete(f.id, f.nume)}
                          className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Încarcă furnizorii pentru autocomplete. */
export async function loadFurnizoriOptions(): Promise<{ id: string; label: string }[]> {
  try {
    const items = await pb.collection("furnizori").getFullList<Furnizor>({
      sort: "nume",
      fields: "id,nume",
      requestKey: null,
    });
    return items.map((r) => ({ id: r.id, label: String(r.nume || "") })).filter((o) => o.label);
  } catch {
    return [];
  }
}
