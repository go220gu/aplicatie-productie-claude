"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Calendar, FileImage, MessageCircle, ChevronRight, FileText, Presentation } from "lucide-react";
import pb from "@/lib/pocketbase";
import HalaShell from "@/components/HalaShell";
import ChatComanda from "@/app/comenzi/[id]/ChatComanda";
import ReferinteVizualeViewer from "@/app/comenzi/[id]/ReferinteVizualeViewer";
import { usePermissions } from "@/hooks/usePermissions";
import HalaComandaDetaliiExpand, { type HalaLinieOferta } from "@/components/HalaComandaDetaliiExpand";
import { isReferintaImage, isReferintaPdf, isReferintaPpt, getReferintaDisplayName } from "@/lib/referinteVizualeFiles";
import { useAuth } from "@/context/AuthProvider";
import { CheckSquare, RotateCcw } from "lucide-react";
import { trackHalaRecentOrder } from "@/lib/halaRecentOrders";

function ReferintaFileIcon({ name }: { name: string }) {
  if (isReferintaPdf(name)) return <FileText className="w-6 h-6 text-red-500 shrink-0" />;
  if (isReferintaPpt(name)) return <Presentation className="w-6 h-6 text-orange-500 shrink-0" />;
  if (isReferintaImage(name)) return <FileImage className="w-6 h-6 text-indigo-500 shrink-0" />;
  return <FileText className="w-6 h-6 text-slate-500 shrink-0" />;
}

type Simulare = { id: string; imagine: string; nume_original?: string; [key: string]: unknown };

type HalaOrder = {
  id: string; ibee_id?: string; numar?: string; titlu?: string; client?: string; descriere?: string;
  termen_limita?: string; referinte_ordine?: unknown[]; elemente_oferta?: HalaLinieOferta[];
};
type PersonalTask = { id: string; done?: boolean };

function rejectedDoneAt(error: unknown) {
  if (!error || typeof error !== 'object' || !('status' in error) || error.status !== 400) return false;
  const response = 'response' in error ? error.response : null;
  if (!response || typeof response !== 'object' || !('data' in response)) return false;
  const fields = response.data;
  return !!fields && typeof fields === 'object' && 'done_at' in fields && Object.keys(fields).length === 1;
}

