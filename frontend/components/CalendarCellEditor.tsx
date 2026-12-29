"use client";
import AdreseFisiere from "@/components/AdreseFisiere";
import CalendarProgressEditor, { type ProgressEditorState } from "@/components/CalendarProgressEditor";
import { useAppFeature } from '@/context/AppFeaturesProvider';

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, X, Trash2, ExternalLink } from "lucide-react";
import pb from "@/lib/pocketbase";
import { useLegenda } from '@/hooks/useLegendaCalendar';
import { FARA_CULOARE, nuante } from '@/lib/calendarLegenda';
import { escapePbFilter, type CalendarEntry, type OrderPreview } from "@/lib/calendarWeek";

type OrderHit = Pick<OrderPreview, "id" | "ibee_id" | "numar" | "client" | "titlu">;

type Props = {
  open: boolean;
  dayKey: string;
  dayLabel: string;
  slot: number;
  entry: CalendarEntry | null;
  isReadOnly: boolean;
  onClose: () => void;
  onSave: (payload: {
    comanda?: string | null;
    text?: string;
    notes?: string;
    color?: string;
    done?: boolean;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
};

type TipState = {
  visible: boolean;
  x: number;
  y: number;
  ibee?: string;
  client?: string;
  titlu?: string;
  articole: string[];
  observatii: string;
};

const emptyTip: TipState = {
  visible: false,
  x: 0,
  y: 0,
  articole: [],
  observatii: "",
};

export default function CalendarCellEditor({
  open,
  dayKey,
  dayLabel,
  slot,
  entry,
  isReadOnly,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const progressEditor = useRef<ProgressEditorState | null>(null);
  const submitting = useRef(false);
  const requestClose = async () => {
    if (submitting.current || saving || progressEditor.current?.saving) return;
    submitting.current = true; setSaving(true); setCloseError('');
    try {
      if (progressEditor.current?.dirty && !await progressEditor.current.save()) {
        setCloseError('Progresul nu a putut fi salvat. Poți reîncerca închiderea.');
        return;
      }
      onClose();
    } catch (error) {
      setCloseError(error instanceof Error ? error.message : 'Progresul nu a putut fi salvat. Fereastra a rămas deschisă.');
    } finally { submitting.current = false; setSaving(false); }
  };
  /** Dacă utilizatorul face click/mousedown în popup și apoi își mișcă cursorul afară (selectare text),
   *  fără acest flag, click-ul de tip "backdrop" de după mouseup poate închide modalul. */
  const ignoreNextBackdropClickRef = useRef(false);
  const legenda = useLegenda();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<OrderHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState("");
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closeError, setCloseError] = useState('');
  const [selected, setSelected] = useState<OrderHit | null>(null);
  const articlePreviewEnabled=useAppFeature('orderArticlePreview');
  const milestonesEnabled=useAppFeature('progressMilestones');
  const [ctrlDown, setCtrlDown] = useState(false);
  const [tip, setTip] = useState<TipState>(emptyTip);
  const hoveredOrder = useRef<string | null>(null);
  const pendingTips = useRef(new Map<string, Promise<OrderPreview>>());
  const hideOrderTip = () => {
    hoveredOrder.current = null;
    setTip(emptyTip);
  };
  const tipCacheRef = useRef<
    Record<string, { articole: string[]; observatii: string; ibee?: string; client?: string; titlu?: string }>
  >({});

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setNotes(entry?.notes || "");
    setColor(entry?.color || "");
    setDone(!!entry?.done);
    hideOrderTip();
    setSelected(
      entry?.expand?.comanda
        ? {
            id: entry.expand.comanda.id,
            ibee_id: entry.expand.comanda.ibee_id,
            numar: entry.expand.comanda.numar,
            client: entry.expand.comanda.client,
            titlu: entry.expand.comanda.titlu,
          }
        : null
    );
    const requests = pendingTips.current;
    const t = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      hoveredOrder.current = null;
      requests.clear();
      tipCacheRef.current = {};
      window.clearTimeout(t);
    };
  }, [open, entry]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") setCtrlDown(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") {
        setCtrlDown(false);
        hideOrderTip();
      }
    };
    const onBlur = () => {
      setCtrlDown(false);
      hideOrderTip();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    hideOrderTip();
    if (term.length < 2) {
      setLoading(false);
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const esc = escapePbFilter(term);
        const res = await pb.collection("comenzi").getList<OrderHit>(1, 12, {
          filter: `status != "anulata" && status != "cerere" && (client ?~ "${esc}" || titlu ?~ "${esc}" || ibee_id ?~ "${esc}" || numar ?~ "${esc}")`,
          sort: "-updated",
          fields: "id,client,titlu,ibee_id,numar",
          requestKey: null,
        });
        if (!cancelled) setResults(res.items);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const showOrderTip = async (e: React.MouseEvent, orderId: string) => {
    if (!articlePreviewEnabled || !e.ctrlKey && !e.metaKey && !ctrlDown) {
      hideOrderTip();
      return;
    }
    if (hoveredOrder.current !== orderId) setTip(emptyTip);
    hoveredOrder.current = orderId;
    let data = tipCacheRef.current[orderId];
    if (!data) {
      const requests = pendingTips.current;
      let request = requests.get(orderId);
      try {
        if (!request) {
          request = pb.collection("comenzi").getOne<OrderPreview>(orderId, {
            fields: "id,ibee_id,numar,client,titlu,descriere,elemente_oferta",
            requestKey: null,
          });
          requests.set(orderId, request);
        }
        const cmd = await request;
        if (requests.get(orderId) !== request) return;
        requests.delete(orderId);
        if (hoveredOrder.current !== orderId) return;
        const articole = Array.isArray(cmd.elemente_oferta)
          ? cmd.elemente_oferta.map((l, idx) => {
              const den = l?.denumire || "—";
              const qty = l?.cantitate != null ? `${l.cantitate} ${l.um || "buc"}` : "";
              const description = String(l?.descriere || "").trim();
              return `${idx + 1}. ${den}${qty ? ` (${qty})` : ""}${description ? `\n${description}` : ""}`;
            })
          : [];
        data = {
          articole,
          observatii: String(cmd.descriere || "").trim(),
          ibee: cmd.ibee_id || cmd.numar,
          client: cmd.client,
          titlu: cmd.titlu,
        };
        tipCacheRef.current[orderId] = data;
      } catch {
        if (requests.get(orderId) !== request) return;
        requests.delete(orderId);
        if (hoveredOrder.current === orderId) hideOrderTip();
        return;
      }
    }
    setTip({
      visible: true,
      x: e.clientX + 14,
      y: e.clientY + 14,
      ibee: data.ibee,
      client: data.client,
      titlu: data.titlu,
      articole: data.articole,
      observatii: data.observatii,
    });
  };

  if (!open) return null;

  const linked = selected || entry?.expand?.comanda;
  const freeText = entry?.text && !entry?.comanda ? entry.text : "";

  const runSave = async (payload: {
    comanda?: string | null;
    text?: string;
    notes?: string;
    color?: string;
    done?: boolean;
  }) => {
    if (isReadOnly || submitting.current) return;
    submitting.current = true; setSaving(true); setCloseError('');
    try {
      if (progressEditor.current && !await progressEditor.current.save()) { setCloseError('Progresul nu a putut fi salvat. Poți reîncerca.'); return; }
      await onSave({ ...payload, done: payload.done ?? done });
      onClose();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la salvare");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const handleEnter = async () => {
    const t = query.trim();
    if (!t) return;
    await runSave({
      comanda: null,
      text: t,
      notes: notes.trim(),
      color,
      done,
    });
  };

  const pickOrder = async (o: OrderHit) => {
    setSelected(o);
    await runSave({
      comanda: o.id,
      text: "",
      notes: notes.trim(),
      color,
      done,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] px-4 bg-black/40"
      onClick={() => {
        if (ignoreNextBackdropClickRef.current) {
          ignoreNextBackdropClickRef.current = false;
          return;
        }
        requestClose();
      }}
    >
      <div
        data-calendar-cell-editor role="dialog" aria-modal="true" aria-label={`${dayLabel} · slot ${slot + 1}`} aria-busy={saving}
        className="w-full max-w-lg max-h-[85dvh] overflow-y-auto overscroll-contain bg-white rounded-none shadow-2xl border border-slate-200"
        onKeyDownCapture={event => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); void requestClose(); }
        }}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={() => {
          ignoreNextBackdropClickRef.current = true;
        }}
      >
        <div data-calendar-cell-header className="sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
          <div>
            <p data-ui-type="calendarWindowHeading" className="text-sm font-bold text-slate-900">
              {dayLabel} · slot {slot + 1}
            </p>
            <p data-ui-type="calendarDate" className="text-xs text-slate-500">{dayKey}</p>
            {saving && <p role="status" className="text-[10px] text-indigo-600">Se salvează…</p>}
            {closeError && <div role="alert" className="mt-1 text-xs text-red-700">{closeError}<button type="button" disabled={saving} onClick={onClose} className="ml-2 underline">Închide fără salvarea progresului</button></div>}
          </div>
          <button type="button" aria-label="Închide fereastra comenzii" disabled={saving} onClick={requestClose} className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 disabled:opacity-40">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {(linked || freeText) && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              {linked ? (
                <div>
                  <p data-ui-type="calendarWindowNumber" className="font-mono text-sm font-bold text-slate-800">
                    #{linked.ibee_id || linked.numar || "—"}
                  </p>
                  <p data-ui-type="calendarWindowClient" className="text-base font-bold text-slate-900">{linked.client || "—"}</p>
                  <p data-ui-type="calendarWindowTitle" className="text-sm text-slate-600">{linked.titlu || "—"}</p>
                  <Link
                    href={`/comenzi/${linked.id}`}
                    className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-blue-600 hover:underline"
                  >
                    <ExternalLink size={12} /> Deschide comanda
                  </Link>
                  <div className="mt-2 empty:hidden"><AdreseFisiere key={linked.id} comanda={linked.id}/></div>
                </div>
              ) : (
                <p className="text-sm font-semibold text-slate-800 whitespace-pre-wrap">{freeText}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Culoare</label>
            <div role="radiogroup" aria-label="Culoare" className="flex flex-wrap gap-1.5">
              {[{ id: '', nume: 'Fără culoare', culoare: '' }, ...legenda].map(c => { const n = c.culoare ? nuante(c.culoare) : FARA_CULOARE, ales = (color || '') === c.id;
                return <button key={c.id || 'none'} type="button" role="radio" aria-checked={ales} disabled={isReadOnly || saving} onClick={() => setColor(c.id)} style={{ background: n.fundal, borderColor: ales ? '#4f46e5' : n.margine, color: n.text }} className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium disabled:opacity-60 ${ales ? 'ring-2 ring-indigo-200' : ''}`}>{c.nume}</button>; })}
            </div>
          </div>

          {milestonesEnabled && linked?.id && <CalendarProgressEditor key={linked.id} target={linked.id} inline readOnly={isReadOnly} onEditorState={state => { progressEditor.current = state; }}/> }

          {!isReadOnly && (
            <>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleEnter();
                    }
                  }}
                  placeholder="Caută comandă (IBEE / client / titlu) sau scrie text + Enter..."
                  className="w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  disabled={saving}
                />
              </div>
              <p className="text-[11px] text-slate-500 -mt-1">
                Click pe rezultat = leagă comanda · <b>Enter</b> = text liber ·{" "}
                <b>Ctrl/⌘ + hover</b> pe rezultat = articole & observații
              </p>

              {loading && <p className="text-xs text-slate-400">Se caută...</p>}
              {results.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {results.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => pickOrder(o)}
                      onMouseMove={(e) => showOrderTip(e, o.id)}
                      onMouseLeave={hideOrderTip}
                      className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition"
                      disabled={saving}
                    >
                      <div className="font-mono text-xs font-bold text-slate-700">#{o.ibee_id || o.numar || "—"}</div>
                      <div className="text-sm font-semibold text-slate-900 truncate">{o.client || "—"}</div>
                      <div className="text-xs text-slate-500 truncate">{o.titlu || "—"}</div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          <div>
            <label className="flex items-center gap-2 cursor-pointer select-none mb-1">
              <input
                type="checkbox"
                checked={done}
                disabled={isReadOnly || saving}
                onChange={(e) => setDone(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="text-sm font-bold text-emerald-800">Marcat ca livrat / terminat</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Observații celulă</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isReadOnly || saving}
              rows={3}
              placeholder="Detalii suplimentare pentru această celulă..."
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 resize-y min-h-[72px]"
            />
          </div>


        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          {entry && !isReadOnly ? (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                if (submitting.current) return;
                if (!confirm("Ștergi conținutul acestei celule?")) return;
                submitting.current = true; setSaving(true);
                try {
                  if (progressEditor.current && !await progressEditor.current.save()) { setCloseError('Progresul nu a putut fi salvat. Poți reîncerca.'); return; }
                  await onDelete();
                  onClose();
                } catch (e) {
                  alert((e instanceof Error && e.message) || "Eroare la ștergere");
                } finally {
                  submitting.current = false;
                  setSaving(false);
                }
              }}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl"
            >
              <Trash2 size={15} /> Șterge
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200"
            >
              Închide
            </button>
            {!isReadOnly && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  runSave({
                    comanda: selected?.id ?? entry?.comanda ?? null,
                    text: selected || entry?.comanda ? "" : entry?.text || query.trim(),
                    notes: notes.trim(),
                    color,
                    done,
                  })
                }
                className="px-4 py-2 rounded-xl text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "..." : "Salvează"}
              </button>
            )}
          </div>
        </div>
      </div>

      {articlePreviewEnabled && tip.visible && (
        <div
          className="fixed z-[90] max-w-sm pointer-events-none rounded-[3px] border border-slate-700 bg-slate-900 text-white shadow-2xl p-3 text-xs"
          style={{
            left: Math.min(tip.x, typeof window !== "undefined" ? window.innerWidth - 340 : tip.x),
            top: Math.min(tip.y, typeof window !== "undefined" ? Math.max(8, window.innerHeight - 460) : tip.y),
          }}
        >
          <div className="font-mono font-bold text-blue-300">#{tip.ibee || "—"}</div>
          <div className="font-bold text-sm mt-0.5">{tip.client || "—"}</div>
          <div className="text-slate-300 mb-2">{tip.titlu || "—"}</div>
          <div className="font-bold text-amber-300 uppercase tracking-wide mb-1">Articole</div>
          {tip.articole.length === 0 ? (
            <p className="text-slate-400 mb-2">Fără articole</p>
          ) : (
            <ul className="mb-2 space-y-2 max-h-[50vh] overflow-hidden">
              {tip.articole.slice(0, 12).map((a, i) => (
                <li key={i} className="whitespace-pre-wrap break-words text-slate-200 leading-snug">
                  {a}
                </li>
              ))}
              {tip.articole.length > 12 && (
                <li className="text-slate-500">… +{tip.articole.length - 12}</li>
              )}
            </ul>
          )}
          <div className="font-bold text-amber-300 uppercase tracking-wide mb-1">Observații</div>
          <p className="text-slate-200 whitespace-pre-wrap leading-snug max-h-28 overflow-hidden">
            {tip.observatii || "—"}
          </p>
        </div>
      )}
    </div>
  );
}
