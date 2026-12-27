"use client";
import { GitBranch, LayoutTemplate } from 'lucide-react';
import { useWorkflow } from '@/context/WorkflowProvider';
import { findWorkflowNode, orderedWorkflowNodes, workflowRequiresScheduling, workflowShowsOnCalendar } from '@/lib/workflows';
import { dependencyStatusText } from '@/lib/operationDependencies';
import type { ReactNode } from 'react';
import MachineProgressDial from '@/components/MachineProgressDial';
import { useQuickProgress } from '@/context/QuickProgressProvider';
export function WorkflowButtons({ orderId, target = orderId, disabled = false }: { orderId?: string; target?: string; operationKey?: string; disabled?: boolean }) {
  const { context, view } = useWorkflow(target);
  if (!context || !target) return null;
  return <span className="inline-flex gap-1"><button type="button" aria-label="Deschide workflow" disabled={disabled} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); context.open(target); }} className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white/90 px-2 py-1 text-[10px] font-semibold text-indigo-700"><GitBranch size={11}/>Workflow</button>{view?.canEdit && <button type="button" aria-label="Șabloane workflow" title="Aplică un șablon" disabled={disabled} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); context.open(target, true); }} className="rounded border bg-white/90 px-1.5 text-indigo-700"><LayoutTemplate size={12}/></button>}</span>;
}
export function WorkflowBadge({ orderId, operationKey, compact = false }: { orderId?: string; operationKey: string; compact?: boolean }) {
  const { context, view } = useWorkflow(orderId);
  if (!context || !orderId) return null;
  const node = view && findWorkflowNode(view, orderId, operationKey);
  if (!node || node.dependency.state === 'none') return null;
  const text = dependencyStatusText(node.dependency);
  return <button type="button" data-operation-dependency={node.dependency.state} aria-label={text} title={text} onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); }} onClick={e => { e.stopPropagation(); context.open(orderId); }} className={`pointer-events-auto inline-flex max-w-full items-center gap-1 text-[10px] ${node.dependency.state === 'ready' ? 'text-emerald-700' : 'text-amber-700'}`}><GitBranch size={11}/>{!compact && <span className="truncate">{text}</span>}</button>;
}
export function WorkflowOverview({ target, fallback = null }: { target?: string; fallback?: ReactNode }) {
  const { context, view } = useWorkflow(target), quick = useQuickProgress();
  if (!view?.saved || !context || !target) return fallback;
  const operations = view.nodes.filter(node => node.kind !== 'dummy' && workflowRequiresScheduling(node));
  const scheduled = operations.filter(node => node.scheduled).length;
  const visible = orderedWorkflowNodes(view.nodes).filter(node => workflowShowsOnCalendar(node));
  return <div className="mt-1 space-y-0.5" data-workflow-overview><div className="flex flex-wrap items-center gap-1" data-machine-progress-list>{visible.map(node => <MachineProgressDial key={node.id} milestoneTarget={target} milestoneNodeId={node.id} hasManualProgress={!!node.manualProgress && !node.binding} requiresScheduling={workflowRequiresScheduling(node)} dummy={node.kind === 'dummy'} dummyState={node.dummyState} busy={quick.busy} onCtrlClick={quick.allowed && !node.missing ? () => quick.cycle({ target, nodeId: node.id, expected: node.kind === 'dummy' ? { dummyState: node.dummyState || 'grey' } : { progress: node.progress, status: node.status } }) : undefined} name={node.machineName} label={node.label} progress={node.progress} instructions={node.instructions} status={node.status} color={node.color} scheduled={node.scheduled} missing={node.missing} problem={node.problem} details={node.kind === 'dummy' ? (workflowRequiresScheduling(node) ? 'DUMMY de urmarit; fara programare pe departament.' : 'Reper vizual, fara programare.') : [node.start, dependencyStatusText(node.dependency)].filter(Boolean).join(' · ')} onOpen={() => context.open(target)}/>)}</div><button type="button" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); context.open(target); }} className="text-[9px] text-slate-500">{scheduled} din {operations.length} operații programate · Workflow</button></div>;
}
export function WorkflowInstructions({ target, operationKey, fallback = '', compact = false }: { target: string; operationKey: string; fallback?: string; compact?: boolean }) {
  const { view } = useWorkflow(target), node = view && findWorkflowNode(view, target, operationKey);
  if (!node?.instructions || node.instructions.trim() === fallback.trim()) return null;
  return <div data-workflow-job-instructions className={`mb-2 rounded border border-indigo-200 bg-indigo-50 p-2 text-indigo-950 ${compact ? 'text-[11px]' : 'text-sm'}`}><b className={`mb-1 block text-indigo-700 ${compact ? 'text-[10px]' : 'text-xs'}`}>Instrucțiuni workflow</b><p data-ui-type={compact ? "calendarJobDetails" : "operatorInstructions"} className="whitespace-pre-wrap break-words">{node.instructions}</p></div>;
}
export function WorkflowJobHeading({ target, title, client, number, standalone, variant = 'calendar' }: { target?: string; title?: string; client?: string; number?: string; standalone: boolean; variant?: 'calendar' | 'operator' }) {
  const { view } = useWorkflow(target);
  const linked = !!view?.linkedOrderId;
  return <div><div data-ui-type={variant === "operator" ? "operatorNumber" : "calendarJobDetails"} className="font-mono text-[10px]">{linked ? <><span>#{view.number || '—'} · </span><span data-ui-type={variant === 'operator' ? 'operatorClient' : 'calendarJobTitle'}>{view.client}</span></> : standalone ? 'Task fără comandă' : `#${number || '—'}`}</div><div data-ui-type={variant === "operator" ? standalone || linked ? "operatorTitle" : "operatorClient" : "calendarJobTitle"} className="break-words text-xs font-bold">{linked ? view.title : standalone ? title : client || title}</div>{!standalone && !linked && <div data-ui-type={variant === "operator" ? "operatorTitle" : "calendarJobTitle"} className="text-xs break-words">{title}</div>}</div>;
}

export function WorkflowReference({target,fallback}:{target?:string;fallback:string}) { const {view}=useWorkflow(target);return <>{view?.linkedOrderId?view.number||'COMANDĂ':fallback}</>; }
