"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { MachineCalendarTask } from '@/lib/machineCalendar';
import type { CalendarOperationAction, CalendarOperationResult } from '@/lib/calendarOperationActions';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { orderedWorkflowNodes, type WorkflowView, type WorkflowNodeView } from '@/lib/workflows';
import { useWorkflowContext } from '@/context/WorkflowProvider';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import OperationMilestoneSlider from '@/components/OperationMilestoneSlider';
import { useQuickProgress } from '@/context/QuickProgressProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { anunta } from '@/components/ui/Anulare';

const valoare = (node: WorkflowNodeView) => node.kind === 'dummy' ? node.dummyState === 'green' ? 100 : node.dummyState === 'yellow' ? 50 : 0 : node.progress;
const TREPTE = [[0, 'Neînceput'], [50, 'În progres'], [100, 'Terminat']] as const;
const scrieProgres = (target: string, view: WorkflowView, node: WorkflowNodeView, progress: number) => workflowRequest<{ view: WorkflowView; warning?: string }>({ action: 'setProgress', target, revision: view.revision, signature: view.signature, requestId: crypto.randomUUID().replaceAll('-', '').slice(0, 15), changes: [{ nodeId: node.id, progress, expected: node.kind === 'dummy' ? { dummyState: node.dummyState || 'grey' } : { progress: node.progress, status: node.status } }] });

