"use client";
import { useAppFeature } from '@/context/AppFeaturesProvider';

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import pb from "@/lib/pocketbase";
import { useAuth } from "@/context/AuthProvider";
import { alertActorName, deliverMachineAlert, machineAlertInfo, machineOperatorIds, type AlertEnvelope, type MachineAlert } from "@/lib/machineAlerts";
import type { MachineTag } from "@/lib/machineCalendar";
import { workflowIssueAlertLink, workflowIssueRequest } from '@/lib/workflowIssues';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { watchNotificationRefresh } from '@/lib/notificationRefresh';
import { notificationRefreshRelevant } from '@/lib/notificationRealtime';

const IssueReviewPanel = lazy(() => import('@/components/WorkflowIssuesWorkspace').then(module => ({ default: module.WorkflowIssueReviewPanel })));
type AlertsContext = { pendingByMachine: Record<string, number>; problemOrderIds: string[]; sendingMachine: string | null; sendScheduleAlert: (machine: MachineTag) => Promise<void> };
const MachineAlertsContext = createContext<AlertsContext>({ pendingByMachine: {}, problemOrderIds: [], sendingMachine: null, sendScheduleAlert: async () => { throw new Error("Alertele nu sunt inițializate."); } });
export const useMachineAlerts = () => useContext(MachineAlertsContext);

