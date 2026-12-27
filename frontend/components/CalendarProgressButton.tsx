"use client";
import { lazy, Suspense, useState } from 'react';
import { Gauge } from 'lucide-react';
import { useQuickProgress } from '@/context/QuickProgressProvider';
const Editor = lazy(() => import('./CalendarProgressEditor'));

export default function CalendarProgressButton({ target, className = '', size = 12 }: { target?: string; className?: string; size?: number }) {
  const { allowed } = useQuickProgress(), [open, setOpen] = useState(false);
  if (!target || !allowed) return null;
  return <><button type="button" aria-label="Ajustează progresele departamentelor" title="Ajustează toate progresele" onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()} onClick={event => { event.preventDefault(); event.stopPropagation(); setOpen(true); }} className={`rounded-[2px] border border-indigo-200 bg-white/95 text-indigo-700 ${className}`}><Gauge size={size}/></button>{open && <Suspense fallback={null}><Editor target={target} onClose={() => setOpen(false)}/></Suspense>}</>;
}