/** Toate departamentele unei lucrări, câte o bară fiecare. Mutarea unei bare se salvează imediat și se poate anula șase secunde. */
export default function CalendarProgressEditor({ target, onClose, inline = false, readOnly = false, operations = [], onOperationAction }: { target: string; onClose?: () => void; inline?: boolean; readOnly?: boolean; operations?: MachineCalendarTask[]; onOperationAction?: (task: MachineCalendarTask, action: CalendarOperationAction) => Promise<CalendarOperationResult> }) {
  const quick = useQuickProgress(), operationEditing = useAppFeature('calendarOperationEditing'), canAdjust = operationEditing && !readOnly && (!inline || quick.allowed);
  const dialog = useRef<HTMLDialogElement>(null), coada = useRef<Promise<unknown>>(Promise.resolve()), asteapta = useRef(0), context = useWorkflowContext();
  const [view, setView] = useState<WorkflowView | null>(null), [draft, setDraft] = useState<Record<string, number>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0), [notice, setNotice] = useState('');
  const [problemNode, setProblemNode] = useState(''), [problemText, setProblemText] = useState('');
  const actual = useRef<WorkflowView | null>(null);
  const primeste = (next: WorkflowView, anunt = true) => { actual.current = next; setView(next); if (anunt) { context?.publish(next); signalWorkflow([target, next.root]); } };
  /** Salvările merg una după alta: fiecare pornește de la starea confirmată de server. */
  const inRand = (lucru: () => Promise<void>) => {
    asteapta.current++; setBusy(true); setError(''); setNotice('');
    const p = coada.current.then(lucru).catch(async e => {
      setError(e instanceof Error ? e.message : 'Salvarea a eșuat. Încearcă din nou.'); setDraft({});
      try { primeste(await workflowRequest<WorkflowView>({ action: 'progressRead', target }), false); } catch { /* rămâne starea de dinainte */ }
    }).finally(() => { if (!--asteapta.current) setBusy(false); });
    coada.current = p; return p;
  };
  const muta = (id: string, progress: number) => inRand(async () => {
    const v = actual.current, node = v?.nodes.find(n => n.id === id); if (!v || !node || valoare(node) === progress) return;
    const inainte = valoare(node), r = await scrieProgres(target, v, node, progress);
    primeste(r.view); setDraft(old => { const next = { ...old }; if (next[id] === progress) delete next[id]; return next; });
    if (r.warning) { setNotice(r.warning); return; }
    anunta(`${node.machineName}: ${inainte}% → ${progress}%`, () => {
      const p = coada.current.then(async () => {
        const acum = await workflowRequest<WorkflowView>({ action: 'progressRead', target }), n = acum.nodes.find(x => x.id === id);
        if (!n || valoare(n) !== progress) throw new Error('Progresul a fost schimbat între timp. Nu s-a anulat nimic.');
        primeste((await scrieProgres(target, acum, n, inainte)).view);
      });
      coada.current = p.catch(() => {}); return p;
    });
  });
  const perform = (task: MachineCalendarTask, action: CalendarOperationAction) => {
    if (!onOperationAction || !canAdjust || view?.closed) return;
    return inRand(async () => {
      const result = await onOperationAction(task, action); setProblemNode(''); setProblemText('');
      primeste(await workflowRequest<WorkflowView>({ action: 'progressRead', target })); setNotice(result.warning || 'Modificarea a fost salvată.');
    });
  };
  useUnsavedChanges(() => asteapta.current > 0);
  useEffect(() => { if (inline) return; const current = dialog.current; current?.showModal(); return () => current?.close(); }, [inline]);
  useEffect(() => {
    const controller = new AbortController();
    workflowRequest<WorkflowView>({ action: inline ? 'milestonesView' : 'progressRead', target }, controller.signal).then(next => { if (!controller.signal.aborted) { actual.current = next; setView(next); setDraft({}); setError(''); } }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [target, attempt, inline]);
  const randuri = <>
    {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}<button type="button" disabled={busy} onClick={() => setAttempt(value => value + 1)} className="ml-2 underline">Reîncarcă</button></p>}
    {!view && !error && <div aria-hidden className="space-y-1.5"><div className="bara ui-skeleton"/><div className="bara ui-skeleton"/></div>}
    {view && !view.nodes.length && <p className="text-sm text-slate-500">Nu există departamente sau repere asociate acestei lucrări.</p>}
    {view && <ul className="apare space-y-1.5">{orderedWorkflowNodes(view.nodes).map(node => {
      const dummy = node.kind === 'dummy', value = draft[node.id] ?? valoare(node), nume = `${node.machineName}${node.label !== node.machineName ? ` · ${node.label}` : ''}`;
      const task = operations.find(task => node.binding?.type === 'task' ? task.order._standaloneTaskId === node.binding.taskId : node.binding?.type === 'order' && task.order.id === node.binding.orderId && task.key === node.binding.key);
      const inactiv = !canAdjust || !!node.missing || !!view.closed, schimba = (v: number) => setDraft(old => ({ ...old, [node.id]: v }));
      const stare = [node.missing && 'Operație indisponibilă', node.problem && 'Problemă semnalată', !inline && !dummy && !node.scheduled && 'Neprogramat'].filter(Boolean).join(' · ');
      return <li key={node.id} data-progress-row={node.id}>
        <div className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1">{dummy ? <div role="radiogroup" aria-label={`Progres ${node.label}`} className="bara-trepte"><span data-ui-type="calendarMachine" className="bara-nume">{nume}</span>{TREPTE.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} disabled={inactiv} onClick={() => { schimba(v); void muta(node.id, v); }}>{t}</button>)}</div>
            : <OperationMilestoneSlider target={target} nodeId={node.id} nume={nume} culoare={node.problem ? '#c2352b' : node.color} aria-label={`Progres ${node.label}`} value={value} disabled={inactiv} onChange={schimba} onCommit={v => void muta(node.id, v)}/>}</div>
          {onOperationAction && task && <div className="flex h-9 shrink-0 items-center gap-1">
            <button type="button" disabled={inactiv || busy} onClick={() => void perform(task, { type: node.status === 'finished' ? 'reopen' : 'finish' })} className="inline-flex h-8 w-[6.6rem] items-center justify-center gap-1 rounded border border-slate-300 bg-white text-xs font-medium hover:bg-slate-50 disabled:opacity-40">{node.status === 'finished' ? <RotateCcw size={13}/> : <Check size={13}/>}{node.status === 'finished' ? 'Redeschide' : 'Gata'}</button>
            <button type="button" disabled={inactiv || busy} aria-pressed={!!node.problem} onClick={() => { if (node.problem) void perform(task, { type: 'resolveProblem' }); else { setProblemNode(problemNode === node.id ? '' : node.id); setProblemText(''); } }} className={`inline-flex h-8 w-[5.8rem] items-center justify-center gap-1 rounded border text-xs font-medium disabled:opacity-40 ${node.problem ? 'border-red-600 bg-red-600 text-white' : 'border-slate-300 bg-white text-red-700 hover:bg-red-50'}`}><TriangleAlert size={13}/>{node.problem ? 'Rezolvă' : 'Problemă'}</button>
          </div>}
        </div>
        {(stare || !!task?.plan.pending_problem_alert) && <p className={`mt-0.5 text-xs ${node.problem || node.missing ? 'text-red-700' : 'text-slate-500'}`}>{stare}{task && !!task.plan.pending_problem_alert && <button type="button" disabled={inactiv || busy} onClick={() => void perform(task, { type: 'retryProblem' })} className="ml-2 text-red-700 underline">Retrimite</button>}</p>}
        {task && problemNode === node.id && <form className="mt-1.5 flex gap-1.5" onSubmit={event => { event.preventDefault(); void perform(task, { type: 'problem', description: problemText }); }}><textarea aria-label={`Problema ${node.label}`} placeholder="Descrie problema" autoFocus required rows={2} disabled={busy} value={problemText} onChange={event => setProblemText(event.target.value)} className="min-w-0 flex-1 rounded border border-red-300 px-2 py-1 text-sm"/><button disabled={busy || !problemText.trim()} className="self-end rounded bg-red-600 px-3 py-1.5 text-sm text-white disabled:opacity-40">Trimite</button></form>}
      </li>;
    })}</ul>}
  </>;
  if (inline) return <section aria-label="Progres"><div className="mb-2 flex items-baseline justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Progres</h3><span role="status" className="text-xs text-slate-500">{notice || (busy ? 'Se salvează…' : canAdjust && view?.nodes.length ? 'click pe bară' : '')}</span></div>{randuri}</section>;
  const inchide = () => onClose?.();
  return createPortal(<dialog ref={dialog} aria-label="Progresul departamentelor" onCancel={event => { event.preventDefault(); inchide(); }} onPointerDown={event => { event.stopPropagation(); if (event.target === dialog.current) inchide(); }} onMouseDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()} className="m-auto w-[min(94vw,640px)] max-h-[90dvh] overflow-hidden rounded border border-slate-300 bg-white p-0 shadow-2xl backdrop:bg-slate-950/40">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex items-start gap-3 border-b border-slate-200 px-4 py-3"><div className="min-w-0 flex-1"><h2 data-ui-type="calendarWindowHeading" className="text-base font-semibold text-slate-900">Progresul departamentelor</h2><p className="truncate text-sm text-slate-500">{view ? [view.number && `#${view.number}`, view.client, view.title].filter(Boolean).join(' · ') : 'Se încarcă…'}</p></div><button type="button" aria-label="Închide progresele" onClick={inchide} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><X size={18}/></button></header>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-4">{randuri}</div>
      <footer role="status" className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">{notice || (busy ? 'Se salvează…' : canAdjust ? 'Click pe bară: progresul se salvează imediat.' : 'Doar vizualizare')}</footer>
    </div>
  </dialog>, document.body);
}
