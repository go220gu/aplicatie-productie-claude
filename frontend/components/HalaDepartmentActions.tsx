"use client";
import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Pause, Play, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useWorkflow } from '@/context/WorkflowProvider';
import { halaDepartmentRows, type HalaActionInput, type HalaDepartmentRow, type HalaOperationAction, type HalaOrder, type HalaTag } from '@/lib/halaDepartments';
import { signalWorkflow } from '@/lib/workflowClient';
import { halaOperationRequest } from '@/lib/halaOperationsClient';
import { sendFromRule } from '@/lib/notifications';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import type { WorkflowView } from '@/lib/workflows';

const labels: Record<string, string> = { idle: 'Neînceput', running: 'În lucru', paused: 'Pauză', finished: 'Terminat', problem: 'Problemă' };
export default function HalaDepartmentActions({ order, machines, tags, canEdit, onSaved, fallbackView }: { order: HalaOrder; machines: HalaTag[]; tags: HalaTag[]; canEdit: boolean; onSaved: (action?: HalaOperationAction) => void; fallbackView?: WorkflowView }) {
  const { view: sharedView } = useWorkflow(order.id), workflowsEnabled = useAppFeature('operationDependencies');
  const view = workflowsEnabled ? sharedView : fallbackView;
  const rows = useMemo(() => halaDepartmentRows(order, machines, tags, view), [order, machines, tags, view]);
  const lock = useRef(false), retry = useRef<{ signature: string; input: HalaActionInput } | null>(null);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [problem, setProblem] = useState<HalaDepartmentRow | null>(null), [description, setDescription] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const act = async (row: HalaDepartmentRow, action: HalaOperationAction, text?: string) => {
    if (lock.current || !canEdit) return;
    lock.current = true; setBusy(row.id); setError(''); setNotice('');
    const data = { orderId: order.id, machineId: row.machine.id, ...(row.nodeId ? { nodeId: row.nodeId } : {}), ...(row.key ? { key: row.key } : {}), action, expected: { status: row.status, progress: row.progress }, ...(text ? { description: text } : {}) };
    const signature = JSON.stringify(data);
    const input: HalaActionInput = retry.current?.signature === signature ? retry.current.input : { ...data, eventId: crypto.randomUUID().replaceAll('-', '').slice(0, 15) };
    retry.current = { signature, input };
    const token = pb.authStore.token, actor = pb.authStore.record?.id;
    const send = () => halaOperationRequest<{ autoScheduled?: boolean; day?: string; warning?: string }>(input, undefined, token);
    try {
      let result;
      try { result = await send(); }
      catch (failure) {
        if ((failure as { code?: string }).code !== 'DEPENDENCIES_PENDING') throw failure;
        if (!window.confirm((failure as Error).message)) { retry.current = null; return; }
        input.confirmDependencies = true; result = await send();
      }
      retry.current = null;
      if (actor !== pb.authStore.record?.id) return;
      setNotice(result.warning || (result.autoScheduled ? `Programat automat pentru ${new Date(result.day + 'T12:00:00').toLocaleDateString('ro-RO')}.` : 'Stare actualizată.'));
      dialog.current?.close(); setProblem(null); signalWorkflow([order.id]); onSaved(action);
      void sendFromRule('operator_activitate', { titlu: order.titlu || '', client: order.client || '', utilaj: row.machine.nume, operatiune: `Mod hală · ${action}` }, { comandaId: order.id, link: `/comenzi/${order.id}` }).catch(() => {});
    } catch (failure) {
      if ([400, 401, 403, 409].includes(Number((failure as { status?: number }).status))) retry.current = null;
      if (actor === pb.authStore.record?.id) { setError((failure as Error).message); onSaved(); }
    } finally { lock.current = false; setBusy(''); }
  };
  if (!rows.length) return <p className="mt-3 text-xs text-slate-500">Ești inclus direct în comandă, fără un departament asociat ție în această lucrare.</p>;
  return <section data-tour="responsibilities" aria-label="Responsabilitățile mele" className="mt-4 space-y-2 border-t border-slate-200 pt-3">
    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Responsabilitățile mele</h3>
    {rows.map(row => <div key={row.id} className={`rounded-lg border-l-4 p-3 ${row.problem ? 'border-red-500 bg-red-50' : row.status === 'finished' ? 'border-blue-500 bg-blue-50' : row.status === 'running' ? 'border-emerald-500 bg-emerald-50' : 'bg-slate-50'}`} style={!row.problem && !['finished', 'running'].includes(row.status) ? { borderLeftColor: row.machine.culoare || '#64748b' } : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-sm font-bold text-slate-900">{row.machine.nume}</span><span className={`text-xs font-semibold ${row.problem ? 'text-red-700' : 'text-slate-600'}`}>{row.problem ? 'Problemă' : labels[row.status] || row.status} · {row.progress}%</span></div>
      {row.label !== row.machine.nume && <p className="mt-1 text-xs text-slate-600">{row.label}</p>}
      {row.instructions && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{row.instructions}</p>}
      {!row.scheduled && row.status !== 'finished' && <p className="mt-1 text-xs text-amber-700">Neprogramat · se programează astăzi la Pornește</p>}
      <div className="mt-2 grid grid-cols-2 gap-1.5 min-[420px]:grid-cols-4">
        <button type="button" disabled={!canEdit || !!busy || row.status === 'running'} data-tour={canEdit ? "start" : undefined} onClick={() => void act(row, 'start')} className="flex min-h-9 items-center justify-center gap-1 rounded-md bg-emerald-600 px-2 text-xs font-semibold text-white disabled:opacity-40"><Play size={13} />{row.status === 'finished' ? 'Repornește' : 'Pornește'}</button>
        <button type="button" disabled={!canEdit || !!busy || row.status !== 'running'} onClick={() => void act(row, 'pause')} className="flex min-h-9 items-center justify-center gap-1 rounded-md bg-amber-400 px-2 text-xs font-semibold text-amber-950 disabled:opacity-40"><Pause size={13} />Pauză</button>
        <button type="button" disabled={!canEdit || !!busy || row.status === 'finished'} data-tour={canEdit ? "finish" : undefined} onClick={() => void act(row, 'finish')} className="flex min-h-9 items-center justify-center gap-1 rounded-md bg-blue-600 px-2 text-xs font-semibold text-white disabled:opacity-40"><Check size={13} />Terminat</button>
        <button type="button" aria-pressed={row.problem} disabled={!canEdit || !!busy || row.status === 'finished' && !row.problem} data-tour={canEdit ? "problem" : undefined} onClick={() => { if (row.problem) { if (window.confirm('Marchezi problema departamentului ca rezolvată?')) void act(row, 'resolve'); } else { setProblem(row); setDescription(''); dialog.current?.showModal(); } }} className={`flex min-h-9 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold disabled:opacity-40 ${row.problem ? 'bg-red-600 text-white' : 'bg-red-100 text-red-800'}`}><AlertTriangle size={13} />Problemă</button>
      </div>
    </div>)}
    {!canEdit && <p className="text-xs text-slate-500">Acțiunile necesită drept de editare în Mod hală sau Mod operator.</p>}
    {busy && <p role="status" className="text-xs text-slate-500">Se salvează…</p>}
    {notice && <p role="status" className="text-xs text-blue-700">{notice}</p>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault(); else setProblem(null); }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl backdrop:bg-slate-950/50">
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-bold">Problemă · {problem?.machine.nume}</h3><button type="button" disabled={!!busy} aria-label="Închide" onClick={() => { dialog.current?.close(); setProblem(null); }}><X size={18} /></button></div>
      <label className="block text-sm">Ce problemă ai întâmpinat?<textarea autoFocus maxLength={2000} rows={4} value={description} onChange={event => setDescription(event.target.value)} className="mt-2 w-full rounded-md border border-slate-300 p-2" /></label>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      <div className="mt-3 flex justify-end gap-2"><button type="button" disabled={!!busy} onClick={() => { dialog.current?.close(); setProblem(null); }} className="rounded-md border px-3 py-2 text-sm">Anulează</button><button type="button" disabled={!!busy || !description.trim()} onClick={() => { if (problem) void act(problem, 'problem', description); }} className="rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Semnalează problema</button></div>
    </dialog>
  </section>;
}
