"use client";
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { useEffect, useRef, useState } from 'react';
import { Package, PackageCheck, PackageX } from 'lucide-react';
import Link from 'next/link';
import { FeatureGate } from '@/context/AppFeaturesProvider';
import { requestMaterialAvailability, useMaterialAvailability, watchMaterialAvailability } from '@/context/MaterialAvailabilityProvider';
import { MATERIAL_AVAILABILITY_LABELS as labels, type MaterialAvailability, type MaterialAvailabilityState } from '@/lib/materialAvailability';
import { displayStockQuantity as number } from '@/lib/stockReservations';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/context/AuthProvider';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { productionTaskId } from '@/lib/productionTaskTargets';
const colors: Record<MaterialAvailabilityState, string> = { secured: 'text-emerald-600', partial: 'text-amber-600', uncovered: 'text-rose-600', review: 'text-amber-700', untracked: 'text-slate-400', unknown: 'text-slate-400' };
export function MaterialAvailabilityIndicator({ orderId }: { orderId: string }) {
  const context = useMaterialAvailability(orderId);
  if (!context) return null;
  const view = context.views[orderId], state = view?.state || 'unknown', title = `${labels[state]}${view?.total ? ` · ${view.secured}/${view.total} poziții asigurate` : ''}`;
  const Icon = state === 'secured' ? PackageCheck : state === 'uncovered' ? PackageX : Package;
  return <button type="button" data-material-availability={state} title={`${title} · Vezi situația materialelor`} aria-label={title} className={`pointer-events-auto relative inline-flex h-3 w-3 shrink-0 self-center items-center justify-center rounded bg-white/85 align-middle after:absolute after:-inset-1 after:content-[''] focus:outline-none focus:ring-2 focus:ring-indigo-400 ${colors[state]}`} onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }} onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') event.stopPropagation(); }} onClick={event => { event.preventDefault(); event.stopPropagation(); context.open(orderId); }}><Icon size={11} aria-hidden="true" /></button>;
}
export function MaterialAvailabilityPanel({ orderId, active = true, refreshKey = 0, expanded = false }: { orderId: string; active?: boolean; refreshKey?: number; expanded?: boolean }) {
  const { user } = useAuth();
  return <FeatureGate id="materialAvailability"><AvailabilityContent key={`${user?.id || ''}:${orderId}`} orderId={orderId} active={active} refreshKey={refreshKey} expanded={expanded} /></FeatureGate>;
}
function AvailabilityContent({ orderId, active, refreshKey, expanded }: { orderId: string; active: boolean; refreshKey: number; expanded: boolean }) {
  const [view, setView] = useState<MaterialAvailability | null>(null), [error, setError] = useState('');
  const reload = useRef<() => void>(() => {}), { can } = usePermissions();
  useEffect(() => {
    if (!active || orderId === 'noua') return;
    let alive = true, generation = 0;
    const controller = new AbortController();
    const work = createCalendarRefresh({ targets: [orderId], isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (_, isCurrent) => {
      const current = ++generation;
      try { const [value] = await requestMaterialAvailability([orderId], true, controller.signal); if (alive && isCurrent() && current === generation) { setView(value || null); setError(value ? '' : 'Lucrarea nu este disponibilă pentru verificare.'); } }
      catch (error) { if (alive && isCurrent() && current === generation) { setView(null); setError(error instanceof Error ? error.message : 'Materialele nu au putut fi verificate.'); } }
    } });
    reload.current = () => work.invalidate(); const stop = watchMaterialAvailability(work.invalidate, () => [orderId]); work.invalidate();
    return () => { alive = false; work.stop(); controller.abort(); stop(); reload.current = () => {}; };
  }, [orderId, active, refreshKey]);
  if (!active || orderId === 'noua') return null;
  const state = view?.state || 'unknown';
  return <details open={expanded || undefined} className="min-w-0 rounded-lg border border-slate-200 bg-white" data-material-availability-panel>
    <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700"><span className={colors[state]}>{labels[state]}</span>{view?.total ? <span className="ml-2 font-normal text-slate-500">{view.secured}/{view.total} poziții asigurate</span> : null}</summary>
    <div className="space-y-2 border-t p-3 text-xs text-slate-600">
      <p>Asigurat = rezervat explicit pentru această comandă, cu format valid și stoc fizic suficient. Recepția singură nu rezervă materialul.</p>
      <p className="text-[12px]">Cantitățile sunt din necesarul de aprovizionare salvat. Consumurile care nu au fost transferate în necesar nu sunt incluse.</p>
      {error && <p role="alert" className="text-amber-800">{error} <button type="button" onClick={() => reload.current()} className="font-semibold underline">Reîncearcă</button></p>}
      {!view && !error && <p role="status">Se verifică materialele…</p>}
      {state === 'unknown' && view && <p>Necesarul sau evidențele nu au putut fi interpretate. Verifică datele salvate; lucrarea nu este considerată asigurată.</p>}
      {state === 'untracked' && <p>{productionTaskId(orderId) ? 'Taskul fără necesar structurat se verifică manual, pe baza detaliilor lui.' : 'Necesarul de aprovizionare nu este completat. Completează-l și rezervă materialele înainte de a interpreta acest indicator.'}</p>}
      {!!view?.rows?.length && <div className="max-h-[48dvh] overflow-auto"><table className="w-full min-w-[390px] text-left text-[12px]"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="p-1.5">Material / format</th><th className="p-1.5 text-right">Necesar</th><th className="p-1.5 text-right">Primit</th><th className="p-1.5 text-right">Rezervat</th><th className="p-1.5 text-right">Neacoperit</th></tr></thead><tbody>{view.rows.map((row, index) => <tr key={`${row.id}:${index}`} className="border-t align-top"><td className="max-w-[250px] whitespace-normal break-words p-1.5"><span className="font-medium text-slate-800">{row.name}</span><span className="block text-slate-500">{row.unit || 'Format necompletat'}</span><span className={`block ${colors[row.state]}`}>{row.note || labels[row.state]}</span></td><td className="p-1.5 text-right tabular-nums">{number(row.required)}</td><td className="p-1.5 text-right tabular-nums">{number(row.received)}</td><td className="p-1.5 text-right tabular-nums">{row.state === 'review' ? 'De verificat' : number(row.reserved)}</td><td className="p-1.5 text-right tabular-nums">{number(row.missing)}</td></tr>)}</tbody></table></div>}
      {!productionTaskId(orderId) && (can('fise_comanda') !== 'none' || can('aprovizionare') !== 'none') && <Link className="inline-block font-semibold text-indigo-700 underline" href={`/comenzi/${encodeURIComponent(orderId)}/estimari?tab=aprovizionare`} onClick={event => { if (!allowAppNavigation()) event.preventDefault(); }}>Deschide aprovizionarea și rezervările →</Link>}
      <p className="text-[11px] text-slate-400">Indicator informativ. Nu modifică stocul, confirmările sau dreptul de planificare.</p>
    </div>
  </details>;
}
export function MaterialAvailabilityDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const current = dialog.current; current?.showModal(); return () => current?.close(); }, []);
  return <dialog ref={dialog} aria-label="Situația materialelor" aria-modal="true" onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }} className="m-auto max-h-[88dvh] w-[calc(100%_-_1rem)] max-w-2xl overflow-y-auto rounded-xl border bg-white p-0 shadow-xl backdrop:bg-slate-950/35"><div className="flex items-center justify-between gap-2 border-b p-3"><h2 className="text-sm font-semibold">Situația materialelor</h2><button type="button" onClick={onClose} className="rounded border px-2 py-1 text-xs">Închide</button></div><div className="p-3"><MaterialAvailabilityPanel orderId={orderId} expanded /></div></dialog>;
}
