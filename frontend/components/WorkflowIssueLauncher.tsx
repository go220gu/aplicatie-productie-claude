"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { WORKFLOW_ISSUE_CREATE_EVENT } from '@/lib/workflowIssueLauncher';
import { issueUserName, workflowIssueRequest, type IssueUser } from '@/lib/workflowIssues';

const IssueForm = lazy(() => import('@/components/WorkflowIssueForm'));
type Launch = { userId: string; orderId: string; key: number };

function WorkflowIssueLauncherContent() {
  const { user } = useAuth();
  const userId = user?.id as string | undefined;
  const [launch, setLaunch] = useState<Launch | null>(null), [notice, setNotice] = useState('');
  const serial = useRef(0), opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!userId) return;
    const open = (event: Event) => {
      const value = (event as CustomEvent<{ orderId?: unknown }>).detail?.orderId;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setLaunch({ userId, orderId: typeof value === 'string' ? value.trim().slice(0, 30) : '', key: ++serial.current });
      setNotice('');
    };
    window.addEventListener(WORKFLOW_ISSUE_CREATE_EVENT, open);
    return () => window.removeEventListener(WORKFLOW_ISSUE_CREATE_EVENT, open);
  }, [userId]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 6000); return () => clearTimeout(timer); }, [notice]);
  const close = () => { setLaunch(null); queueMicrotask(() => { if (opener.current?.isConnected) opener.current.focus(); }); };
  if (typeof document === 'undefined') return null;
  return createPortal(<>
    {launch && launch.userId === userId && userId && <IssueLaunch key={`${userId}:${launch.key}`} orderId={launch.orderId} onClose={close} onCreated={() => { close(); setNotice('Problema a fost semnalată. Destinatarii vor fi notificați.'); }} />}
    {notice && <div role="status" className="fixed bottom-4 left-3 z-[160] flex max-w-[calc(100vw-1.5rem)] items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 shadow-lg"><span>{notice}</span><button type="button" aria-label="Închide confirmarea raportării" onClick={() => setNotice('')}>×</button></div>}
  </>, document.body);
}

function IssueLaunch({ orderId, onClose, onCreated }: { orderId: string; onClose: () => void; onCreated: () => void }) {
  const [users, setUsers] = useState<IssueUser[] | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([workflowIssueRequest('/health', { signal: controller.signal }), pb.collection('users').getFullList<IssueUser>({ fields: 'id,name,nume_complet,email', requestKey: null, signal: controller.signal })]).then(([, people]) => {
      if (!controller.signal.aborted) { setUsers(people.sort((a, b) => issueUserName(a).localeCompare(issueUserName(b), 'ro'))); setError(''); }
    }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Formularul nu a putut fi deschis.'); });
    return () => controller.abort();
  }, [retry]);
  if (users) return <Suspense fallback={<LaunchStatus onClose={onClose} />}><IssueForm users={users} defaultOrder={orderId} onClose={onClose} onCreated={onCreated} /></Suspense>;
  return <LaunchStatus onClose={onClose} error={error} onRetry={() => { setError(''); setRetry(value => value + 1); }} />;
}
function LaunchStatus({ onClose, error = '', onRetry }: { onClose: () => void; error?: string; onRetry?: () => void }) {
  return <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/50 p-3"><div role="dialog" aria-modal="true" aria-label="Deschidere formular problemă" className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl" onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } }}><p role={error ? 'alert' : 'status'} className="text-sm text-slate-700">{error || 'Se deschide formularul de raportare…'}</p><div className="mt-3 flex gap-2">{error && <button type="button" onClick={onRetry} className="rounded-lg border px-3 py-2 text-xs font-semibold">Reîncearcă</button>}<button type="button" autoFocus onClick={onClose} className="rounded-lg border px-3 py-2 text-xs">Închide</button></div></div></div>;
}

export default function WorkflowIssueLauncher() {
  return <FeatureGate id="workflowIssues"><WorkflowIssueLauncherContent /></FeatureGate>;
}