export default function HalaProiectDetaliuPage() {
  const params = useParams();
  const router = useRouter();
  const comandaId = params.id as string;
  const { can, loading: permLoading, homePage } = usePermissions();
  const canHala = can("mod_hala") !== "none";
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<HalaOrder | null>(null);
  const [simulari, setSimulari] = useState<Simulare[]>([]);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [tab, setTab] = useState<"referinte" | "chat">("referinte");
  const chatSectionRef = useRef<HTMLDivElement>(null);
  const [personalTaskDone, setPersonalTaskDone] = useState(false);
  const [personalTaskBusy, setPersonalTaskBusy] = useState(false);

  useEffect(() => {
    if (permLoading) return;
    if (!canHala) router.replace(homePage || "/hala");
  }, [permLoading, canHala, homePage, router]);

  // La deschiderea tab-ului Chat: aduce zona de scriere / butoane în ecran (mobil)
  useEffect(() => {
    if (tab !== "chat") return;
    const scrollChatIntoView = () => {
      chatSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    };
    const t1 = window.setTimeout(scrollChatIntoView, 50);
    const t2 = window.setTimeout(scrollChatIntoView, 280);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [tab]);

  useEffect(() => {
    if (!comandaId || !canHala) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [cmd, sims] = await Promise.all([
          pb.collection("comenzi").getOne<HalaOrder>(comandaId, {
            fields: "id,ibee_id,numar,client,titlu,termen_limita,status,referinte_ordine,elemente_oferta,descriere",
          }),
          pb.collection("comenzi_simulari").getFullList<Simulare>({
            filter: `comanda="${comandaId}"`,
            sort: "-created",
          }),
        ]);
        if (cancelled) return;
        setOrder(cmd);
        if (user?.id) trackHalaRecentOrder(user.id, comandaId);

        const rawOrder = cmd.referinte_ordine;
        let ordered: Simulare[] = sims;
        if (Array.isArray(rawOrder) && rawOrder.length > 0) {
          const byId = new Map(sims.map((s) => [s.id, s]));
          const fromOrder: Simulare[] = [];
          for (const entry of rawOrder) {
            if (typeof entry === "string" && byId.has(entry)) {
              fromOrder.push(byId.get(entry)!);
              byId.delete(entry);
            }
          }
          byId.forEach((s) => fromOrder.push(s));
          ordered = fromOrder;
        }
        setSimulari(ordered);
      } catch (e) {
        console.error(e);
        if (!cancelled) setOrder(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [comandaId, canHala, user?.id]);

  const taskVersion = useRef(0);
  const reloadPersonalTaskForComanda = React.useCallback(async () => {
    const version = ++taskVersion.current;
    if (!user?.id || !comandaId) return;
    try {
      const ptList = await pb.collection("personal_tasks").getFullList<PersonalTask>({
        filter: `user="${user.id}" && comanda="${comandaId}"`,
        sort: "-created",
        fields: "id,done",
        requestKey: null,
      });

      if (version === taskVersion.current) setPersonalTaskDone(!!ptList[0]?.done);
    } catch {
      if (version === taskVersion.current) setPersonalTaskDone(false);
    }
  }, [user?.id, comandaId]);

  useEffect(() => {
    taskVersion.current++;
    setPersonalTaskDone(false);
    if (!canHala) return;
    void reloadPersonalTaskForComanda();
  }, [reloadPersonalTaskForComanda, canHala]);

  const toggleComandaDone = async (nextDone: boolean) => {
    if (!user?.id) return alert("Nu ești logat.");
    if (personalTaskBusy || order?.id !== comandaId) return;
    const version = ++taskVersion.current;
    setPersonalTaskBusy(true);
    try {
      const items = await pb.collection("personal_tasks").getFullList<PersonalTask>({
        filter: `user="${user.id}" && comanda="${comandaId}"`,
        sort: "-created",
        requestKey: null,
      });

      if (!items.length) {
        const deadlineIso = order?.termen_limita ? new Date(order.termen_limita).toISOString() : undefined;
        await pb.collection("personal_tasks").create({
          user: user.id,
          titlu: order?.titlu || "(fără titlu)",
          comanda: comandaId,
          prioritate: "medie",
          done: nextDone,
          progress: nextDone ? 100 : 0,
          ...(deadlineIso ? { deadline: deadlineIso } : {}),
        });
      } else {
        const doneAtIso = nextDone ? new Date().toISOString() : null;
        for (const t of items) {
          try {
            await pb.collection("personal_tasks").update(t.id, {
              done: nextDone,
              done_at: doneAtIso,
              progress: nextDone ? 100 : 0,
            });
          } catch (error) {
            if (!rejectedDoneAt(error)) throw error;
            await pb.collection("personal_tasks").update(t.id, {
              done: nextDone,
              progress: nextDone ? 100 : 0,
            });
          }
        }
      }

      if (version === taskVersion.current) await reloadPersonalTaskForComanda();
    } catch (e) {
      alert((e instanceof Error && e.message) || "Eroare la actualizarea statusului.");
    } finally {
      setPersonalTaskBusy(false);
    }
  };

  const getFileUrl = (sim: Simulare) => pb.files.getUrl(sim, sim.imagine);

  if (permLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500 text-lg">
        Se încarcă...
      </div>
    );
  }
  if (!canHala) return null;

  if (!order || order.id !== comandaId) {
    return (
      <HalaShell title="Comandă" backHref="/hala/proiecte" showHome>
        <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-lg">
          Comanda nu a fost găsită.
        </div>
      </HalaShell>
    );
  }

  const deadline = order.termen_limita
    ? new Date(order.termen_limita).toLocaleDateString("ro-RO")
    : "—";
  const articole: HalaLinieOferta[] = Array.isArray(order.elemente_oferta)
    ? order.elemente_oferta
    : [];

  return (
    <HalaShell guide="hallOrder"
      title={`#${order.ibee_id || order.numar || "—"}`}
      backHref="/hala/proiecte"
      showHome
      wide
      contentClassName={tab === "chat" ? "py-3 pb-8" : undefined}
    >
      <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-6">
      <aside data-tour="summary" className="min-w-0">
      {/* Header comandă: compact pe Chat ca să rămână spațiu pentru mesaje */}
      {tab === "chat" ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-3 py-2.5 mb-2">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <div className="text-base font-bold text-slate-900 leading-snug truncate">
                {order.client || "—"}
              </div>
              <div className="text-sm text-slate-600 leading-snug line-clamp-2 mt-0.5">
                {order.titlu || "—"}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-sm font-bold text-slate-700">
                <Calendar size={15} className="text-indigo-600 shrink-0" />
                {deadline}
              </div>
            </div>
            <button
              type="button"
              disabled={personalTaskBusy}
              className={`shrink-0 px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition ${
                personalTaskDone
                  ? "bg-white border border-amber-200 text-amber-800"
                  : "bg-green-600 text-white"
              } ${personalTaskBusy ? "opacity-70 cursor-not-allowed" : ""}`}
              data-tour="task" onClick={() => toggleComandaDone(!personalTaskDone)}
              title={personalTaskDone ? "Redeschide" : "Terminat"}
            >
              {personalTaskDone ? <RotateCcw size={16} /> : <CheckSquare size={16} />}
              {personalTaskDone ? "Redeschide" : "Terminat"}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-3">
          <div className="text-xl font-bold text-slate-900 leading-snug">{order.client || "—"}</div>
          <div className="text-base text-slate-600 mt-1 leading-snug">{order.titlu || "—"}</div>
          <div className="flex items-center gap-2 mt-3 text-base font-bold text-slate-700">
            <Calendar size={18} className="text-indigo-600" />
            Deadline: {deadline}
          </div>

          <div className="mt-3">
            <button
              type="button"
              disabled={personalTaskBusy}
              className={`w-full py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition ${
                personalTaskDone
                  ? "bg-white border border-amber-200 text-amber-800 hover:bg-amber-50"
                  : "bg-green-600 text-white hover:bg-green-700"
              } ${personalTaskBusy ? "opacity-70 cursor-not-allowed" : ""}`}
              data-tour="task" onClick={() => toggleComandaDone(!personalTaskDone)}
            >
              {personalTaskDone ? <RotateCcw size={18} /> : <CheckSquare size={18} />}
              {personalTaskDone ? "Redeschide" : "Terminat"}
            </button>
            <p className="text-[12px] text-slate-500 mt-2 text-center">
              {personalTaskDone
                ? "Ai marcat comanda ca terminată. Dacă mai ai corecții, apasă Redeschide."
                : "Apasă Terminat când ai terminat ce ai avut de făcut la această comandă."}
            </p>
          </div>
        </div>
      )}

      {tab !== "chat" && (
        <HalaComandaDetaliiExpand articole={articole} observatii={order.descriere} />
      )}
      </aside>
      <section className="min-w-0" aria-label="Referințe și comunicare">
      <div
        className={`grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-2xl ${
          tab === "chat" ? "mb-2" : "mb-3"
        }`}
      >
        <button
          type="button"
          data-tour="references" onClick={() => setTab("referinte")}
          className={`flex items-center justify-center gap-2 rounded-xl font-bold transition ${
            tab === "chat" ? "py-2.5 text-sm" : "py-3.5 text-base"
          } ${tab === "referinte" ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}
        >
          <FileImage size={tab === "chat" ? 18 : 20} /> Referințe
        </button>
        <button
          type="button"
          data-tour="chat" onClick={() => setTab("chat")}
          className={`flex items-center justify-center gap-2 rounded-xl font-bold transition ${
            tab === "chat" ? "py-2.5 text-sm" : "py-3.5 text-base"
          } ${tab === "chat" ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}
        >
          <MessageCircle size={tab === "chat" ? 18 : 20} /> Chat
        </button>
      </div>

      {tab === "referinte" && (
        <div className="space-y-3">
          {simulari.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-base">
              Nu există referințe vizuale la această comandă.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm divide-y divide-slate-100">
              {simulari.map((sim, idx) => (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => {
                    setViewerIndex(idx);
                    setViewerOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-4 text-left active:bg-slate-50 hover:bg-slate-50/80 transition"
                >
                  <ReferintaFileIcon name={sim.imagine || ""} />
                  <span className="flex-1 min-w-0 text-base font-medium text-slate-800 break-all leading-snug">
                    {getReferintaDisplayName(sim.id, sim.imagine || "", sim.nume_original)}
                  </span>
                  <ChevronRight className="shrink-0 text-slate-400" size={20} />
                </button>
              ))}
            </div>
          )}
          <p className="text-sm text-slate-400 text-center pt-1">
            Apasă pe un fișier pentru a-l deschide
          </p>
        </div>
      )}

      {tab === "chat" && (
        <div
          ref={chatSectionRef}
          className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
        >
          <ChatComanda comandaId={comandaId} variant="hala" />
        </div>
      )}

      </section>
      </div>
      {viewerOpen && (
        <ReferinteVizualeViewer
          items={simulari}
          initialIndex={viewerIndex}
          getFileUrl={getFileUrl}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </HalaShell>
  );
}