export default function MachineAlertsProvider({ children }: { children: ReactNode }) {
  const issuesEnabled = useAppFeature('workflowIssues'), reviewEnabled = useAppFeature('issueReviewOverlay');
  const { user } = useAuth();
  const userId: string = user?.id || "";
  const [alerts, setAlerts] = useState<MachineAlert[]>([]);
  const [reviews, setReviews] = useState<MachineAlert[]>([]), [reviewOpen, setReviewOpen] = useState(false), [problemOrderIds, setProblemOrderIds] = useState<string[]>([]);
  const [sendingMachine, setSendingMachine] = useState<string | null>(null);
  const sending = useRef(false);
  const retries = useRef<Record<string, AlertEnvelope>>({});
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const sounded = useRef(new Set<string>());
  const refreshVersion = useRef(0);
  const invalidateRefresh = useCallback(() => { refreshVersion.current++; }, []);
  const refresh = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!userId) return;
    const version = ++refreshVersion.current;
    const [notices, pending, problems] = await Promise.allSettled([
      pb.collection("notificari").getFullList<MachineAlert>({ filter: pb.filter('citit = false && link ~ "machine_alert=" && (user_id = {:user} || link ~ {:sender})', { user: userId, sender: `machine_sender=${encodeURIComponent(userId)}&` }), sort: "created", requestKey: null }),
      issuesEnabled && reviewEnabled ? workflowIssueRequest<MachineAlert[]>('/pending-reviews') : Promise.resolve([]),
      issuesEnabled ? pb.collection('workflow_issues').getFullList({ filter: 'state!="resolved" && order_ref!=""', fields: 'id,order_ref', requestKey: null }) : Promise.resolve([]),
    ]);
    if (version !== refreshVersion.current || !isCurrent()) return;
    if (pending.status === 'fulfilled') setReviews(pending.value);
    if (problems.status === 'fulfilled') setProblemOrderIds([...new Set(problems.value.map(record => String(record.order_ref)).filter(Boolean))]);
    if (notices.status === 'fulfilled') setAlerts(notices.value.filter((row) => {
      const info = machineAlertInfo(row.link);
      return info && (row.user_id === userId || info.senderId === userId);
    }));
  }, [userId, issuesEnabled, reviewEnabled]);

  useEffect(() => {
    setAlerts([]); setReviews([]); setProblemOrderIds([]); sounded.current.clear(); retries.current = {}; refreshVersion.current++;
    if (!userId) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined, stopIssues: (() => void) | undefined;
    const work = watchNotificationRefresh(async isCurrent => { await refresh(isCurrent); });
    const reload = work.changed;
    pb.collection("notificari").subscribe("*", event => { if (notificationRefreshRelevant(event.record, 'machine')) reload(); }).then(stop => { if (disposed) stop(); else unsubscribe = stop; }).catch(() => {});
    if (issuesEnabled) pb.collection('workflow_issues').subscribe('*', reload).then(stop => { if (disposed) stop(); else stopIssues = stop; }).catch(() => {});
    void work.refresh();
    return () => { disposed = true; work.stop(); invalidateRefresh(); unsubscribe?.(); stopIssues?.(); };
  }, [userId, refresh, issuesEnabled, invalidateRefresh]);

  // Reconciliation while the app is open; an external scheduler can call the same
  // server worker when all browsers are closed. PocketBase hooks are not required.
  useEffect(() => {
    if (!userId || !issuesEnabled) return;
    const controller = new AbortController(); let pending = false, subscribed = false;
    const stops: (() => void)[] = [], timers = new Map<string, ReturnType<typeof setTimeout>>(), problematic = new Set<string>();
    const watchSources = async () => {
      if (subscribed || controller.signal.aborted) return;
      subscribed = true;
      for (const collection of ['comenzi', 'calendar_entries']) {
        try {
          const stop = await pb.collection(collection).subscribe('*', event => {
            const record = event.record, key = `${collection}:${record.id}`;
            let plans: unknown[] = [];
            if (collection === 'comenzi') plans = Object.values(record.planificare_resurse || {});
            else if (String(record.group_id || '').startsWith('machine-task:')) { try { plans = [JSON.parse(record.notes || '{}').plan]; } catch { /* malformed legacy task */ } }
            const active = plans.some(plan => !!plan && typeof plan === 'object' && ('problem_active' in plan && plan.problem_active === true || 'status' in plan && plan.status === 'problem'));
            if (!active && !problematic.has(key)) return;
            if (active) problematic.add(key); else problematic.delete(key);
            const old = timers.get(key); if (old) clearTimeout(old);
            timers.set(key, setTimeout(() => {
              timers.delete(key);
              if (controller.signal.aborted || document.visibilityState !== 'visible' || !navigator.onLine) return;
              void workflowIssueRequest('/sync-source', { method: 'POST', body: { collection, id: record.id }, signal: controller.signal }).catch(() => {});
            }, 350));
          });
          if (controller.signal.aborted) stop(); else stops.push(stop);
        } catch { /* Polling reconciliation remains available with restricted realtime. */ }
      }
    };
    const maintain = async () => {
      if (pending || controller.signal.aborted || document.visibilityState !== 'visible' || !navigator.onLine) return;
      pending = true;
      try {
        await watchSources();
        await workflowIssueRequest('/maintenance', { method: 'POST', signal: controller.signal });
      }
      catch { /* Optional module may not be configured yet. Existing alerts continue. */ }
      finally { pending = false; }
    };
    const work = watchNotificationRefresh(async () => { await maintain(); });
    void work.refresh();
    return () => { work.stop(); controller.abort(); stops.forEach(stop => stop()); timers.forEach(clearTimeout); };
  }, [userId, issuesEnabled]);

  const incoming = [...(issuesEnabled && reviewEnabled ? reviews : []), ...alerts.filter((alert) => alert.user_id === userId && !alert.citit)];
  const current = incoming[0];
  const currentIssueLink = workflowIssueAlertLink(current?.link);
  const reviewIssueId = currentIssueLink ? new URLSearchParams(currentIssueLink.split('?')[1]).get('issue') || '' : '';
  const currentId = current?.id;
  useEffect(() => {
    setConfirmError("");
    setReviewOpen(false);
    if (currentId && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [currentId]);

  // Reuse an audio context unlocked by the first local interaction. Browsers may
  // otherwise suspend sound; the blocking visual alert still remains available.
  useEffect(() => {
    const unlock = () => {
      try { audio.current ||= new AudioContext(); void audio.current.resume().catch(() => {}); } catch { /* sound is optional */ }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("click", unlock); window.removeEventListener("keydown", unlock); void audio.current?.close().catch(() => {}); audio.current = null; };
  }, []);
  useEffect(() => {
    if (!currentId || sounded.current.has(currentId)) return;
    const ding = () => {
      if (sounded.current.has(currentId) || audio.current?.state !== "running") return;
      sounded.current.add(currentId);
      const ctx = audio.current;
      for (const offset of [0, 0.45]) {
        const oscillator = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + offset;
        oscillator.connect(gain); gain.connect(ctx.destination); oscillator.frequency.value = offset ? 1046 : 784;
        gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.3, at + 0.015); gain.gain.exponentialRampToValueAtTime(0.001, at + 0.8);
        oscillator.start(at); oscillator.stop(at + 0.85);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      }
    };
    ding(); const timer = setInterval(ding, 1000);
    return () => clearInterval(timer);
  }, [currentId]);

  const pendingByMachine: Record<string, number> = {};
  for (const alert of alerts) {
    const info = machineAlertInfo(alert.link);
    if (info?.kind === "schedule" && info.senderId === userId && !alert.citit) pendingByMachine[info.machineId] = (pendingByMachine[info.machineId] || 0) + 1;
  }
  const sendScheduleAlert = async (machine: MachineTag) => {
    if (!user || !userId || sending.current) return;
    if (pendingByMachine[machine.id] && !retries.current[machine.id]) return;
    sending.current = true; setSendingMachine(machine.id);
    try {
      const envelope = retries.current[machine.id] || {
        kind: "schedule" as const, group: crypto.randomUUID(), machineId: machine.id, machineName: machine.nume,
        senderId: userId, text: `${alertActorName(user)} ți-a făcut schimbări în lista de taskuri pentru ${machine.nume}.`, recipients: await machineOperatorIds(machine),
      };
      if (!envelope.recipients.length) throw new Error("Departamentul nu are un operator asociat. Configurează asocierea în administrare.");
      retries.current[machine.id] = envelope;
      await deliverMachineAlert(envelope);
      delete retries.current[machine.id];
    } finally { sending.current = false; setSendingMachine(null); await refresh().catch(console.error); }
  };

  const confirmCurrent = async () => {
    if (confirming || !current) return; setConfirming(true); setConfirmError('');
    try {
      await pb.collection('notificari').update(current.id, { citit: true }, { requestKey: null });
      setAlerts(rows => rows.filter(row => row.id !== current.id));
    } catch { setConfirmError('Confirmarea nu a putut fi salvată. Verifică conexiunea și încearcă din nou.'); }
    finally { setConfirming(false); }
  };
  const reviewCurrent = async (revision: number) => {
    if (confirming || !reviewIssueId) return;
    setConfirming(true); setConfirmError('');
    try {
      const notifications = reviews.filter(notice => workflowIssueAlertLink(notice.link) === currentIssueLink).map(notice => notice.id);
      await workflowIssueRequest('/review', { method: 'POST', body: { issue: reviewIssueId, revision, notifications } });
      await refresh(); setReviewOpen(false);
    } catch (failure) { setConfirmError(failure instanceof Error ? failure.message : 'Verificarea nu a putut fi salvată. Reîncearcă.'); }
    finally { setConfirming(false); }
  };
  return <MachineAlertsContext.Provider value={{ pendingByMachine, problemOrderIds: issuesEnabled ? problemOrderIds : [], sendingMachine, sendScheduleAlert }}>
    {children}
    {current && <dialog ref={dialog} data-machine-alert-overlay aria-labelledby="machine-alert-title" aria-describedby="machine-alert-message" aria-modal="true" className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-indigo-200 bg-white p-4 shadow-2xl backdrop:bg-slate-950/70 backdrop:backdrop-blur-sm ${reviewOpen ? 'max-w-3xl' : 'max-w-lg'}`}
      onCancel={(event) => event.preventDefault()} onKeyDown={(event) => { if (event.key === "Escape") event.preventDefault(); event.stopPropagation(); }}>
      <h2 id="machine-alert-title" className="mb-4 text-xl font-bold text-indigo-800">{currentIssueLink ? '🔴 Problemă care necesită atenție' : machineAlertInfo(current.link)?.kind === "problem" ? "🔴 Problemă raportată de operator" : "🔔 Modificare în program"}</h2>
      <p id="machine-alert-message" className="whitespace-pre-wrap text-lg text-slate-800">{current.text}</p>
      {incoming.length > 1 && <p className="mt-3 text-sm text-slate-500">Mai ai {incoming.length - 1} alerte de confirmat.</p>}
      {confirmError && <p role="alert" className="mt-3 text-sm text-red-700">{confirmError}</p>}
      {currentIssueLink ? <>
        <p className="my-3 text-xs text-slate-500">Verifică fiecare problemă nouă înainte să continui. Verificarea nu înseamnă preluare sau rezolvare.</p>
        {reviewOpen ? <Suspense fallback={<p>Se deschide problema…</p>}><IssueReviewPanel key={reviewIssueId} issueId={reviewIssueId} busy={confirming} onIssueDeleted={() => void refresh().catch(() => {})} onReviewed={revision => void reviewCurrent(revision)} /></Suspense> : <button type="button" autoFocus className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-3 font-bold text-white" onClick={() => { if (allowAppNavigation()) setReviewOpen(true); }}>Deschide Probleme și blocaje</button>}
      </> : <button type="button" autoFocus disabled={confirming} className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50" onClick={() => void confirmCurrent()}>{confirming ? "Se confirmă…" : "Confirm"}</button>}
    </dialog>}
  </MachineAlertsContext.Provider>;
}
