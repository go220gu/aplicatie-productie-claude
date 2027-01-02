"use client";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, MoreVertical } from 'lucide-react';
import BaraProgres, { type BaraProgresProps } from '@/components/BaraProgres';
import { useOperationMilestones } from '@/hooks/useOperationMilestones';
import { useAppFeature } from '@/context/AppFeaturesProvider';

/** Bara unei operații, cu reperele ei. Butonul ⋮, click dreapta sau apăsarea lungă deschid reperele care nu se aplică și un procent ales de mână. */
export default function OperationMilestoneSlider({ target, operationKey, nodeId, disabled = false, fix = false, ...props }: BaraProgresProps & { target?: string; operationKey?: string; nodeId?: string; fix?: boolean }) {
  const m = useOperationMilestones(target, operationKey, nodeId), cereRepere = useAppFeature('progressMilestones') && !!target;
  const [meniu, setMeniu] = useState<{ x: number; y: number; gazda: Element } | null>(null), [procent, setProcent] = useState(''), panou = useRef<HTMLDivElement>(null), buton = useRef<HTMLButtonElement>(null);
  const op = m.operation, blocat = disabled || cereRepere && !op && !m.error;
  const deschide = (x: number, y: number) => { setProcent(String(props.value)); setMeniu({ x, y, gazda: buton.current?.closest('dialog') || document.body }); };
  useLayoutEffect(() => { const p = panou.current; if (!meniu || !p) return; p.style.left = `${Math.max(8, Math.min(meniu.x, innerWidth - p.offsetWidth - 8))}px`; p.style.top = `${Math.max(8, Math.min(meniu.y, innerHeight - p.offsetHeight - 8))}px`; });
  useEffect(() => {
    if (!meniu) return;
    const afara = (e: Event) => { if (!panou.current?.contains(e.target as Node) && !buton.current?.contains(e.target as Node)) setMeniu(null); }, tasta = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopImmediatePropagation(); e.preventDefault(); setMeniu(null); buton.current?.focus(); };
    document.addEventListener('pointerdown', afara, true); window.addEventListener('keydown', tasta, true); return () => { document.removeEventListener('pointerdown', afara, true); window.removeEventListener('keydown', tasta, true); };
  }, [meniu]);
  const scrie = (e: FormEvent) => { e.preventDefault(); e.stopPropagation(); const v = Number(procent); if (!/^\d{1,3}$/.test(procent.trim()) || v > 100) return; setMeniu(null); if (v !== props.value) { props.onChange?.(v); props.onCommit?.(v); } };
  const bara = <BaraProgres {...props} disabled={blocat || fix} points={op?.points} skipped={op?.skipped} onMeniu={blocat || fix ? undefined : deschide}/>;
  if (fix) return bara;
  return <div className="bara-rand">{bara}
    {!disabled && <button ref={buton} type="button" aria-label="Repere și procent" title="Repere și procent" aria-haspopup="dialog" aria-expanded={!!meniu} disabled={blocat} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); if (meniu) { setMeniu(null); return; } const r = e.currentTarget.getBoundingClientRect(); deschide(r.right - 272, r.bottom + 4); }} className="bara-meniu"><MoreVertical size={15}/></button>}
    {m.error && <p role="alert" className="col-span-2 mt-1 text-xs text-amber-700">{m.error}<button type="button" onClick={m.retry} className="ml-1 underline">Reîncearcă reperele</button></p>}
    {meniu && createPortal(<div ref={panou} role="dialog" aria-label="Repere și procent" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onContextMenu={e => e.preventDefault()} className="fixed z-[320] w-[272px] rounded border border-slate-300 bg-white p-2 text-sm text-slate-800 shadow-xl">
      <form onSubmit={scrie} className="flex items-center gap-2 px-1 pb-2"><label className="flex flex-1 items-center gap-2">Procent<input autoFocus inputMode="numeric" value={procent} onFocus={e => e.currentTarget.select()} onChange={e => setProcent(e.target.value)} className="h-8 w-16 rounded border border-slate-300 px-2 text-right"/>%</label><button className="h-8 rounded bg-indigo-600 px-3 text-sm font-medium text-white">Pune</button></form>
      {!!op?.points.length && <ul className="border-t border-slate-200 pt-1.5">{[...op.points].sort((a, b) => a.percent - b.percent).map(p => { const sarit = op.skipped.includes(p.id); return <li key={p.id}><button type="button" role="checkbox" aria-checked={!sarit} disabled={m.busy || !op.canEdit} onClick={() => void m.toggleSkip(p.id)} title={sarit ? 'Nu se aplică; click pentru reactivare' : 'Click: nu se aplică acestei operații'} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left hover:bg-slate-100 disabled:opacity-60"><span className={`grid h-4 w-4 shrink-0 place-items-center rounded-sm border ${sarit ? 'border-slate-300' : 'border-indigo-600 bg-indigo-600 text-white'}`}>{!sarit && <Check size={12}/>}</span><span className={`min-w-0 flex-1 truncate ${sarit ? 'text-slate-400 line-through' : ''}`}>{p.label}</span><span className="text-xs text-slate-500">{p.percent}%</span></button></li>; })}</ul>}
      {op?.canRefresh && <button type="button" disabled={m.busy} onClick={() => void m.refreshDefinition()} title="Preia reperele actuale din administrare; procentul de progres se păstrează" className="mt-1 w-full border-t border-slate-200 px-1 pt-2 text-left text-indigo-700 hover:underline">Preia reperele din administrare</button>}
    </div>, meniu.gazda)}
  </div>;
}
