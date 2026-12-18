"use client";
import OperationMilestoneSlider from "@/components/OperationMilestoneSlider";

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { workflowDummyColor, workflowDummyLabel } from '@/lib/workflows';

export function machineInitials(name: string) {
  const words = name.trim().split(/[\s_/-]+/u).filter(Boolean);
  if (words.length === 1) return [...words[0]].slice(0, 3).join('').toLocaleUpperCase('ro');
  return words.slice(0, 3).map(word => [...word][0]).join('').toLocaleUpperCase('ro') || '?';
}

export default function MachineProgressDial({ name, label, progress, status, color = '#6366f1', problem = false, scheduled = true, requiresScheduling = true, hasManualProgress = false, missing = false, details, instructions, onOpen, dummy = false, dummyState, onCtrlClick, busy = false, milestoneTarget, milestoneKey, milestoneNodeId }: {
  milestoneTarget?: string; milestoneKey?: string; milestoneNodeId?: string;
  name: string; label?: string; progress: number; status?: string; color?: string; problem?: boolean;
  scheduled?: boolean; requiresScheduling?: boolean; hasManualProgress?: boolean; missing?: boolean; details?: string; instructions?: string; onOpen?: () => void; dummy?: boolean; dummyState?: string; onCtrlClick?: () => Promise<void>; busy?: boolean;
}) {
  const id = useId(), anchor = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepOpen = () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  const hideLater = () => { keepOpen(); hideTimer.current = setTimeout(() => setPosition(null), 150); };
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);
  const value = Math.max(0, Math.min(100, Number.isFinite(progress) ? progress : 0));
  const state = dummy ? `DUMMY · ${workflowDummyLabel(dummyState)}` : missing ? 'De verificat' : !scheduled && !hasManualProgress ? (requiresScheduling ? 'Neprogramat' : 'Fără programare') : problem ? 'Problemă' : status === 'finished' ? 'Terminat' : status === 'running' ? 'În lucru' : status === 'paused' ? 'Pauză' : 'Planificat';
  const ink = dummy ? workflowDummyColor(dummyState) : missing ? '#d97706' : !scheduled && !hasManualProgress ? '#64748b' : problem ? '#dc2626' : status === 'finished' ? '#2563eb' : color;
  const show = () => {
    keepOpen();
    const rect = anchor.current?.getBoundingClientRect(); if (!rect) return;
    setPosition({ left: Math.max(8, Math.min(rect.left + rect.width / 2 - 120, window.innerWidth - 248)), top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 170)) });
  };
  return <>
    <button ref={anchor} type="button" disabled={busy} aria-busy={busy || undefined} data-machine-progress-dial data-machine-kind={dummy ? 'dummy' : 'machine'} data-machine-name={name} data-machine-state={state} aria-label={`${name}${label && label !== name ? ` · ${label}` : ''}: ${state}${dummy ? '' : `, ${value}%`}`} aria-describedby={position ? id : undefined}
      onMouseEnter={show} onMouseLeave={hideLater} onMouseMove={event => event.stopPropagation()} onFocus={show} onBlur={hideLater}
      onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') setPosition(null); }}
      onClick={event => { event.stopPropagation(); if (event.ctrlKey && onCtrlClick) { event.preventDefault(); setPosition(null); void onCtrlClick(); return; } if (onOpen) { setPosition(null); onOpen(); } else show(); }}
      className="pointer-events-auto relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/70 align-middle transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-indigo-500"
      style={{ color: ink }}>
      {dummy ? <span aria-hidden className="absolute inset-0 rounded-md border-2" style={{ borderColor: ink, backgroundColor: `${ink}15` }}/> : <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90" role="progressbar" aria-label={`Progres ${name}`} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3" opacity={!(scheduled || hasManualProgress) || missing ? 0.55 : 0.18} strokeDasharray={!(scheduled || hasManualProgress) || missing ? '2 3' : undefined}/>
        {(scheduled || hasManualProgress) && !missing && <circle cx="18" cy="18" r="15" pathLength="100" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${value} 100`} className="transition-[stroke-dasharray] duration-300 motion-reduce:transition-none"/>}
      </svg>}
      <span data-ui-type="calendarClock" className="relative text-[8px] font-extrabold leading-none">{machineInitials(name)}</span>
      {(problem || missing) && <span aria-hidden className="absolute -right-0.5 -top-0.5 rounded-full bg-white px-0.5 text-[9px] font-black">!</span>}
    </button>
    {position && createPortal(<div id={id} role="tooltip" data-machine-progress-tooltip onMouseEnter={keepOpen} onMouseLeave={hideLater} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onMouseMove={event => event.stopPropagation()} className="fixed z-[250] w-60 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 shadow-xl" style={{ ...position, maxHeight: `calc(100dvh - ${position.top + 8}px)` }}>
      <p className="break-words font-bold">{name}</p>{label && label !== name && <p className="mt-0.5 break-words text-[11px] text-slate-500">{label}</p>}
      <div className="mt-1.5 flex justify-between gap-2 text-[11px]"><span style={{ color: ink }}>{state}</span>{!dummy && <b>{value}%</b>}</div>
      {!dummy && <OperationMilestoneSlider target={milestoneTarget} operationKey={milestoneKey} nodeId={milestoneNodeId} value={value} onChange={() => {}} disabled aria-label={`Progres ${name}`} style={{ accentColor: ink }} className="!h-3"/>}
      {details && <p className="mt-1.5 line-clamp-3 break-words text-[10px] text-slate-500">{details}</p>}
      {instructions?.trim() && <div className="mt-2 border-t border-slate-100 pt-2" data-workflow-tooltip-instructions><p className="mb-1 text-[10px] font-semibold text-indigo-700">Instrucțiuni pentru operator</p><p className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate-700">{instructions}</p></div>}
      {onCtrlClick && <p className="mt-2 border-t pt-1 text-[10px] text-indigo-600">Ctrl + click: {dummy ? 'gri → galben → verde' : 'starea inițială → 0% → 50% → 100% → inițială'}</p>}
    </div>, document.body)}
  </>;
}
