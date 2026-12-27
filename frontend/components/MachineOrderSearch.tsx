"use client";

import { useEffect, useRef, useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import type { MachineOrder } from "@/lib/machineCalendar";

export type MachineSearchDrag = { machineSearchOrder: MachineOrder };

function SearchResult({ order, busy, day, onAdd, selectOnly }: { order: MachineOrder; busy: boolean; day: string; onAdd: () => void; selectOnly?: boolean }) {
  const disabled = busy || !day || order.status === "livrat";
  const dragged = useRef(false);
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `machine-search:${order.id}:${day}`, data: { machineSearchOrder: order } satisfies MachineSearchDrag, disabled: disabled || selectOnly,
  });
  useEffect(() => { if (isDragging) dragged.current = true; }, [isDragging]);
  return <button ref={setNodeRef} {...attributes} {...listeners} type="button" disabled={disabled}
    onPointerDownCapture={() => { dragged.current = false; }} onKeyDownCapture={() => { dragged.current = false; }}
    title={order.status === "livrat" ? "Comanda este livrată și nu poate fi planificată pentru producție." : selectOnly ? "Selectează comanda" : `Trage pe ziua dorită sau apasă pentru ${day}`}
    style={{ opacity: isDragging ? 0.4 : 1 }}
    className="mt-1 block w-full touch-none cursor-grab border bg-white px-2 py-1.5 text-left font-normal hover:bg-indigo-100 disabled:opacity-40"
    onClick={() => { if (!dragged.current) onAdd(); }}>+ #{order.ibee_id || order.numar || "—"} · {order.client} · {order.titlu}{order.status === "livrat" ? " · Livrată" : ""}</button>;
}

export default function MachineOrderSearch({ day, busy, onSearch, onSchedule, onChoose }: {
  day: string; busy: boolean; onSearch: (query: string) => Promise<MachineOrder[]>;
  onSchedule: (orderId: string) => Promise<void>;
  onChoose?: (order: MachineOrder) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MachineOrder[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (query.trim().length < 2) return;
    let canceled = false;
    const timer = window.setTimeout(() => {
      onSearch(query.trim()).then((items) => { if (!canceled) setResults(items); })
        .catch(() => { if (!canceled) setError("Căutarea comenzilor a eșuat."); })
        .finally(() => { if (!canceled) setSearching(false); });
    }, 250);
    return () => { canceled = true; window.clearTimeout(timer); };
  }, [query, onSearch]);
  return <div className="calendar-task-form text-xs">
    <label className="block">Caută comandă în baza de date
      <input type="search" value={query} placeholder="IBEE, client sau denumire…" className="mt-1 w-full border bg-white p-2 text-xs font-normal"
        onChange={(event) => { setQuery(event.target.value); setResults([]); setError(""); setSearching(event.target.value.trim().length >= 2); }} />
    </label>
    {searching && <p className="mt-1 text-slate-500">Se caută…</p>}
    {error && <p role="alert" className="mt-1 text-red-700">{error}</p>}
    {query.trim().length >= 2 && !searching && !results.length && !error && <p className="mt-1 text-slate-500">Nicio comandă găsită.</p>}
    <div data-calendar-scrollable className="max-h-44 overflow-auto overscroll-contain">
      {results.map((order) => <SearchResult key={order.id} order={order} busy={busy} day={day} selectOnly={!!onChoose} onAdd={async () => {
          try { setError(""); if (onChoose) onChoose(order); else await onSchedule(order.id); setQuery(""); setResults([]); }
          catch (err) { setError(err instanceof Error ? err.message : "Planificarea a eșuat."); }
        }} />)}
    </div>
  </div>;
}
