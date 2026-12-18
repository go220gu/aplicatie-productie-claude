"use client";
import React, { Suspense, useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import pb from "@/lib/pocketbase";
import { CalendarDays, BookMarked, Plus, Trash2, GripVertical, Truck, Download, Calendar, Bookmark, Save, ChevronDown, Settings, Map, RotateCcw } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import QRCode from "qrcode";
import jsPDF from "jspdf";
import { MapAddress, MapRoute, type RouteResult } from "@/components/TransportMap";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

const TABS = [
  { id: "program", label: "Programul zilei", icon: CalendarDays },
  { id: "librarie", label: "Librărie adrese", icon: BookMarked },
] as const;

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const TRANSPORT_STORAGE_KEY = "transport_state";

const TRANSPORT_MAP_HEIGHT_KEY = "transport_program_map_height";

function loadTransportState(): { tab?: string; vehicleId?: string; date?: string; punctPlecare?: string } {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(TRANSPORT_STORAGE_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw);
    return {
      tab: o.tab,
      vehicleId: o.vehicleId,
      date: o.date,
      punctPlecare: o.punctPlecare,
    };
  } catch {
    return {};
  }
}

function saveTransportState(state: { tab?: string; vehicleId?: string; date?: string; punctPlecare?: string }) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TRANSPORT_STORAGE_KEY, JSON.stringify({ ...loadTransportState(), ...state }));
  } catch {}
}

export default function TransportPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-slate-500">Se încarcă transportul…</div>}><TransportWorkspace /></Suspense>;
}

function TransportWorkspace() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["id"]>("program");
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && TABS.some((x) => x.id === tab)) setActiveTab(tab as (typeof TABS)[number]["id"]);
    else setActiveTab("program");
  }, [searchParams]);
  useEffect(() => {
    saveTransportState({ tab: activeTab });
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <Sidebar />
      <main className="min-w-0 px-3 pb-6 pt-16 md:p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><Truck size={22} /></span>
          <div><h1 className="text-2xl font-bold text-slate-800">Transport</h1><p className="text-xs text-slate-500">Livrări și opriri, în ordinea traseului</p></div>
        </div>

        {/* Tab navigation */}
        <nav aria-label="Secțiuni transport" className="mb-4 flex flex-wrap gap-1 border-b border-slate-200 pb-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              onClick={() => { setActiveTab(tab.id); saveTransportState({ tab: tab.id }); }}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`}
            >
              <tab.icon size={18} />
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Tab content */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5 min-h-[400px]">
          {activeTab === "program" && <TabProgramLivrari />}
          {activeTab === "librarie" && <TabLibrarieAdrese />}
        </div>
      </main>
    </div>
  );
}

