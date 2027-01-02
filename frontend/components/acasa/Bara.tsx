"use client";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, Package, Plus, Tags, Users, Wrench, X } from 'lucide-react';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/context/AuthProvider';
import Probleme from '@/components/acasa/Probleme';
import { Buton, ButonLink, Dialog, SeIncarca } from '@/components/ui/Baza';

const Cutii = lazy(() => import('@/components/BoxGeneratorModal')), Etichete = lazy(() => import('@/components/LabelGeneratorModal')), Echipa = lazy(() => import('@/components/TeamActivityPanel')), Ceas = lazy(() => import('@/components/PontajClockCard'));
type Mod = 'pontaj' | 'echipa' | 'cutii' | 'etichete' | null;
/** Uneltele de sub titlul paginii Acasă. */
export default function Bara({ onVazut, actiuni }: { onVazut: (cand: string) => Promise<unknown>; actiuni?: ReactNode }) {
  const { user } = useAuth(), { can, isAdmin } = usePermissions(), activitate = useAppFeature('teamActivity'), probleme = useAppFeature('workflowIssues'), instrumente = useAppFeature('workspaceTools'), [mod, setMod] = useState<Mod>(null), [meniu, setMeniu] = useState(false), ref = useRef<HTMLDivElement>(null);
  const pontaj = can('pontaj') !== 'none', inchide = () => setMod(null);
  useEffect(() => { if (!meniu) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setMeniu(false); }; document.addEventListener('pointerdown', f); document.addEventListener('keydown', f); return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', f); }; }, [meniu]);
  useEffect(() => { if (!mod || mod === 'pontaj') return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setMod(null); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [mod]);
  return <div data-tour="acasa-bara" className="-mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 py-1.5">
    <div className="-ml-3 flex flex-wrap items-center gap-1">
      {(pontaj || isAdmin) && <Buton mic fel="discret" icon={Clock} onClick={() => setMod('pontaj')}>Pontaj</Buton>}
      {activitate && <Buton mic fel="discret" icon={Users} onClick={() => setMod('echipa')}>Activitate colegi</Buton>}
      {instrumente && <div ref={ref} className="relative"><Buton mic fel="discret" icon={Wrench} aria-haspopup="menu" aria-expanded={meniu} onClick={() => setMeniu(!meniu)}>Instrumente<ChevronDown size={15} className={`transition-transform ${meniu ? 'rotate-180' : ''}`}/></Buton>
        {meniu && <div role="menu" className="absolute left-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">{([['cutii', Package, 'Generator de cutii'], ['etichete', Tags, 'Generator de etichete']] as const).map(([m, Icon, n]) => <button key={m} role="menuitem" type="button" onClick={() => { setMeniu(false); setMod(m); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-indigo-50"><Icon size={17} className="text-indigo-600"/>{n}</button>)}</div>}</div>}
      {probleme && <Probleme onVazut={onVazut}/>}
    </div>
    {actiuni && <div className="flex flex-wrap items-center gap-1">{actiuni}</div>}
    {mod === 'pontaj' && (pontaj ? <Dialog titlu="Pontaj" onInchide={inchide}><Suspense fallback={<SeIncarca/>}><Ceas showTitle={false}/></Suspense></Dialog> : <Oprit nume="Pontaj" onInchide={inchide}/>)}
    {mod && ['cutii', 'etichete', 'echipa'].includes(mod) && createPortal(<div className="fixed inset-0 z-[150]" role="dialog" aria-modal="true" aria-label={mod === 'echipa' ? 'Activitate colegi' : 'Instrumente'}><Suspense fallback={<div className="flex h-full items-center justify-center bg-slate-950/40"><span className="rounded-lg bg-white px-6"><SeIncarca/></span></div>}>
      {mod === 'cutii' && <Cutii onClose={inchide}/>}{mod === 'etichete' && <Etichete onClose={inchide}/>}
      {mod === 'echipa' && <div className="flex h-full justify-end bg-slate-950/40" onClick={e => { if (e.target === e.currentTarget) inchide(); }}><section className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"><header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3"><Users size={18} className="text-indigo-600"/><h2 className="flex-1 text-base font-semibold text-slate-900">Activitate colegi</h2><button type="button" autoFocus aria-label="Închide" onClick={inchide} className="p-1 text-slate-500 hover:text-slate-800"><X size={18}/></button></header><div className="min-h-0 flex-1 overflow-y-auto p-4"><Echipa userId={user!.id} onNavigate={inchide}/></div></section></div>}</Suspense></div>, document.body)}
  </div>;
}
/** Ce pornește o lucrare nouă, în dreapta titlului; fiecare vede ce îi permite rolul. */
export function LucrareNoua() {
  const { user } = useAuth(), { can, isAdmin } = usePermissions(), [oprit, setOprit] = useState(false), creeaza = ((user?.roluri || []) as string[]).some(r => ['admin', 'vanzari'].includes(r));
  return <>{creeaza && (can('relevee') !== 'none' ? <ButonLink href="/relevee?nou=1">Releveu nou</ButonLink> : isAdmin && <Buton onClick={() => setOprit(true)}>Releveu nou</Buton>)}
    {can('montaje') === 'edit' && <ButonLink href="/montaje?nou=1">Montaj nou</ButonLink>}
    {creeaza && can('fise_comanda') === 'edit' && <ButonLink href="/comenzi/noua">Comandă nouă</ButonLink>}
    {creeaza && can('cereri') !== 'none' && <ButonLink fel="principal" icon={Plus} href="/cereri/nou">Cerere nouă</ButonLink>}
    {oprit && <Oprit nume="Relevee" onInchide={() => setOprit(false)}/>}</>;
}
const Oprit = ({ nume, onInchide }: { nume: string; onInchide: () => void }) => <Dialog titlu={`Modulul ${nume} este oprit`} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Închide</Buton><Link href="/admin/module" className="inline-flex min-h-10 items-center rounded bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700">Deschide modulele</Link></>}><p className="text-sm text-slate-600">Pornește-l din Administrare, Firma și modulele, iar butonul va funcționa pentru toți colegii care au acest drept.</p></Dialog>;
