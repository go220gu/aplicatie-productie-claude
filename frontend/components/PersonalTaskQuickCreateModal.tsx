"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { OrderPreview } from "@/lib/calendarWeek";
import pb from "@/lib/pocketbase";
import { useAuth } from "@/context/AuthProvider";
import { fetchPersonalTaskTypologies, PersonalTaskTypology } from "@/lib/personalTaskTypologies";
import { Plus, Search, Info } from "lucide-react";

const sanitizeFilterTerm = (term: string) => term.replaceAll('"', '\\"').trim();

const inputToIso = (input?: string | null) => {
  if (!input) return null;
  const d = new Date(input + "T23:59:00");
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
};

export default function PersonalTaskQuickCreateModal() {
  const { user, isLoading } = useAuth();
  const userId = user?.id as string | undefined;

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [deadlineInput, setDeadlineInput] = useState("");
  const [saving, setSaving] = useState(false);

  const [linkMode, setLinkMode] = useState(false);
  const [linkQuery, setLinkQuery] = useState("");
  const [linkResults, setLinkResults] = useState<OrderPreview[]>([]);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [selectedComandaId, setSelectedComandaId] = useState<string | null>(null);
  const [typologies, setTypologies] = useState<PersonalTaskTypology[]>([]);
  const [typologyId, setTypologyId] = useState("");

  const [hoverTip, setHoverTip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    data: Pick<OrderPreview, "elemente_oferta" | "descriere"> | null;
    comandaTitlu?: string;
  }>({ visible: false, x: 0, y: 0, data: null, comandaTitlu: undefined });

  const comandaHoverCacheRef = React.useRef<Record<string, OrderPreview>>({});

  const defaultDate = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  useEffect(() => {
    const onOpen = () => {
      if (isLoading) return;
      if (!userId) {
        alert("Trebuie să fii logat pentru task nou.");
        return;
      }
      setTitle("");
      setDeadlineInput(defaultDate);
      setLinkMode(false);
      setLinkQuery("");
      setLinkResults([]);
      setLinkLoading(false);
      setLinkErr(null);
      setSelectedComandaId(null);
      setTypologyId("");
      setHoverTip({ visible: false, x: 0, y: 0, data: null, comandaTitlu: undefined });
      if (userId) {
        fetchPersonalTaskTypologies(userId)
          .then(setTypologies)
          .catch(() => setTypologies([]));
      }
      setOpen(true);
    };
    window.addEventListener("personal-task-quick-create", onOpen);
    return () => {
      window.removeEventListener("personal-task-quick-create", onOpen);
    };
  }, [defaultDate, isLoading, userId]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (saving) return;
        submit();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, saving, title, deadlineInput, userId]);

  const close = () => setOpen(false);

  const submit = async () => {
    if (!userId) return;
    if (!title.trim()) return alert("Scrie un titlu.");
    setSaving(true);
    try {
      const deadlineIso = inputToIso(deadlineInput);
      await pb.collection("personal_tasks").create({
        user: userId,
        titlu: title.trim(),
        deadline: deadlineIso,
        prioritate: "medie",
        done: false,
        progress: 0,
        ...(selectedComandaId ? { comanda: selectedComandaId } : {}),
        ...(typologyId ? { typology: typologyId } : {}),
      });
      close();
      // Trigger reload for the task list page (and quick view modal).
      window.dispatchEvent(new CustomEvent("personal-tasks-refresh"));
    } catch (e) {
      console.error(e);
      alert((e instanceof Error && e.message) || "Eroare la crearea task.");
    } finally {
      setSaving(false);
    }
  };

  const searchComenzi = async (term: string, signal: AbortSignal) => {
    const t = term.trim();
    if (!t || t.length < 2) {
      setLinkResults([]);
      return;
    }
    setLinkLoading(true);
    setLinkErr(null);
    try {
      const escaped = sanitizeFilterTerm(t);
      const res = await pb.collection("comenzi").getList<OrderPreview>(1, 10, {
        filter: `status != "anulata" && status != "cerere" && (client ?~ "${escaped}" || titlu ?~ "${escaped}" || ibee_id ?~ "${escaped}")`,
        sort: "-updated",
        fields: "id,titlu,client,ibee_id,numar",
        requestKey: null,
      });
      if (!signal.aborted) setLinkResults(res.items);
    } catch (e) {
      if (signal.aborted) return;
      setLinkErr((e instanceof Error && e.message) || "Eroare căutare comenzi.");
      setLinkResults([]);
    } finally {
      if (!signal.aborted) setLinkLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !linkMode) return;
    const controller = new AbortController();
    setLinkLoading(false);
    const t = setTimeout(() => void searchComenzi(linkQuery, controller.signal), 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [linkQuery, linkMode, open]);

  const ensureHoverTipData = async (comandaId: string) => {
    if (comandaHoverCacheRef.current[comandaId]) return comandaHoverCacheRef.current[comandaId];
    const rec = await pb.collection("comenzi").getOne<OrderPreview>(comandaId, {
      fields: "id,titlu,client,descriere,elemente_oferta",
      requestKey: null,
    });
    comandaHoverCacheRef.current[comandaId] = rec;
    return rec;
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4" onClick={close}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="font-bold text-slate-800 flex items-center gap-2">
            <Plus size={18} className="text-indigo-600" /> Task nou (on the fly)
          </div>
          <button onClick={close} className="text-slate-500 hover:text-red-600 font-bold px-2 py-1">✕</button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">Titlu</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500"
              placeholder="Ex: Urgent: ... "
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">Deadline (opțional)</label>
            <input
              type="date"
              value={deadlineInput}
              onChange={(e) => setDeadlineInput(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          {typologies.length > 0 && (
            <div>
              <label className="text-xs font-bold text-slate-500 block mb-1">Tipologie (opțional)</label>
              <select
                value={typologyId}
                onChange={(e) => setTypologyId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
              >
                <option value="">Fără tipologie</option>
                {typologies.map((ty) => (
                  <option key={ty.id} value={ty.id}>
                    {ty.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setLinkMode((v) => !v)}
              className="w-full text-left flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <Search size={16} className="text-indigo-600" />
                <div className="font-bold text-slate-800 text-sm">Leagă de o comandă (opțional)</div>
              </div>
              <div className="text-xs font-bold text-slate-500">{selectedComandaId ? "Selectat" : "—"}</div>
            </button>

            {linkMode && (
              <div className="mt-3 space-y-2">
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={linkQuery}
                    onChange={(e) => setLinkQuery(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-9 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="Caută după client / titlu / ibee..."
                  />
                </div>
                {linkErr && <div className="text-sm text-red-600">{linkErr}</div>}
                {linkLoading && <div className="text-sm text-slate-500">Se caută...</div>}

                <div className="max-h-44 overflow-y-auto space-y-1">
                  {linkResults.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedComandaId(r.id)}
                      onMouseLeave={() => {
                        setHoverTip((p) => ({ ...p, visible: false }));
                      }}
                      onMouseEnter={async (e) => {
                        if (!e.ctrlKey) return;
                        try {
                          const tipRec = await ensureHoverTipData(r.id);
                          setHoverTip({
                            visible: true,
                            x: e.clientX,
                            y: e.clientY,
                            data: { elemente_oferta: tipRec?.elemente_oferta || [], descriere: tipRec?.descriere || "" },
                            comandaTitlu: tipRec?.titlu,
                          });
                        } catch {
                          // ignore tooltip errors
                        }
                      }}
                      className={`w-full text-left p-3 rounded-lg border transition ${
                        selectedComandaId === r.id ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="font-bold text-slate-800 truncate">{r.titlu || "(fără titlu)"}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {r.client || ""} {r.ibee_id ? `#${r.ibee_id}` : ""}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="text-[11px] text-slate-400 flex items-start gap-2">
                  <Info size={14} className="mt-0.5 text-slate-500" />
                  <div>
                    La conectare doar setăm comanda pe task (fișierele se leagă la nivelul paginii de task).
                    Pentru tooltip: ține apăsat `Ctrl` și ține cursorul peste o comandă.
                  </div>
                </div>
              </div>
            )}
          </div>

          {hoverTip.visible && hoverTip.data && (
            <div
              className="fixed z-[260] bg-white border border-slate-200 rounded-xl shadow-xl p-3 max-w-[420px]"
              style={{ left: hoverTip.x, top: hoverTip.y, transform: "translate(-0%, 10%)" }}
              onMouseLeave={() => setHoverTip((p) => ({ ...p, visible: false }))}
            >
              <div className="font-bold text-slate-800 text-sm truncate">{hoverTip.comandaTitlu || "Comandă"}</div>
              <div className="mt-2">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Articole</div>
                <div className="max-h-28 overflow-y-auto mt-1 space-y-1">
                  {(hoverTip.data.elemente_oferta || []).slice(0, 12).map((l, idx) => (
                    <div key={idx} className="text-[11px] text-slate-700">
                      <span className="font-bold">{l?.denumire || l?.articol || "—"}</span>{" "}
                      <span className="text-slate-500">({l?.cantitate ?? ""} {l?.um || ""})</span>
                      {l?.descriere ? <div className="text-[10px] text-slate-500 mt-0.5">{l.descriere}</div> : null}
                    </div>
                  ))}
                  {(hoverTip.data.elemente_oferta || []).length > 12 && (
                    <div className="text-[10px] text-slate-400 italic">... (afișate primele 12)</div>
                  )}
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Detalii</div>
                <div className="mt-1 text-[11px] text-slate-700 whitespace-pre-wrap max-h-24 overflow-y-auto">
                  {hoverTip.data.descriere || "—"}
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold disabled:opacity-50 transition"
            >
              {saving ? "..." : "Creează"}
            </button>
            <button
              type="button"
              onClick={close}
              className="flex-1 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 px-4 py-2 rounded-lg font-bold transition"
            >
              Anulează
            </button>
          </div>
          <div className="text-[11px] text-slate-400">
            Poți lăsa deadline gol dacă nu e necesar.
          </div>
        </div>
      </div>
    </div>
  );
}

