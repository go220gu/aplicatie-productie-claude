"use client";
import { useState } from 'react';
import Link from 'next/link';
import { Mail, ShieldCheck, Activity, ArrowUpRight, Search, Settings, Users, Factory, Clock, Palette, Bell, Sparkles, Wrench, SlidersHorizontal, Workflow } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { useAuth } from '@/context/AuthProvider';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import { PASI_AMANATI } from '@/components/instalare/PasiFirma';
import { usePermissions } from '@/hooks/usePermissions';
import { ADMIN_GROUPS, accessibleAdminPages } from '@/lib/adminNavigation';

const icons = { mail: Mail, security: ShieldCheck, health: Activity, users: Users, machines: Factory, clock: Clock, palette: Palette, bell: Bell, sparkles: Sparkles, tools: Wrench, sliders: SlidersHorizontal, workflow: Workflow, settings: Settings };
export default function AdministrationPage() {
  const { user } = useAuth(), { can, loading } = usePermissions();
  const { setari } = useSetariFirma(), ramase = user?.roluri?.includes('admin') && Array.isArray(setari?.ramase) ? (setari.ramase as string[]).filter(x => PASI_AMANATI[x]) : [];
  const [query, setQuery] = useState('');
  const pages = loading ? [] : accessibleAdminPages(!!user?.roluri?.includes('admin'),can);
  const needle = query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const visible = pages.filter(page => `${page.label} ${page.description}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(needle));
  return <div className="min-h-dvh bg-slate-50"><Sidebar/>
    <main className="min-w-0 px-4 pb-12 pt-16 sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-6xl space-y-7">
        <header className="flex flex-wrap items-end justify-between gap-5"><div><div className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-600"><Settings size={18}/>Centrul de configurare</div><h1 className="text-3xl font-semibold text-slate-900">Administrare</h1><p className="mt-2 text-sm text-slate-500">Toate setările, organizate într-un singur loc.</p></div>
          <label className="flex w-full items-center gap-2 rounded-lg border bg-white px-3 py-2.5 sm:w-80"><Search size={17} className="shrink-0 text-slate-400"/><input type="search" aria-label="Caută în administrare" placeholder="Caută o setare…" value={query} onChange={e => setQuery(e.target.value)} className="w-full min-w-0 bg-transparent text-sm outline-none"/></label>
        </header>
        {!!ramase.length && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h2 className="text-sm font-semibold text-amber-900">Ai lăsat pentru mai târziu</h2><ul className="mt-2 flex flex-wrap gap-2">{ramase.map(x => <li key={x}><Link href={`/admin/initializare?pas=${x}`} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 hover:border-amber-500">{PASI_AMANATI[x]}<ArrowUpRight size={14}/></Link></li>)}</ul></section>}
        {loading ? <p role="status" className="text-sm text-slate-500">Se încarcă drepturile de acces…</p> : <>
          {ADMIN_GROUPS.map(group => { const entries=visible.filter(page => page.group === group.id); if(!entries.length)return null;
            return <section key={group.id} aria-labelledby={`admin-${group.id}`}><h2 id={`admin-${group.id}`} className="text-base font-semibold text-slate-800">{group.label}</h2><p className="mb-3 mt-1 text-xs text-slate-500">{group.description}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{entries.map(page => { const Icon=icons[page.icon]; return <Link key={page.path} href={page.path} prefetch={false} className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md motion-reduce:transform-none">
                <span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600"><Icon size={20}/></span><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{page.label}</h3><p className="mt-1.5 text-xs leading-relaxed text-slate-500">{page.description}</p></div><ArrowUpRight size={16} className="shrink-0 text-slate-400 group-hover:text-indigo-600"/>
              </Link>; })}</div>
            </section>;
          })}
          {!visible.length && <p role="status" className="rounded-xl border bg-white p-6 text-sm text-slate-500">Nu am găsit setări pentru această căutare.</p>}
        </>}
      </div>
    </main>
  </div>;
}
