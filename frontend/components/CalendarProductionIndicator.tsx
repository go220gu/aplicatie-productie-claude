"use client";
import { MaterialAvailabilityIndicator } from '@/components/MaterialAvailability';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { Shield, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useCalendarProduction } from '@/context/CalendarProductionProvider';
import { REVISION_OPEN_EVENT } from '@/lib/productionRevisions';

export default function CalendarProductionIndicator({ orderId,preferPendingRevision=false,scopeLabel }: { orderId?: string | null;preferPendingRevision?:boolean;scopeLabel?:string }) {
  const revisionsEnabled=useAppFeature('productionRevisions');
  const context = useCalendarProduction(orderId);
  if (!context || !orderId) return null;
  const status = context.statuses[orderId], state = status?.state || 'unknown';
  const title = !status ? 'Se verifică pregătirea' : state === 'confirmed' ? 'Pregătire confirmată' : state === 'attention' ? `Modificări de verificat${status.pendingReceipts ? ` · ${status.pendingReceipts} confirmări de primire în așteptare` : ''}` : state === 'unreviewed' ? 'Pregătire neconfirmată' : 'Pregătire neverificată / indisponibilă';
  const Icon = state === 'confirmed' ? ShieldCheck : state === 'attention' ? ShieldAlert : Shield;
  return <><button type="button" aria-label={title} title={`${scopeLabel?scopeLabel+' · ':''}${title} · Deschide pregătirea și modificările`} onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()} onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') event.stopPropagation(); }} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }} onClick={event => { event.preventDefault(); event.stopPropagation(); if(revisionsEnabled&&preferPendingRevision&&status?.pendingRevisionId)window.dispatchEvent(new CustomEvent(REVISION_OPEN_EVENT,{detail:{id:status.pendingRevisionId}}));else context.open(orderId); }} className={`pointer-events-auto relative inline-flex h-3 w-3 shrink-0 self-center items-center justify-center rounded bg-white/85 align-middle after:absolute after:-inset-1.5 after:content-[''] focus:outline-none focus:ring-2 focus:ring-indigo-400 ${state === 'confirmed' ? 'text-emerald-600' : state === 'attention' ? 'text-amber-600' : 'text-slate-400'}`}><Icon size={11} aria-hidden="true" /></button><MaterialAvailabilityIndicator orderId={orderId}/></>;
}
