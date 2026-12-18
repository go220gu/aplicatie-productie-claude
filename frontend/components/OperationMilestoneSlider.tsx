"use client";
import type { ComponentProps } from 'react';
import MilestoneProgress from '@/components/MilestoneProgress';
import { useOperationMilestones } from '@/hooks/useOperationMilestones';
import { currentMilestoneStep } from '@/lib/progressMilestones';
import { useAppFeature } from '@/context/AppFeaturesProvider';
const tones = { neutral: 'border-slate-200 bg-slate-50 text-slate-600', current: 'border-indigo-200 bg-indigo-50 text-indigo-700', working: 'border-amber-200 bg-amber-50 text-amber-800', complete: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
export default function OperationMilestoneSlider({ target, operationKey, nodeId, disabled, typographyRole = 'calendarProgress', ...props }: Omit<ComponentProps<typeof MilestoneProgress>, 'points' | 'skipped' | 'onSkip'> & { target?: string; operationKey?: string; nodeId?: string; typographyRole?: 'calendarProgress' | 'operatorProgress' }) {
  const milestones = useOperationMilestones(target, operationKey, nodeId);
  const requiresMilestones = useAppFeature('progressMilestones') && !!target;
  const step = milestones.operation && currentMilestoneStep(props.value, milestones.operation.points, milestones.operation.skipped);
  return <>
    <MilestoneProgress {...props} disabled={disabled || milestones.busy || requiresMilestones && !milestones.operation} points={milestones.operation?.points} skipped={milestones.operation?.skipped}
      onSkip={!disabled && milestones.operation?.canEdit ? id => { void milestones.toggleSkip(id); } : undefined}/>
    {step && <div className="mt-0.5 flex items-start gap-1"><p data-ui-type={typographyRole} data-current-milestone-step aria-live="polite" className={`min-w-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${tones[step.tone]}`}>{step.text}</p>
      {!disabled && milestones.operation?.canRefresh && <button type="button" disabled={milestones.busy} onClick={() => { void milestones.refreshDefinition(); }} aria-label="Actualizează reperele operației" title="Preia reperele actuale din administrare; procentul de progres se păstrează" className="ml-auto shrink-0 text-[10px] text-slate-400 hover:text-indigo-600">↻</button>}
    </div>}
    {milestones.error && <p role="alert" className="mt-1 text-[10px] text-amber-700">{milestones.error}<button type="button" onClick={milestones.retry} className="ml-1 underline">Reîncearcă reperele</button></p>}
  </>;
}
