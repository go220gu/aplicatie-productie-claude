"use client";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { MachineCalendarTask } from '@/lib/machineCalendar';
import type { CalendarOperationAction, CalendarOperationResult } from '@/lib/calendarOperationActions';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { orderedWorkflowNodes, type WorkflowView } from '@/lib/workflows';
import { useWorkflowContext } from '@/context/WorkflowProvider';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import OperationMilestoneSlider from '@/components/OperationMilestoneSlider';
import { useQuickProgress } from '@/context/QuickProgressProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';

const values = (view: WorkflowView) => Object.fromEntries(view.nodes.map(node => [node.id, node.kind === 'dummy' ? node.dummyState === 'green' ? 100 : node.dummyState === 'yellow' ? 50 : 0 : node.progress]));
export type ProgressEditorState = { dirty: boolean; saving: boolean; save: () => Promise<boolean> };
export default function CalendarProgressEditor({ target, onClose, inline = false, readOnly = false, onEditorState, operations = [], onOperationAction }: { target: string; onClose?: () => void; inline?: boolean; readOnly?: boolean; onEditorState?: (state: ProgressEditorState | null) => void; operations?: MachineCalendarTask[]; onOperationAction?: (task: MachineCalendarTask, action: CalendarOperationAction) => Promise<CalendarOperationResult> }) {
  const quick = useQuickProgress(), operationEditing = useAppFeature('calendarOperationEditing'), canAdjust = operationEditing && !readOnly && (!inline || quick.allowed);
  const dialog = useRef<HTMLDialogElement>(null), saving = useRef(false), context = useWorkflowContext();
  const [view, setView] = useState<WorkflowView | null>(null), [draft, setDraft] = useState<Record<string, number>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0), [notice, setNotice] = useState('');
  const changes = view ? view.nodes.filter(node => !node.missing && draft[node.id] !== values(view)[node.id]) : [];
  const [problemNode, setProblemNode] = useState(''), [problemText, setProblemText] = useState('');
  const perform = async (task: MachineCalendarTask, action: CalendarOperationAction) => {
    if (!onOperationAction || !canAdjust || saving.current || view?.closed) return;
    if (changes.length && !await save(false)) return;
    saving.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await onOperationAction(task, action);
      setProblemNode(''); setProblemText('');
      const next = await workflowRequest<WorkflowView>({ action: 'progressRead', target });
      setView(next); setDraft(values(next)); context?.publish(next); signalWorkflow([target, next.root]);
      setNotice(result.warning || 'Modificarea a fost salvată.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Actualizarea nu a putut fi confirmată. Reîncarcă progresele.'); }
    finally { saving.current = false; setBusy(false); }
  };
  useUnsavedChanges(() => saving.current || !!changes.length);
  useEffect(() => { if (inline) return; const current = dialog.current; current?.showModal(); return () => current?.close(); }, [inline]);
  useEffect(() => {
    const controller = new AbortController();
    workflowRequest<WorkflowView>({ action: inline ? 'milestonesView' : 'progressRead', target }, controller.signal).then(next => { if (!controller.signal.aborted) { setView(next); setDraft(values(next)); setError(''); } }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [target, attempt, inline]);
  const close = () => { if (!saving.current && (!changes.length || window.confirm('Renunți la ajustările nesalvate?'))) onClose?.(); };
  const save = async (closeAfterSave = true) => {
    if (saving.current) return false;
    if (!changes.length) return true;
    if (!canAdjust || !view) return false;
    saving.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await workflowRequest<{ view: WorkflowView; warning?: string }>({ action: 'setProgress', target, revision: view.revision, signature: view.signature, requestId: crypto.randomUUID().replaceAll('-', '').slice(0, 15), changes: changes.map(node => ({ nodeId: node.id, progress: draft[node.id], expected: node.kind === 'dummy' ? { dummyState: node.dummyState || 'grey' } : { progress: node.progress, status: node.status } })) });
      setView(result.view); setDraft(values(result.view)); context?.publish(result.view); signalWorkflow([target, result.view.root]); if (result.warning) window.alert(result.warning); if (!inline && closeAfterSave) onClose?.();
      return true;
    } catch (error) { setError(error instanceof Error ? error.message : 'Salvarea a eșuat. Ajustările sunt păstrate.'); return false; }
    finally { saving.current = false; setBusy(false); }
  };
  useLayoutEffect(() => {
    onEditorState?.({ dirty: !!changes.length, saving: busy, save });
    return () => onEditorState?.(null);
  });
  const content = (
    <div className={inline ? "rounded-lg border border-indigo-100 bg-white" : "flex max-h-[85dvh] flex-col"}>
      {inline ? <p className="border-b border-indigo-100 px-2 py-1.5 text-[11px] font-semibold text-indigo-700">Departamente și progres</p> : (<header className="flex items-start gap-2 border-b px-3 py-2"><div className="min-w-0 flex-1"><h2 data-ui-type="calendarWindowHeading" className="text-sm font-bold">Progresul departamentelor</h2><p className="truncate text-[11px] text-slate-500">{view ? [view.number && `#${view.number}`, view.client, view.title].filter(Boolean).join(' · ') : 'Se încarcă…'}</p></div><button type="button" aria-label="Închide progresele" disabled={busy} onClick={close} className="rounded border p-1"><X size={14}/></button></header>)}
      {error && <div role="alert" className="bg-red-50 px-3 py-2 text-xs text-red-700">{error}<button type="button" disabled={busy} onClick={() => { if (!changes.length || window.confirm('Reîncarci și renunți la ajustările nesalvate?')) setAttempt(value => value + 1); }} className="ml-2 underline">Reîncarcă</button></div>}
      <div className={inline ? "max-h-64 space-y-1 overflow-y-auto overscroll-contain p-2" : "min-h-0 space-y-2 overflow-y-auto overscroll-contain p-3"}>
        {view && !view.nodes.length && <p className="text-xs text-slate-500">Nu există departamente sau repere asociate acestei lucrări.</p>}
        {view && orderedWorkflowNodes(view.nodes).map(node => {
          const dummy = node.kind === 'dummy', value = draft[node.id] ?? 0;
          const task = operations.find(task => node.binding?.type === 'task' ? task.order._standaloneTaskId === node.binding.taskId : node.binding?.type === 'order' && task.order.id === node.binding.orderId && task.key === node.binding.key);
          const actionsDisabled = !canAdjust || busy || node.missing || view.closed;
          const Row = inline ? 'details' : 'div';
          return <Row key={node.id} data-progress-row={node.id} className={`rounded-lg border px-2.5 py-2 ${changes.some(item => item.id === node.id) ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'}`}>
            {onOperationAction && <div className="mb-1 flex items-center justify-between gap-2 text-[9px]">
              <span className={node.problem ? 'text-red-600' : node.status === 'finished' ? 'text-blue-600' : 'text-slate-400'}>{dummy ? 'Reper vizual' : node.scheduled ? 'Programat' : 'Neprogramat'}</span>
              {task && <div className="flex gap-1">
                <button type="button" disabled={actionsDisabled} onClick={() => void perform(task, { type: node.status === 'finished' ? 'reopen' : 'finish' })} className="inline-flex items-center gap-1 rounded border border-blue-200 px-1.5 py-0.5 text-blue-700 disabled:opacity-40">{node.status === 'finished' ? <RotateCcw size={11}/> : <Check size={11}/>}{node.status === 'finished' ? 'Redeschide' : 'Gata'}</button>
                <button type="button" disabled={actionsDisabled} aria-pressed={!!node.problem} onClick={() => { if (node.problem) void perform(task, { type: 'resolveProblem' }); else { setProblemNode(problemNode === node.id ? '' : node.id); setProblemText(''); } }} className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 disabled:opacity-40 ${node.problem ? 'border-red-500 bg-red-600 text-white' : 'border-red-200 text-red-700'}`}><TriangleAlert size={11}/>{node.problem ? 'Rezolvă' : 'Problemă'}</button>
                {!!task.plan.pending_problem_alert && <button type="button" disabled={actionsDisabled} onClick={() => void perform(task, { type: 'retryProblem' })} className="text-red-700 underline">Retrimite</button>}
              </div>}
            </div>}
            {task && problemNode === node.id && <form className="mb-1 flex gap-1" onSubmit={event => { event.preventDefault(); void perform(task, { type: 'problem', description: problemText }); }}><textarea aria-label={`Problema ${node.label}`} autoFocus required rows={2} disabled={actionsDisabled} value={problemText} onChange={event => setProblemText(event.target.value)} className="min-w-0 flex-1 rounded border border-red-200 px-1 py-0.5 text-xs"/><button disabled={actionsDisabled || !problemText.trim()} className="self-end rounded bg-red-600 px-2 py-1 text-[10px] text-white disabled:opacity-40">Trimite</button><button type="button" disabled={busy} onClick={() => setProblemNode('')} aria-label="Anulează problema" className="self-start"><X size={12}/></button></form>}
            {inline && <summary data-ui-type="calendarMachine" className="cursor-pointer text-[11px] font-semibold text-slate-700">{node.machineName}{node.label !== node.machineName ? ` · ${node.label}` : ''} <span data-ui-type="calendarProgress" className="float-right text-indigo-600">{value}%</span></summary>}
            <div className="mb-1 flex min-w-0 items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: node.color }}/><span className="min-w-0 flex-1 truncate text-xs font-semibold" title={`${node.machineName} · ${node.label}`}>{inline ? 'Progres' : node.machineName}{!inline && node.label !== node.machineName ? ` · ${node.label}` : ''}</span>{dummy ? <span className="text-[9px] text-slate-400">DUMMY</span> : <label className="flex items-center gap-0.5 text-[10px]"><input data-ui-type="calendarProgress" type="number" min={0} max={100} step={1} aria-label={`Procent ${node.label}`} disabled={!canAdjust || busy || node.missing || view.closed} value={value} onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0 && value <= 100) { setDraft(old => ({ ...old, [node.id]: value })); setNotice(''); } }} className="w-12 rounded border bg-white px-1 py-0.5 text-right"/>%</label>}</div>
            {dummy ? <input type="range" aria-label={`Progres ${node.label}`} min={0} max={2} step={1} value={value / 50} disabled={!canAdjust || busy || view.closed} onChange={event => setDraft(old => ({ ...old, [node.id]: Number(event.target.value) * 50 }))} className="block h-4 w-full accent-indigo-600"/> : <OperationMilestoneSlider target={target} nodeId={node.id} aria-label={`Progres ${node.label}`} value={value} disabled={!canAdjust || busy || node.missing || view.closed} onChange={next => { setDraft(old => ({ ...old, [node.id]: next })); setNotice(''); }}/>}
            {dummy ? <div className="mt-0.5 flex justify-between text-[9px] text-slate-500"><span>Neînceput</span><span>În progres</span><span>Terminat</span></div> : (node.missing || node.problem) && <p className="mt-0.5 text-[9px] text-red-600">{[node.missing && 'Operație indisponibilă', node.problem && 'Problemă semnalată'].filter(Boolean).join(' · ')}</p>}
          </Row>;
        })}
      </div>
      <footer className="flex items-center gap-2 border-t bg-slate-50 px-3 py-2"><span role="status" className="mr-auto text-[10px] text-slate-500">{notice || (inline ? busy ? 'Se salvează progresul…' : changes.length ? `${changes.length} ajustări · salvare automată la închidere` : 'Progresul se salvează automat la închiderea ferestrei.' : changes.length ? `${changes.length} ajustări · Ctrl+Enter: salvează` : 'Ajustează barele, apoi salvează.')}</span>{!inline && <><button type="button" disabled={busy} onClick={close} className="rounded border bg-white px-2 py-1.5 text-xs">Închide</button><button type="button" disabled={!canAdjust || busy || !changes.length || view?.closed} onClick={() => void save()} className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Salvează'}</button></>}</footer>
    </div>
  );
  if (inline) return content;
  return createPortal(<dialog ref={dialog} aria-label="Progresul departamentelor" onCancel={event => { event.preventDefault(); close(); }} onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onKeyDown={event => { event.stopPropagation(); if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); void save(); } }} className="m-auto w-[min(94vw,520px)] max-h-[85dvh] overflow-hidden rounded-xl border bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
    {content}
  </dialog>, document.body);
}
