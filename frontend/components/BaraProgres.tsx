"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { currentMilestoneStep, milestoneStops, snapMilestone, type ProgressMilestone } from '@/lib/progressMilestones';

const TASTE = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'];
export type BaraProgresProps = {
  value: number; onChange?: (value: number) => void; onCommit?: (value: number) => void; onCancel?: () => void;
  points?: ProgressMilestone[]; skipped?: string[]; nume?: ReactNode; pas?: string; culoare?: string; mica?: boolean; disabled?: boolean;
  tip?: 'calendarProgress' | 'operatorProgress'; onMeniu?: (x: number, y: number) => void; className?: string; 'aria-label'?: string;
};
/** O singură bară de progres în toată aplicația: numele, pasul, procentul și reperele stau înăuntru. Un click o mută la cel mai apropiat reper și salvează. */
export default function BaraProgres({ value, onChange, onCommit, onCancel, points = [], skipped = [], nume, pas, culoare = '#0d5f66', mica = false, disabled = false, tip = 'calendarProgress', onMeniu, className = '', ...aria }: BaraProgresProps) {
  const bara = useRef<HTMLDivElement>(null), ultim = useRef(value), start = useRef(value), tras = useRef(false), [tinta, setTinta] = useState<number | null>(null);
  const active = points.filter(p => !skipped.includes(p.id)), stops = milestoneStops(points, skipped);
  const text = (v: number) => { const t = active.length ? currentMilestoneStep(v, points, skipped).text : ''; return /^((În curs|Neînceput · Urmează): )?\d+%$/.test(t) ? v === 0 ? 'neînceput' : '' : t; };
  const pozitie = (x: number) => { const r = bara.current!.getBoundingClientRect(), v = Math.max(0, Math.min(100, (x - r.left) / Math.max(1, r.width) * 100)); return snapMilestone(v < 2 ? 0 : v > 98 ? 100 : v, points, skipped); };
  const muta = (v: number) => { if (v === ultim.current) return; ultim.current = v; onChange?.(v); };
  const apasa = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation(); if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId); start.current = ultim.current = value; tras.current = true; setTinta(null); muta(pozitie(e.clientX));
  };
  const lasa = (e: PointerEvent<HTMLDivElement>) => { if (!tras.current) return; e.stopPropagation(); tras.current = false; if (ultim.current !== start.current) onCommit?.(ultim.current); };
  const tasta = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || !TASTE.includes(e.key)) return; e.preventDefault(); e.stopPropagation();
    const inapoi = ['ArrowLeft', 'ArrowDown', 'PageDown'].includes(e.key), pas = e.key.startsWith('Page') ? 10 : 1;
    const v = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : stops.length ? inapoi ? [...stops].reverse().find(s => s < value) ?? 0 : stops.find(s => s > value) ?? 100 : Math.max(0, Math.min(100, value + (inapoi ? -pas : pas)));
    ultim.current = value; if (v !== value) { muta(v); onCommit?.(v); }
  };
  const arata = tinta !== null && tinta !== value && !disabled, pasul = arata ? `${tinta}%${text(tinta) ? ` · ${text(tinta)}` : ''}` : pas || text(value);
  return <div ref={bara} role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={`${value}%${text(value) ? `, ${text(value)}` : ''}`} aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : 0} {...aria}
    data-bara-progres data-mica={mica || undefined} className={`bara ${className}`} style={{ '--c': culoare } as CSSProperties}
    onPointerDown={apasa} onPointerMove={e => { if (disabled) return; if (tras.current) { e.stopPropagation(); muta(pozitie(e.clientX)); } else if (e.pointerType === 'mouse') setTinta(pozitie(e.clientX)); }}
    onPointerUp={lasa} onPointerCancel={() => { if (!tras.current) return; tras.current = false; ultim.current = start.current; onChange?.(start.current); onCancel?.(); }} onPointerLeave={() => setTinta(null)}
    onKeyDown={tasta} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onContextMenu={onMeniu ? e => { e.preventDefault(); e.stopPropagation(); onMeniu(e.clientX, e.clientY); } : undefined}>
    <span className="bara-plin" style={{ width: `${value}%` }}/>{arata && <span className="bara-tinta" style={{ left: `${tinta}%` }}/>}
    {active.filter(p => p.percent > 0 && p.percent < 100).map(p => <span key={p.id} data-milestone-point={p.percent} title={`${p.percent}% · ${p.label}`} className="bara-reper" style={{ left: `${p.percent}%` }}/>)}
    <span className="bara-text">{nume && <span data-ui-type={tip === 'operatorProgress' ? tip : 'calendarMachine'} className="bara-nume">{nume}</span>}{pasul && <span data-current-milestone-step className="bara-pas">{pasul}</span>}<span data-ui-type={tip} className="bara-procent">{value}%</span></span>
  </div>;
}
