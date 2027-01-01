"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Package, Tags } from 'lucide-react';

function DashboardToolsContent({ onBoxes, onLabels, english = false }: { onBoxes: () => void; onLabels: () => void; english?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !ref.current?.contains(event.target) && ref.current) ref.current.open = false; };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const open = (action: () => void) => { if (ref.current) ref.current.open = false; action(); };
  return <details data-meniu ref={ref} onToggle={event => setExpanded(event.currentTarget.open)} className="relative shrink-0" onKeyDown={event => { if (event.key === 'Escape' && ref.current?.open) { event.preventDefault(); event.stopPropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }}>
    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">{english ? 'Tools' : 'Instrumente'}<ChevronDown size={15}/></summary>
    <div role={expanded ? 'dialog' : undefined} aria-label={english ? 'Tools' : 'Instrumente'} className="absolute left-0 top-full z-40 mt-2 w-56 max-w-[calc(100vw-32px)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
      <button type="button" onClick={() => open(onBoxes)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-indigo-50"><Package size={16}/>{english ? 'Box generator' : 'Generator de cutii'}</button>
      <button type="button" onClick={() => open(onLabels)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-indigo-50"><Tags size={16}/>{english ? 'Label generator' : 'Generator de etichete'}</button>
    </div>
  </details>;
}

export default function DashboardTools(props: ComponentProps<typeof DashboardToolsContent>) { return <FeatureGate id="workspaceTools"><DashboardToolsContent {...props}/></FeatureGate>; }
