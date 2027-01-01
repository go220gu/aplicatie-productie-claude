"use client";

import FieldTutorial from '@/components/FieldTutorial';
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { asculta, citesteModule, citesteModuleServer } from "@/lib/moduleRuntime";
import Link from "next/link";
import Sidebar from '@/components/Sidebar';
import SurveyLauncher from '@/components/SurveyLauncher';
import { useRouter } from "next/navigation";
import { Calendar, Clock, FolderOpen, History, LogOut, Tractor, HardHat, Route, ArrowUpRight, MessageSquareWarning, ClipboardCheck } from "lucide-react";
import { machinesForOperator, type MachineTag } from "@/lib/machineCalendar";
import pb from "@/lib/pocketbase";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/context/AuthProvider";
import { getHalaRecentOrderIds } from "@/lib/halaRecentOrders";

type RecentOrder = {
  id: string;
  ibee_id?: string; numar?: string;
  client?: string;
  titlu?: string;
  termen_limita?: string;
  status?: string;
  tags_persoane?: string[];
};

function isLivratOrAnulata(status?: string): boolean {
  const s = String(status ?? "").trim().toLowerCase();
  if (!s) return false;
  return (
    s.includes("livrat") ||
    s === "anulata" ||
    s === "anulat"
  );
}

export default function HalaHomePage() {
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const moduleFirma = useSyncExternalStore(asculta, citesteModule, citesteModuleServer), cuMontaje = moduleFirma.gata && (!moduleFirma.active || moduleFirma.active.has("montaje")), cuCampanii = moduleFirma.gata && (!moduleFirma.active || moduleFirma.active.has("campanii"));
  const { user } = useAuth();
  const canHala = can("mod_hala") !== "none";

  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [myMachines, setMyMachines] = useState<string[]>([]);
  useEffect(() => {
    if (!user?.id || !canHala || can("mod_operator") === "none") return;
    let canceled = false;
    pb.collection("global_tags").getFullList({filter: 'tip="utilaj" && activ=true', expand: "linked_operators.user_associated", requestKey: null})
      .then((tags) => { if (!canceled) setMyMachines(machinesForOperator(tags as unknown as MachineTag[], user.id, user.assigned_machines || [])); })
      .catch(() => { if (!canceled) setMyMachines([]); });
    return () => { canceled = true; };
  }, [user?.id, user?.assigned_machines, canHala, permLoading, can]);

  useEffect(() => {
    if (permLoading) return;
    if (!canHala) router.replace(homePage || "/comenzi");
  }, [permLoading, canHala, homePage, router]);

  useEffect(() => {
    if (!user?.id || !canHala) return;
    let cancelled = false;

    (async () => {
      setRecentLoading(true);
      try {
        const ids = getHalaRecentOrderIds(user.id).slice(0, 6);
        if (!ids.length) {
          if (!cancelled) setRecentOrders([]);
          return;
        }

        let tagName: string | null = null;
        try {
          const tag = await pb.collection("global_tags").getFirstListItem(
            `user_associated="${user.id}" && tip="persoana"`
          );
          tagName = tag.nume;
        } catch {
          tagName = null;
        }
        if (cancelled) return;
        if (!tagName) {
          setRecentOrders([]);
          return;
        }

        const filter = ids.map((id) => `id="${id}"`).join(" || ");
        const list = await pb.collection("comenzi").getFullList({
          filter,
          fields: "id,ibee_id,numar,client,titlu,termen_limita,status,tags_persoane",
          requestKey: null,
        });
        if (cancelled) return;

        const byId = new Map((list as RecentOrder[]).map((o) => [o.id, o]));
        const ordered: RecentOrder[] = [];
        for (const id of ids) {
          const o = byId.get(id);
          if (!o) continue;
          if (isLivratOrAnulata(o.status)) continue;
          if (!Array.isArray(o.tags_persoane) || !o.tags_persoane.includes(tagName)) continue;
          ordered.push(o);
          if (ordered.length >= 2) break;
        }
        setRecentOrders(ordered);
      } catch {
        if (!cancelled) setRecentOrders([]);
      } finally {
        if (!cancelled) setRecentLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, canHala]);

  const handleLogout = () => {
    pb.authStore.clear();
    document.cookie = "pb_auth=; Path=/; Max-Age=0";
    router.push("/login");
  };

  if (permLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500 text-lg">
        Se încarcă...
      </div>
    );
  }
  if (!canHala) return null;

  const name = user?.name || "Coleg";

  const card="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 md:p-6";
  return (
    <div data-guide="hall" className="ui-hall-home min-h-screen bg-slate-50 text-slate-900">
      <Sidebar/>
      <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-7 lg:px-10 lg:py-10">
        <header className="ui-page-header mb-7 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div><p className="mb-1 text-xs font-semibold uppercase tracking-widest text-indigo-600">Spațiu de lucru · Producție</p><h1 className="text-2xl font-bold tracking-tight md:text-3xl">Bun venit, {name}</h1><p className="mt-2 text-sm text-slate-500">Lucrările, echipa și activitatea ta, într-un singur loc.</p></div>
          <FieldTutorial guide="hall"/>
          <button type="button" onClick={handleLogout} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 transition hover:border-red-200 hover:text-red-600"><LogOut size={16}/>Ieșire</button>
        </header>
        <main className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="Activități" className="grid gap-3 md:grid-cols-2 md:gap-4">
            <Link data-tour="projects" href="/hala/proiecte" className={card+' md:col-span-2 lg:min-h-44 lg:p-8'}><div className="flex items-start gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><FolderOpen size={25}/></span><div className="min-w-0 flex-1"><h2 className="text-xl font-semibold">Proiectele mele</h2><p className="mt-1 text-sm leading-relaxed text-slate-500">Comenzile tale, responsabilitățile și progresul lucrărilor.</p></div><ArrowUpRight size={19} className="text-slate-400 transition group-hover:text-indigo-600"/></div><span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-indigo-600"><ClipboardCheck size={15}/>Deschide lucrările atribuite</span></Link>
            <Link data-tour="clock" href="/hala/pontaj" className={card}><div className="mb-4 flex items-center justify-between"><span className="rounded-xl bg-emerald-50 p-3 text-emerald-600"><Clock size={23}/></span><ArrowUpRight size={17} className="text-slate-400"/></div><h2 className="text-lg font-semibold">Pontaj</h2><p className="mt-1 text-sm text-slate-500">Înregistrează sosirea sau plecarea.</p></Link>
            <SurveyLauncher compact/>
            {cuMontaje&&<Link data-tour="montaje" href="/montaje?mele=1" className={card}><div className="mb-4 flex items-center justify-between"><span className="rounded-xl bg-violet-50 p-3 text-violet-600"><HardHat size={23}/></span><ArrowUpRight size={17} className="text-slate-400"/></div><h2 className="text-lg font-semibold">Montajele mele</h2><p className="mt-1 text-sm text-slate-500">Adresa, lista de lucrări, poze și semnătura clientului.</p></Link>}
            {cuCampanii&&<Link data-tour="campanii" href="/campanii/teren" className={card}><div className="mb-4 flex items-center justify-between"><span className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><Route size={23}/></span><ArrowUpRight size={17} className="text-slate-400"/></div><h2 className="text-lg font-semibold">Campaniile mele</h2><p className="mt-1 text-sm text-slate-500">Traseul zilei, lucrările și pozele din fiecare locație.</p></Link>}
            {can("mod_operator")!=="none"&&(myMachines.length>0||user?.roluri?.includes("operator"))&&<section data-tour="machines" className={card+' md:col-span-2'}><Link href="/operator" className="flex items-center gap-4"><span className="rounded-xl bg-violet-50 p-3 text-violet-600"><Tractor size={24}/></span><div className="flex-1"><h2 className="text-lg font-semibold">Departamentele mele</h2><p className="mt-1 text-sm text-slate-500">Ordinea lucrărilor, progres și mesaje.</p></div><ArrowUpRight size={18} className="text-slate-400"/></Link><div className="mt-4 flex flex-wrap gap-2">{myMachines.map(machine=><Link key={machine} href={`/operator?utilaj=${encodeURIComponent(machine)}`} className="rounded-lg border border-violet-100 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700 transition hover:bg-violet-100">{machine}</Link>)}</div></section>}
            <Link data-tour="signal" href="/semnaleaza" className="group flex items-center gap-4 rounded-2xl border border-red-200 bg-red-50 p-5 transition hover:bg-red-100 md:col-span-2"><span className="rounded-xl bg-red-600 p-3 text-white"><MessageSquareWarning size={24}/></span><div className="flex-1"><h2 className="font-semibold text-red-800">Semnalează / mențiune</h2><p className="mt-1 text-sm text-red-700">Anunță o problemă sau trimite o observație din teren.</p></div><ArrowUpRight size={18} className="text-red-500"/></Link>
          </section>
          <aside data-tour="recent" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><History size={17} className="text-slate-400"/><h2 className="text-sm font-semibold">Deschise recent</h2></div>
            {recentLoading?<p className="py-6 text-center text-sm text-slate-400">Se încarcă…</p>:!recentOrders.length?<p className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-500">Lucrările deschise din „Proiectele mele” vor apărea aici pentru acces rapid.</p>:<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">{recentOrders.map(cmd=><Link key={cmd.id} href={`/hala/proiecte/${cmd.id}`} className="rounded-xl border border-slate-100 p-4 transition hover:border-indigo-200 hover:bg-indigo-50/40"><div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"><span className="rounded bg-slate-100 px-2 py-1 font-mono font-semibold">#{cmd.ibee_id||'—'}</span><span className="inline-flex items-center gap-1 text-slate-500"><Calendar size={12}/>{cmd.termen_limita?new Date(cmd.termen_limita).toLocaleDateString('ro-RO'):'Fără termen'}</span></div><h3 className="text-sm font-semibold">{cmd.client||'—'}</h3><p className="mt-1 line-clamp-2 text-sm text-slate-500">{cmd.titlu||'—'}</p></Link>)}</div>}
          </aside>
        </main>
      </div>
    </div>
  );
}
