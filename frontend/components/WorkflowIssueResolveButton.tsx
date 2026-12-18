"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import { workflowIssueAction, type WorkflowIssue } from '@/lib/workflowIssues';

/** An order includes all its issues; standalone tasks use their original calendar record. */
function WorkflowIssueResolveButtonContent({ orderId, taskId, className, onResolved }: { orderId?: string | null; taskId?: string | null; className?: string; onResolved?: () => void }) {
  const [issues, setIssues] = useState<WorkflowIssue[]>([]);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const dialog = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const request = ++generation.current;
      if (!orderId && !taskId) { setIssues([]); return; }
      try {
        const filter = orderId ? pb.filter('order_ref={:id} && state!="resolved"', { id: orderId }) : pb.filter('source_collection="calendar_entries" && source_record={:id} && state!="resolved"', { id: taskId });
        const rows = await pb.collection('workflow_issues').getFullList<WorkflowIssue>({ filter, sort: 'created', requestKey: null });
        if (alive && request === generation.current) setIssues(rows);
      } catch { /* Unavailable modules must not show an unusable resolution action. */ }
    };
    setIssues([]); setOpen(false); setError(''); void load();
    const subscription = pb.collection('workflow_issues').subscribe('*', () => void load()).catch(() => null);
    const timer = window.setInterval(() => void load(), 30000);
    return () => { alive = false; window.clearInterval(timer); void subscription.then(unsubscribe => unsubscribe?.()); };
  }, [orderId, taskId]);
  useEffect(() => { if (open) dialog.current?.querySelector<HTMLButtonElement>('button')?.focus(); }, [open]);
  const close = () => { if (!busy) { setOpen(false); setError(''); trigger.current?.focus(); } };
  const resolve = async (issue: WorkflowIssue) => {
    const override = issue.owner !== pb.authStore.record?.id;
    if (override && !window.confirm('Nu tu erai responsabil pentru această problemă. Ești sigur că vrei să o închizi? Confirmarea va rămâne în istoricul problemei.')) return;
    setBusy(true); setError('');
    try {
      await workflowIssueAction(issue, 'quick_resolve', { confirm_other_owner: override, order_ref: orderId || '', source_record: taskId || '' });
      generation.current++;
      setIssues(current => current.filter(item => item.id !== issue.id)); setOpen(false); onResolved?.();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Problema nu a fost rezolvată.'); setOpen(true); }
    finally { setBusy(false); }
  };
  if (!issues.length && !error) return null;
  return <>
    <button ref={trigger} type="button" role="menuitem" disabled={busy} className={className || 'block w-full rounded px-3 py-2 text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus:bg-emerald-50'} onClick={event => { event.stopPropagation(); if (issues.length === 1) void resolve(issues[0]); else setOpen(true); }}>Problemă rezolvată</button>
    {open && createPortal(<div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4" style={{ zIndex: 200000 }} onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }} onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'Tab') {
        const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || []);
        if (!buttons.length) { event.preventDefault(); return; }
        if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0]?.focus(); }
      }
    }}><div ref={dialog} role="dialog" aria-modal="true" aria-label="Alege problema rezolvată" className="max-h-[70dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">Ce problemă ai rezolvat?</h3><button type="button" disabled={busy} onClick={close} aria-label="Închide">✕</button></div>
      {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
      {issues.map(issue => <button type="button" key={issue.id} disabled={busy} onClick={() => void resolve(issue)} className="mb-1 block w-full rounded-lg border p-2 text-left text-sm text-slate-800 hover:bg-emerald-50 disabled:opacity-50">{issue.title}</button>)}
      {busy && <p role="status" className="text-xs text-slate-500">Se salvează…</p>}
    </div></div>, document.body)}
  </>;
}

export default function WorkflowIssueResolveButton(props: ComponentProps<typeof WorkflowIssueResolveButtonContent>) {
  return <FeatureGate id="workflowIssues"><WorkflowIssueResolveButtonContent {...props} /></FeatureGate>;
}
