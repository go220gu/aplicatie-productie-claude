"use client";
import { FeatureGate, useAppFeature } from '@/context/AppFeaturesProvider';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Wrench, Users, Package, Tags, X } from 'lucide-react';
import { useAuth } from '@/context/AuthProvider';
import { useLanguage } from '@/context/LanguageContext';
import { useRouter } from 'next/navigation';
import { allowAppNavigation } from '@/lib/saveFeedback';

const Boxes = lazy(() => import('@/components/BoxGeneratorModal'));
const Labels = lazy(() => import('@/components/LabelGeneratorModal'));
const Team = lazy(() => import('@/components/TeamActivityPanel'));
type Mode = 'boxes' | 'labels' | 'team';

function WorkspaceUtilitiesContent() {
  const router = useRouter();
  const teamEnabled=useAppFeature('teamActivity');
  const { user } = useAuth(), { locale } = useLanguage(), english = locale === 'en';
  const [menuOpen, setMenuOpen] = useState(false), [mode, setMode] = useState<Mode | null>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 200 });
  const anchor = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), modal = useRef<HTMLDivElement>(null);
  const place = useCallback(() => {
    const rect = anchor.current?.getBoundingClientRect(); if (!rect) return;
    const top = window.innerHeight - rect.bottom >= 230 ? rect.bottom + 6 : Math.max(8, rect.top - 230);
    setPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 232)), top, maxHeight: Math.max(100, window.innerHeight - top - 8) });
  }, []);
  const closeMenu = () => { setMenuOpen(false); anchor.current?.focus(); };
  const closeModal = () => { setMode(null); anchor.current?.focus(); };
  useEffect(() => {
    if (!menuOpen) return;
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const outside = (event: PointerEvent) => { if (!anchor.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setMenuOpen(false); };
    document.addEventListener('pointerdown', outside); window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [menuOpen, place]);
  useEffect(() => { if (mode) modal.current?.focus(); }, [mode]);
  if (!user?.id) return null;
  const choose = (value: Mode) => { setMenuOpen(false); setMode(value); };
  return <>
    <button ref={anchor} type="button" aria-label={english ? 'Tools and team' : 'Instrumente și echipă'} title={english ? 'Tools and team' : 'Instrumente și echipă'} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => { if (document.querySelector('[data-machine-alert-overlay]')) return; place(); setMenuOpen(value => !value); }} className="inline-flex shrink-0 items-center h-9 min-w-9 justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Wrench size={15} /><span className="hidden 2xl:inline">{english ? 'Tools' : 'Instrumente'}</span></button>
    {menuOpen && createPortal(<div ref={menu} role="menu" aria-label={english ? 'Tools and team' : 'Instrumente și echipă'} style={position} className="fixed z-[150] w-56 max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl" onKeyDown={event => {
      const buttons = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button') || []), index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(); }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus(); }
      if (event.key === 'Tab') { event.preventDefault(); closeMenu(); }
    }}>
      <button role="menuitem" type="button" onClick={() => choose('boxes')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-indigo-50"><Package size={16} />{english ? 'Box generator' : 'Generator de cutii'}</button>
      <button role="menuitem" type="button" onClick={() => choose('labels')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-indigo-50"><Tags size={16} />{english ? 'Label generator' : 'Generator de etichete'}</button>
      {teamEnabled && <button role="menuitem" type="button" onClick={() => choose('team')} className="flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-3 py-2.5 text-left text-sm font-semibold text-indigo-700 hover:bg-indigo-50"><Users size={16} />{english ? 'Team activity' : 'Echipă · activitate colegi'}</button>}
      <button role="menuitem" type="button" onClick={() => { if (allowAppNavigation()) { closeMenu(); router.push('/probleme'); } }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-amber-700 hover:bg-amber-50"><Wrench size={16} />{english ? 'Issues and blockers' : 'Probleme și blocaje'}</button>
    </div>, document.body)}
    {mode && createPortal(<div ref={modal} tabIndex={-1} role="dialog" aria-modal="true" aria-label={mode === 'team' ? english ? 'Team activity' : 'Echipă · activitate colegi' : english ? 'Workspace tools' : 'Instrumente de lucru'} className="fixed inset-0 z-[150]" onKeyDown={event => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeModal(); }
      if (event.key === 'Tab') {
        const scope = (event.target as HTMLElement).closest('[role="dialog"]') || modal.current;
        const controls = Array.from(scope?.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex="0"]') || []).filter(node => !node.matches(':disabled') && node.tabIndex >= 0 && node.getClientRects().length);
        const active = document.activeElement as HTMLElement;
        if (!controls.includes(active)) { event.preventDefault(); (event.shiftKey ? controls.at(-1) : controls[0])?.focus(); }
        else if (event.shiftKey && active === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
        else if (!event.shiftKey && active === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
      }
    }}>
      <Suspense fallback={<div className="flex h-full items-center justify-center bg-slate-950/40"><p role="status" className="rounded-lg bg-white px-4 py-3 text-sm text-slate-600">{english ? 'Loading…' : 'Se încarcă…'}</p></div>}>
        {mode === 'boxes' && <Boxes onClose={closeModal} />}
        {mode === 'labels' && <Labels onClose={closeModal} />}
        {mode === 'team' && <div className="flex h-full justify-end bg-slate-950/40" onClick={event => { if (event.target === event.currentTarget) closeModal(); }}><section className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"><div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3"><Users size={18} className="text-indigo-600" /><h2 className="flex-1 text-base font-bold text-slate-800">{english ? 'Team activity' : 'Echipă · activitate colegi'}</h2><button type="button" aria-label={english ? 'Close team' : 'Închide echipa'} onClick={closeModal} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"><Team key={user.id} userId={user.id} english={english} onNavigate={closeModal} /></div></section></div>}
      </Suspense>
    </div>, document.body)}
  </>;
}

export default function WorkspaceUtilities() {
  return <FeatureGate id="workspaceTools"><WorkspaceUtilitiesContent /></FeatureGate>;
}