function TabProgramLivrari() {
  const searchParams = useSearchParams();
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(() => loadTransportState().vehicleId || "");
  const [currentDate, setCurrentDate] = useState(() => { const d = loadTransportState().date; return d ? new Date(d) : new Date(); });
  const [entries, setEntries] = useState<any[]>([]);
  const [showVehiclesModal, setShowVehiclesModal] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showAddOrderModal, setShowAddOrderModal] = useState(false);
  const [showMiscModal, setShowMiscModal] = useState(false);
  const [showWeekPreview, setShowWeekPreview] = useState(false);
  const [saveToLibraryEntry, setSaveToLibraryEntry] = useState<any>(null);
  const [punctPlecare, setPunctPlecare] = useState(() => loadTransportState().punctPlecare || "");
  const [programRouteStats, setProgramRouteStats] = useState<RouteResult>({ distanceText: "—", durationText: "—", legs: [] });
  const [savingProgram, setSavingProgram] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [mapHeight, setMapHeight] = useState(() => {
    if (typeof window === "undefined") return 320;
    try {
      const v = parseInt(localStorage.getItem(TRANSPORT_MAP_HEIGHT_KEY) || "320", 10);
      return Number.isNaN(v) ? 320 : Math.max(150, Math.min(700, v));
    } catch { return 320; }
  });
  useEffect(() => {
    saveTransportState({ ...loadTransportState(), vehicleId: selectedVehicleId, date: toLocalDateStr(currentDate), punctPlecare });
  }, [selectedVehicleId, currentDate, punctPlecare]);

  const dateStr = toLocalDateStr(currentDate);

  const loadVehicles = useCallback(() => {
    pb.collection("transport_vehicles").getFullList({ sort: "alias", requestKey: null }).then((list) => setVehicles(Array.isArray(list) ? list : [])).catch(() => setVehicles([]));
  }, []);
  const loadEntries = useCallback(async () => {
    if (!selectedVehicleId) { setEntries([]); return; }
    const filterByVehicle = `vehicle_id="${selectedVehicleId}"`;
    const filterFull = `${filterByVehicle} && data="${dateStr}"`;
    try {
      let list = await pb.collection("transport_program_entries").getFullList({
        filter: filterFull,
        sort: "ordine",
        requestKey: null,
        query: { expand: "comanda_id" },
      });
      if (!Array.isArray(list)) list = [];
      if (list.length === 0) {
        const allForVehicle = await pb.collection("transport_program_entries").getFullList({ filter: filterByVehicle, sort: "ordine", requestKey: null }).catch(() => []);
        const filtered = (Array.isArray(allForVehicle) ? allForVehicle : []).filter(
          (e: any) => e.data === dateStr || (e.data && String(e.data).startsWith(dateStr))
        );
        filtered.sort((a: any, b: any) => (a.ordine ?? 0) - (b.ordine ?? 0));
        const ids = [...new Set(filtered.map((e: any) => e.comanda_id).filter(Boolean))];
        if (ids.length > 0) {
          const comenzi = await Promise.all(ids.map((id: string) => pb.collection("comenzi").getOne(id, { fields: "id,ibee_id,client,titlu" }).catch(() => null)));
          const comandaMap = Object.fromEntries(comenzi.filter(Boolean).map((c: any) => [c.id, c]));
          filtered.forEach((e: any) => { if (e.comanda_id && comandaMap[e.comanda_id]) (e as any).expand = { comanda_id: comandaMap[e.comanda_id] }; });
        }
        setEntries(filtered);
      } else {
        setEntries(list);
      }
    } catch (e: any) {
      if (e?.status === 400) {
        try {
          const list = await pb.collection("transport_program_entries").getFullList({ filter: filterFull, sort: "ordine", requestKey: null });
          const arr = Array.isArray(list) ? list : [];
          const ids = [...new Set(arr.map((e: any) => e.comanda_id).filter(Boolean))];
          if (ids.length > 0) {
            const comenzi = await Promise.all(ids.map((id: string) => pb.collection("comenzi").getOne(id, { fields: "id,ibee_id,client,titlu" }).catch(() => null)));
            const comandaMap = Object.fromEntries(comenzi.filter(Boolean).map((c: any) => [c.id, c]));
            arr.forEach((e: any) => { if (e.comanda_id && comandaMap[e.comanda_id]) (e as any).expand = { comanda_id: comandaMap[e.comanda_id] }; });
          }
          setEntries(arr);
        } catch (_) {
          setEntries([]);
        }
      } else {
        console.error("[Program livrari] Eroare la încărcare:", e?.status, e?.message, "filter:", filterFull);
        setEntries([]);
      }
    }
  }, [selectedVehicleId, dateStr]);

  useEffect(() => { loadVehicles(); }, [loadVehicles]);
  useEffect(() => { loadEntries(); }, [loadEntries]);
  const addedFromUrl = React.useRef(false);
  useEffect(() => {
    const c = searchParams.get("comanda");
    if (!c || !selectedVehicleId || addedFromUrl.current) return;
    addedFromUrl.current = true;
    pb.collection("transport_program_entries").getFullList({ filter: `vehicle_id="${selectedVehicleId}" && data="${dateStr}" && comanda_id="${c}"` }).then((existing) => {
      if (existing.length > 0) return loadEntries();
      return pb.collection("transport_program_entries").getFullList({ filter: `vehicle_id="${selectedVehicleId}" && data="${dateStr}"` }).then((list) => {
        const maxOrd = list.length ? Math.max(...list.map((e: any) => e.ordine ?? 0)) : -1;
        return pb.collection("transport_program_entries").create({ vehicle_id: selectedVehicleId, data: dateStr, ordine: maxOrd + 1, comanda_id: c, adresa: "" }).then(loadEntries);
      });
    }).catch(() => {});
  }, [searchParams.get("comanda"), selectedVehicleId, dateStr, loadEntries]);

  const changeDate = (delta: number) => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + delta);
    setCurrentDate(d);
  };

  const updateEntryOrdine = async (entryId: string, newOrdine: number) => {
    try {
      await pb.collection("transport_program_entries").update(entryId, { ordine: newOrdine });
      loadEntries();
    } catch (e) { console.error(e); }
  };

  const updateEntryAdresa = async (entryId: string, adresa: string) => {
    try {
      await pb.collection("transport_program_entries").update(entryId, { adresa });
      setEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, adresa } : e)));
    } catch (e) { console.error(e); }
  };

  const deleteEntry = async (id: string) => {
    if (!confirm("Ești sigur?")) return;
    try {
      await pb.collection("transport_program_entries").delete(id);
      loadEntries();
    } catch (e) { console.error(e); }
  };

  const handleAddOrder = async (comandaId: string) => {
    if (!selectedVehicleId) return;
    try {
      let adresa = "";
      try {
        const comanda = await pb.collection("comenzi").getOne(comandaId, { fields: "info_livrare,info_montaj,montaj,livrare_curier" });
        if (comanda.montaj && comanda.info_montaj) adresa = String(comanda.info_montaj).trim();
        else if (comanda.info_livrare && String(comanda.info_livrare).trim() !== "RIDICARE") adresa = String(comanda.info_livrare).trim();
        else adresa = "";
      } catch (_) {}
      const opts = { filter: `vehicle_id="${selectedVehicleId}" && data="${dateStr}"` };
      const list = await pb.collection("transport_program_entries").getFullList(opts).catch(() => []);
      const maxOrd = list.length ? Math.max(...list.map((e: any) => e.ordine ?? 0)) : -1;
      await pb.collection("transport_program_entries").create({ vehicle_id: selectedVehicleId, data: dateStr, ordine: maxOrd + 1, comanda_id: comandaId, adresa });
      setShowAddOrderModal(false);
      await loadEntries();
    } catch (e: any) {
      console.error("Adaugare comandă în program:", e);
      const msg = e?.message || e?.data?.message || String(e);
      alert("Nu s-a putut adăuga comanda în program.\n\n" + (msg || "Verifică în PocketBase: colecția transport_program_entries și relația comanda_id → comenzi."));
    }
  };

  const handleAddMisc = async (titlu: string, adresa: string) => {
    if (!selectedVehicleId || !titlu.trim() || !adresa.trim()) return;
    const list = await pb.collection("transport_program_entries").getFullList({ filter: `vehicle_id="${selectedVehicleId}" && data="${dateStr}"` }).catch(() => []);
    const maxOrd = list.length ? Math.max(...list.map((e: any) => e.ordine ?? 0)) : -1;
    await pb.collection("transport_program_entries").create({ vehicle_id: selectedVehicleId, data: dateStr, ordine: maxOrd + 1, titlu: titlu.trim(), adresa: adresa.trim() });
    loadEntries();
    setShowMiscModal(false);
  };

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const safeEntries = Array.isArray(entries) ? entries : [];
    const oldIndex = safeEntries.findIndex((e) => e.id === active.id);
    const newIndex = safeEntries.findIndex((e) => e.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(safeEntries, oldIndex, newIndex);
    setEntries(reordered);
    reordered.forEach((entry, i) => updateEntryOrdine(entry.id, i));
  };

  const saveProgram = async () => {
    if (!selectedVehicleId) return;
    setSavingProgram(true);
    try {
      const sorted = [...safeEntries].sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
      for (let i = 0; i < sorted.length; i++) {
        await pb.collection("transport_program_entries").update(sorted[i].id, { ordine: i, adresa: sorted[i].adresa || "" });
      }
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } catch (e) {
      console.error(e);
      alert("Eroare la salvare.");
    } finally {
      setSavingProgram(false);
    }
  };

  const mapResizeRef = React.useRef<{ startY: number; startH: number } | null>(null);
  const handleMapResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    mapResizeRef.current = { startY: e.clientY, startH: mapHeight };
    const onMove = (e2: MouseEvent) => {
      if (!mapResizeRef.current) return;
      const dy = e2.clientY - mapResizeRef.current.startY;
      const next = Math.max(150, Math.min(700, mapResizeRef.current.startH + dy));
      setMapHeight(next);
    };
    const onUp = () => {
      mapResizeRef.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };
  const persistMapHeight = useCallback(() => {
    try { localStorage.setItem(TRANSPORT_MAP_HEIGHT_KEY, String(mapHeight)); } catch {}
  }, [mapHeight]);
  useEffect(() => { persistMapHeight(); }, [mapHeight, persistMapHeight]);

  const selectedVehicle = Array.isArray(vehicles) ? vehicles.find((v) => v.id === selectedVehicleId) : null;
  const safeEntries = Array.isArray(entries) ? entries : [];
  const sortedEntries = [...safeEntries].sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
  const dndSensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-800">Programul zilei</h2>
        <TransportTools onVehicles={() => setShowVehiclesModal(true)} />
      </div>
      <div className="flex flex-wrap gap-3 items-center rounded-xl border border-slate-200 bg-slate-50 p-3">
        <label className="min-w-0 flex-1 space-y-1 text-xs font-semibold text-slate-500 sm:max-w-xs">Mașină
        <select aria-label="Mașina pentru program" value={selectedVehicleId} onChange={(e) => setSelectedVehicleId(e.target.value)} className="w-full min-w-0 border border-slate-300 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-800">
          <option value="">— Alege mașina —</option>
          {(Array.isArray(vehicles) ? vehicles : []).map((v) => (
            <option key={v.id} value={v.id}>{v.alias || v.nume || v.id}</option>
          ))}
        </select>
        </label>
        <div className="flex items-center gap-1 self-end rounded-lg border border-slate-200 bg-white p-1">
          <button type="button" aria-label="Ziua anterioară" onClick={() => changeDate(-1)} className="rounded-md px-2 py-1.5 text-slate-500 hover:bg-slate-100">←</button>
          <div className="min-w-[100px] px-2 text-center"><div className="text-[10px] font-semibold text-slate-500">{dateStr === toLocalDateStr(new Date()) ? 'Azi' : 'Data programului'}</div><time dateTime={dateStr} className="text-sm font-bold text-slate-800">{currentDate.toLocaleDateString('ro-RO')}</time></div>
          <button type="button" aria-label="Ziua următoare" onClick={() => changeDate(1)} className="rounded-md px-2 py-1.5 text-slate-500 hover:bg-slate-100">→</button>
        </div>
      </div>
      {(selectedVehicleId || dateStr !== toLocalDateStr(new Date())) && <div aria-label="Filtre active transport" className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><span>Filtre active:</span>{selectedVehicleId && <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-1 text-indigo-700">Mașină: {selectedVehicle?.alias || selectedVehicle?.nume || selectedVehicleId}</span>}<span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">Data: {currentDate.toLocaleDateString('ro-RO')}</span><button type="button" title="Revine la ziua curentă și elimină selecția mașinii. Punctul de plecare este păstrat." onClick={() => { setSelectedVehicleId(''); setCurrentDate(new Date()); }} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100"><RotateCcw size={12} />Resetează filtrele</button></div>}

      {selectedVehicleId ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowAddOrderModal(true)} className="px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700">+ Adaugă comandă</button>
            <button type="button" onClick={() => setShowMiscModal(true)} className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50">+ Altă oprire</button>
            <button type="button" onClick={() => setShowWeekPreview(true)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center gap-1"><Calendar size={16} /> Preview săptămână</button>
            <button type="button" onClick={saveProgram} disabled={savingProgram} className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 flex items-center gap-1 disabled:opacity-50">
              <Save size={16} /> {savedFeedback ? "Salvat!" : savingProgram ? "Se salvează..." : "Salvează program"}
            </button>
            <ExportPdfButton vehicle={selectedVehicle ?? undefined} date={currentDate} entries={safeEntries} />
            <button type="button" aria-expanded={showMap} aria-controls="transport-route-panel" onClick={() => setShowMap(value => !value)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><Map size={16} />{showMap ? 'Ascunde harta' : 'Arată harta'}</button>
          </div>

          <div className={`grid min-w-0 grid-cols-1 gap-4 ${showMap ? 'xl:grid-cols-2' : ''}`}>
            <section aria-label="Opririle programului" className="min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <h3 className="text-sm font-semibold text-slate-700">Opriri în program <span className="ml-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{safeEntries.length}</span></h3>
                <button type="button" onClick={() => loadEntries()} className="text-xs text-teal-600 hover:underline">Reîncarcă</button>
              </div>
              <div className="mb-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-xs font-bold text-emerald-700 uppercase mb-1">Punct de plecare</div>
                <AddressAutocomplete value={punctPlecare} onChange={setPunctPlecare} placeholder="Adresă plecare – librărie sau Google" className="w-full border border-emerald-200 rounded px-2 py-1.5 text-sm" />
              </div>
              <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={sortedEntries.map((e) => e.id)} strategy={verticalListSortingStrategy}>
                  <ul className="space-y-2">
                    {sortedEntries.map((entry) => (
                      <ProgramEntryRow key={entry.id} entry={entry} onUpdateAdresa={updateEntryAdresa} onDelete={deleteEntry} onSaveToLibrary={() => setSaveToLibraryEntry(entry)} />
                    ))}
                  </ul>
                  {!sortedEntries.length && <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">Nu există opriri pentru această mașină în ziua selectată. Adaugă o comandă sau o altă oprire.</div>}
                </SortableContext>
              </DndContext>
            </section>
            {showMap && <section id="transport-route-panel" aria-label="Harta traseului" className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-slate-600">Previzualizare traseu</label>
                <span className="text-xs text-slate-400 cursor-ns-resize select-none" onMouseDown={handleMapResizeStart} title="Trage pentru a redimensiona">↕ Redimensionează</span>
              </div>
              <div style={{ height: mapHeight }} className="w-full rounded-xl border border-slate-200 overflow-hidden">
                <MapRoute
                  addresses={[punctPlecare, ...sortedEntries.map((e) => e.adresa || "")].map((a) => a.trim()).filter(Boolean)}
                  className="w-full h-full min-h-[150px]"
                  onRouteResult={setProgramRouteStats}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                <span className="bg-slate-100 px-3 py-1.5 rounded-lg font-medium">Total: {programRouteStats.distanceText}</span>
                <span className="bg-slate-100 px-3 py-1.5 rounded-lg font-medium">Timp: {programRouteStats.durationText}</span>
              </div>
              {programRouteStats.legs.length > 0 && (
                <div className="mt-2 p-2 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                  <div className="font-bold text-slate-600 mb-1">Din punct în punct:</div>
                  <ul className="space-y-0.5">
                    {programRouteStats.legs.map((leg, i) => (
                      <li key={i}>{leg.from} → {leg.to}: <strong>{leg.distanceText}</strong></li>
                    ))}
                  </ul>
                </div>
              )}
            </section>}
          </div>
        </>
      ) : <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">Alege o mașină pentru a vedea programul zilei. Mașinile se configurează din meniul Administrare.</div>}

      {showVehiclesModal && <VehiclesModal vehicles={vehicles} onClose={() => setShowVehiclesModal(false)} onSave={loadVehicles} />}
      {showAddOrderModal && <AddOrderModal onClose={() => setShowAddOrderModal(false)} onSelect={handleAddOrder} />}
      {showMiscModal && <MiscTaskModal onClose={() => setShowMiscModal(false)} onSave={handleAddMisc} />}
      {showWeekPreview && selectedVehicleId && <WeekPreviewModal vehicleId={selectedVehicleId} vehicle={selectedVehicle} onClose={() => setShowWeekPreview(false)} />}
      {saveToLibraryEntry && <SaveToLibraryModal entry={saveToLibraryEntry} onClose={() => setSaveToLibraryEntry(null)} />}
    </div>
  );
}

function TransportTools({ onVehicles }: { onVehicles: () => void }) {
  const details = React.useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (!details.current?.contains(event.target as Node) && details.current) details.current.open = false; };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  return <details ref={details} className="relative" onKeyDown={event => { if (event.key === 'Escape' && details.current) { event.preventDefault(); details.current.open = false; details.current.querySelector('summary')?.focus(); } }}>
    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Settings size={14} />Administrare<ChevronDown size={13} /></summary>
    <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"><button type="button" onClick={() => { if (details.current) details.current.open = false; onVehicles(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Truck size={15} />Administrare mașini</button></div>
  </details>;
}

function SaveToLibraryModal({ entry, onClose }: { entry: any; onClose: () => void }) {
  const [alias, setAlias] = useState("");
  const [adresa, setAdresa] = useState(entry?.adresa || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setAdresa(entry?.adresa || ""); }, [entry?.id, entry?.adresa]);
  const handleSave = async () => {
    if (!alias.trim() || !adresa.trim()) return;
    setSaving(true);
    try {
      await pb.collection("transport_address_library").create({ alias: alias.trim(), adresa: adresa.trim() });
      onClose();
    } catch (e) {
      console.error(e);
      alert("Eroare la salvare.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-4">Salvare în librărie</h3>
        <label className="block text-sm font-medium text-slate-600 mb-1">Adresă</label>
        <AddressAutocomplete value={adresa} onChange={setAdresa} placeholder="Adresă" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3" />
        <label className="block text-sm font-medium text-slate-600 mb-1">Previzualizare</label>
        <MapAddress address={adresa} className="w-full h-40 rounded-xl border border-slate-200 mb-3" />
        <label className="block text-sm font-medium text-slate-600 mb-1">Alias</label>
        <input type="text" placeholder="ex: Sediu client X" value={alias} onChange={(e) => setAlias(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-4" />
        <div className="flex gap-2">
          <button type="button" onClick={handleSave} disabled={saving || !alias.trim() || !adresa.trim()} className="flex-1 py-2 bg-teal-600 text-white rounded-lg font-medium text-sm disabled:opacity-50">Salvează</button>
          <button type="button" onClick={onClose} className="flex-1 py-2 border rounded-lg">Anulare</button>
        </div>
      </div>
    </div>
  );
}

function ProgramEntryRow({ entry, onUpdateAdresa, onDelete, onSaveToLibrary }: { entry: any; onUpdateAdresa: (id: string, adresa: string) => void; onDelete: (id: string) => void; onSaveToLibrary: () => void }) {
  const [localAdresa, setLocalAdresa] = useState(entry.adresa || "");
  useEffect(() => { setLocalAdresa(entry.adresa || ""); }, [entry.id, entry.adresa]);
  const isMisc = !!entry.titlu;
  const comanda = entry.expand?.comanda_id;
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: entry.id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <li ref={setNodeRef} style={style} className="flex items-start gap-2 p-3 bg-white border border-slate-200 rounded-lg hover:border-slate-300">
      <button type="button" {...attributes} {...listeners} className="p-1 text-slate-400 cursor-grab active:cursor-grabbing mt-0.5"><GripVertical size={18} /></button>
      <div className="flex-1 min-w-0">
        {isMisc ? (
          <div className="font-medium text-amber-800">Misc: {entry.titlu}</div>
        ) : comanda ? (
          <div><span className="font-medium text-slate-800">#{comanda.ibee_id ?? "?"} {comanda.client ?? ""}</span> <span className="text-slate-500 text-sm">– {comanda.titlu ?? ""}</span></div>
        ) : (
          <div className="text-slate-500">Comandă #{entry.comanda_id}</div>
        )}
        <div className="mt-1">
          <AddressAutocomplete
            value={localAdresa}
            onChange={(addr) => {
              setLocalAdresa(addr);
              onUpdateAdresa(entry.id, addr);
            }}
            placeholder="Adresă livrare – librărie sau Google"
            className="w-full border border-slate-200 rounded px-2 py-1 text-sm"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <button type="button" onClick={() => onDelete(entry.id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded" title="Șterge"><Trash2 size={16} /></button>
        <button type="button" onClick={onSaveToLibrary} className="text-teal-600 hover:bg-teal-50 p-1.5 rounded" title="Salvare în librărie"><Bookmark size={16} /></button>
      </div>
    </li>
  );
}

function VehiclesModal({ vehicles, onClose, onSave }: { vehicles: any[]; onClose: () => void; onSave: () => void }) {
  const [alias, setAlias] = useState("");
  const [tipMasina, setTipMasina] = useState("");
  const [sofer, setSofer] = useState("");
  const [nrInmatriculare, setNrInmatriculare] = useState("");
  const [saving, setSaving] = useState(false);
  const handleCreate = async () => {
    if (!alias.trim()) return;
    setSaving(true);
    try {
      await pb.collection("transport_vehicles").create({ alias: alias.trim(), tip_masina: tipMasina.trim(), sofer: sofer.trim(), nr_inmatriculare: nrInmatriculare.trim() });
      setAlias(""); setTipMasina(""); setSofer(""); setNrInmatriculare("");
      onSave();
    } catch (e) { console.error(e); alert("Eroare."); } finally { setSaving(false); }
  };
  const handleDelete = async (id: string) => {
    if (!confirm("Ștergi mașina?")) return;
    try {
      await pb.collection("transport_vehicles").delete(id);
      onSave();
    } catch (e) { console.error(e); }
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-800 mb-4">Definire mașini</h3>
        <div className="space-y-3 mb-4">
          <input type="text" placeholder="Alias (nume afișat)" value={alias} onChange={(e) => setAlias(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          <input type="text" placeholder="Tip mașină" value={tipMasina} onChange={(e) => setTipMasina(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          <input type="text" placeholder="Șofer" value={sofer} onChange={(e) => setSofer(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          <input type="text" placeholder="Număr înmatriculare" value={nrInmatriculare} onChange={(e) => setNrInmatriculare(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
          <button type="button" onClick={handleCreate} disabled={saving} className="w-full py-2 bg-teal-600 text-white rounded-lg font-medium text-sm">Adaugă mașină</button>
        </div>
        <ul className="divide-y max-h-48 overflow-y-auto">
          {vehicles.map((v) => (
            <li key={v.id} className="py-2 flex justify-between items-center">
              <span className="font-medium">{v.alias || v.id}</span>
              <button type="button" onClick={() => handleDelete(v.id)} className="text-red-500 text-sm">Șterge</button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="mt-4 w-full py-2 border rounded-lg font-medium">Închide</button>
      </div>
    </div>
  );
}

function AddOrderModal({ onClose, onSelect }: { onClose: () => void; onSelect: (comandaId: string) => void }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    pb.collection("comenzi").getFullList({ filter: 'in_productie = true && status != "livrat"', sort: "-created", fields: "id,ibee_id,client,titlu" }).then(setOrders).catch(() => setOrders([]));
  }, []);
  const filtered = q.trim() ? orders.filter((o) => (o.client || "").toLowerCase().includes(q.toLowerCase()) || (o.titlu || "").toLowerCase().includes(q.toLowerCase()) || (o.ibee_id || "").toString().includes(q)) : orders.slice(0, 30);
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col p-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-2">Adaugă comandă</h3>
        <input type="text" placeholder="Caută client / titlu / IBEE..." value={q} onChange={(e) => setQ(e.target.value)} className="border rounded-lg px-3 py-2 text-sm mb-2" />
        <ul className="flex-1 overflow-y-auto space-y-1">
          {filtered.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => onSelect(o.id)} className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 border border-slate-100">
                <span className="font-medium">{o.client}</span> <span className="text-slate-500 text-sm">– {o.titlu}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="mt-2 py-2 border rounded-lg w-full">Închide</button>
      </div>
    </div>
  );
}

function MiscTaskModal({ onClose, onSave }: { onClose: () => void; onSave: (titlu: string, adresa: string) => void }) {
  const [titlu, setTitlu] = useState("");
  const [adresa, setAdresa] = useState("");
  const [adresaForMap, setAdresaForMap] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAdresaForMap(adresa), 400);
    return () => clearTimeout(t);
  }, [adresa]);
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-4">Task misc (cumpărături etc.)</h3>
        <label className="block text-sm font-medium text-slate-600 mb-1">Titlu</label>
        <input type="text" placeholder="ex: Cumpărături" value={titlu} onChange={(e) => setTitlu(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3" />
        <label className="block text-sm font-medium text-slate-600 mb-1">Adresă</label>
        <AddressAutocomplete value={adresa} onChange={setAdresa} placeholder="Caută în librărie sau tastează pentru Google..." className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3" />
        <label className="block text-sm font-medium text-slate-600 mb-1">Previzualizare hartă</label>
        <MapAddress address={adresaForMap} className="w-full h-40 rounded-xl border border-slate-200 mb-4" />
        <div className="flex gap-2">
          <button type="button" onClick={() => onSave(titlu, adresa)} disabled={!titlu.trim() || !adresa.trim()} className="flex-1 py-2 bg-amber-600 text-white rounded-lg font-medium text-sm">Adaugă</button>
          <button type="button" onClick={onClose} className="flex-1 py-2 border rounded-lg">Anulare</button>
        </div>
      </div>
    </div>
  );
}

function WeekPreviewModal({ vehicleId, vehicle, onClose }: { vehicleId: string; vehicle: any; onClose: () => void }) {
  const [days, setDays] = useState<{ date: string; entries: any[] }[]>([]);
  useEffect(() => {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const dates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      dates.push(toLocalDateStr(d));
    }
    const attachComenzi = (allEntries: any[]) => {
        const ids = [...new Set((allEntries || []).map((e: any) => e.comanda_id).filter(Boolean))];
        if (ids.length === 0) return Promise.resolve(allEntries);
        return Promise.all(ids.map((id: string) => pb.collection("comenzi").getOne(id, { fields: "id,ibee_id,client,titlu" }).catch(() => null))).then((comenzi) => {
          const map = Object.fromEntries(comenzi.filter(Boolean).map((c: any) => [c.id, c]));
          return (allEntries || []).map((e: any) => {
            if (e.comanda_id && map[e.comanda_id] && !e.expand?.comanda_id) {
              return { ...e, expand: { ...e.expand, comanda_id: map[e.comanda_id] } };
            }
            return e;
          });
        });
      };
    pb.collection("transport_program_entries")
      .getFullList({ filter: `vehicle_id="${vehicleId}"`, sort: "data,ordine", requestKey: null, expand: "comanda_id" })
      .then((allEntries: any[]) => attachComenzi(allEntries || []))
      .then((allEntries: any[]) => {
        const byDate = dates.map((date) => ({
          date,
          entries: (allEntries || []).filter(
            (e: any) => e.data === date || (e.data && String(e.data).startsWith(date))
          ).sort((a: any, b: any) => (a.ordine ?? 0) - (b.ordine ?? 0)),
        }));
        setDays(byDate);
      })
      .catch(() => {
        pb.collection("transport_program_entries")
          .getFullList({ filter: `vehicle_id="${vehicleId}"`, sort: "data,ordine", requestKey: null })
          .then((allEntries: any[]) => attachComenzi(allEntries || []))
          .then((allEntries: any[]) => {
            const byDate = dates.map((date) => ({
              date,
              entries: (allEntries || []).filter(
                (e: any) => e.data === date || (e.data && String(e.data).startsWith(date))
              ).sort((a: any, b: any) => (a.ordine ?? 0) - (b.ordine ?? 0)),
            }));
            setDays(byDate);
          })
          .catch(() => setDays(dates.map((date) => ({ date, entries: [] }))));
      });
  }, [vehicleId]);
  const entryLabel = (e: any) => {
    if (e.titlu) return `Misc: ${e.titlu}`;
    const c = e.expand?.comanda_id;
    if (c) return `#${c.ibee_id ?? "?"} ${c.client ?? ""} – ${c.titlu ?? ""}`;
    return `#${e.comanda_id}`;
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <h3 className="p-4 font-bold text-slate-800">Săptămâna în curs – {vehicle?.alias || vehicleId}</h3>
        <div className="overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {days.map(({ date, entries }) => (
            <div key={date} className="border rounded-lg p-3 bg-slate-50">
              <div className="font-bold text-slate-700 mb-2">{new Date(date + "T12:00:00").toLocaleDateString("ro-RO", { weekday: "short", day: "numeric", month: "short" })}</div>
              <ul className="space-y-1 text-sm">
                {entries.length === 0 ? <li className="text-slate-400">—</li> : entries.map((e: any) => (
                  <li key={e.id}>{entryLabel(e)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <button type="button" onClick={onClose} className="m-4 py-2 border rounded-lg w-full">Închide</button>
      </div>
    </div>
  );
}

/** Elimina diacriticele pentru afisare corecta in PDF (font fara diacritice). */
function pdfText(s: string): string {
  if (!s) return s;
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ă/g, "a").replace(/Ă/g, "A").replace(/â/g, "a").replace(/Â/g, "A")
    .replace(/î/g, "i").replace(/Î/g, "I").replace(/ș/g, "s").replace(/Ș/g, "S")
    .replace(/ț/g, "t").replace(/Ț/g, "T");
}

function ExportPdfButton({ vehicle, date, entries }: { vehicle: any; date: Date; entries: any[] }) {
  const [loading, setLoading] = useState(false);
  const exportPdf = async () => {
    if (!vehicle) return;
    setLoading(true);
    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const margin = 14;
      const inner = 5;
      const pageW = doc.internal.pageSize.getWidth();
      const boxW = pageW - margin * 2;
      const radius = 3;
      let y = 18;

      const headerPadTop = 6;
      const headerPadBottom = 6;
      const headerBoxTop = y - headerPadTop;
      const headerLeft = margin + inner;
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text(pdfText(`Program livrari – ${vehicle.alias || vehicle.id}`), headerLeft, y);
      y += 8;
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(pdfText(`Data: ${date.toLocaleDateString("ro-RO")}`), headerLeft, y);
      if (vehicle.tip_masina) doc.text(pdfText(`Tip: ${vehicle.tip_masina}`), headerLeft, y + 5);
      if (vehicle.sofer) doc.text(pdfText(`Sofer: ${vehicle.sofer}`), headerLeft, y + 10);
      if (vehicle.nr_inmatriculare) doc.text(pdfText(`Nr. inmatriculare: ${vehicle.nr_inmatriculare}`), headerLeft, y + 15);
      y += 28;
      const headerBoxBottom = y + headerPadBottom;
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, headerBoxTop, boxW, headerBoxBottom - headerBoxTop, radius, radius, "S");
      y = headerBoxBottom + 10;

      const lineH = 8;
      const qrSize = 18;
      const padTop = 8;
      const padBottom = 8;
      const gapBetween = 8;
      const rowLeft = margin + inner;
      const sorted = [...entries].sort((a, b) => (a.ordine ?? 0) - (b.ordine ?? 0));
      for (let i = 0; i < sorted.length; i++) {
        const e = sorted[i];
        const label = e.titlu ? `Misc: ${e.titlu}` : e.expand?.comanda_id ? `#${e.expand.comanda_id.ibee_id ?? "?"} ${e.expand.comanda_id.client} – ${e.expand.comanda_id.titlu}` : `Comanda #${e.comanda_id}`;
        const addr = e.adresa || "";
        const url = addr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}` : "";
        if (y > 250) { doc.addPage(); y = 20; }
        const rowY0 = y;
        y += padTop;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(pdfText(`${i + 1}. ${label.substring(0, 60)}`), rowLeft, y);
        y += lineH;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(pdfText(addr || "(fara adresa)"), rowLeft, y);
        y += lineH;
        if (url) {
          try {
            const dataUrl = await QRCode.toDataURL(url, { width: 120, margin: 0 });
            doc.addImage(dataUrl, "PNG", rowLeft, y - 2, qrSize, qrSize);
          } catch (_) {}
          y += qrSize + 4;
        }
        y += padBottom;
        doc.setDrawColor(220, 220, 220);
        doc.setLineWidth(0.2);
        doc.roundedRect(margin, rowY0, boxW, y - rowY0, radius, radius, "S");
        y += gapBetween;
      }
      doc.save(`Program_${(vehicle.alias || vehicle.id).replace(/\s/g, "_")}_${toLocalDateStr(date)}.pdf`);
    } catch (e) {
      console.error(e);
      alert("Eroare la export PDF.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <button type="button" onClick={exportPdf} disabled={loading} className="px-3 py-2 bg-slate-700 text-white rounded-lg text-sm font-medium hover:bg-slate-800 flex items-center gap-1 disabled:opacity-50">
      <Download size={16} /> {loading ? "..." : "Export PDF"}
    </button>
  );
}

function TabLibrarieAdrese() {
  const [list, setList] = useState<any[]>([]);
  const [alias, setAlias] = useState("");
  const [adresa, setAdresa] = useState("");
  const [adresaForMap, setAdresaForMap] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => {
    pb.collection("transport_address_library").getFullList({ sort: "alias" }).then(setList).catch(() => setList([]));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setTimeout(() => setAdresaForMap(adresa.trim()), 500);
    return () => clearTimeout(t);
  }, [adresa]);
  const handleSave = async () => {
    if (!alias.trim() || !adresa.trim()) return;
    setSaving(true);
    try {
      await pb.collection("transport_address_library").create({ alias: alias.trim(), adresa: adresa.trim() });
      setAlias(""); setAdresa(""); setAdresaForMap(""); load();
    } catch (e) {
      console.error(e); alert("Eroare la salvare.");
    } finally { setSaving(false); }
  };
  const handleDelete = async (id: string) => {
    if (!confirm("Ștergi această adresă?")) return;
    try {
      await pb.collection("transport_address_library").delete(id);
      load();
    } catch (e) {
      console.error(e); alert("Eroare la ștergere.");
    }
  };
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-800">Librarie Adrese</h2>
      <p className="text-sm text-slate-600">Salvează adrese sub un alias pentru a le refolosi în Program livrari.</p>
      <div className="flex gap-2 flex-wrap items-end">
        <input type="text" placeholder="Alias (ex: Sediu client X)" value={alias} onChange={(e) => setAlias(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-48" />
        <div className="flex-1 min-w-[200px]">
          <AddressAutocomplete value={adresa} onChange={setAdresa} placeholder="Adresă completă – librărie sau Google" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="px-4 py-2 bg-teal-600 text-white rounded-lg font-medium text-sm hover:bg-teal-700 disabled:opacity-50 flex items-center gap-1">
          <Plus size={16} /> {saving ? "..." : "Salvează"}
        </button>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-600 mb-1">Previzualizare hartă – verifică că adresa e corectă înainte de Salvează</label>
        <MapAddress address={adresaForMap} className="w-full h-56 rounded-xl border border-slate-200" />
      </div>
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-slate-50 px-4 py-2 text-xs font-bold text-slate-500 uppercase">Adrese salvate</div>
        {list.length === 0 ? (
          <div className="p-4 text-slate-400 text-sm">Nicio adresă salvată. Adaugă mai sus.</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((item) => (
              <li key={item.id} className="px-4 py-3 flex justify-between items-center gap-2 hover:bg-slate-50">
                <div>
                  <span className="font-medium text-slate-800">{item.alias}</span>
                  <span className="text-slate-500 text-sm ml-2">{item.adresa}</span>
                </div>
                <button type="button" onClick={() => handleDelete(item.id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg" title="Șterge"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
