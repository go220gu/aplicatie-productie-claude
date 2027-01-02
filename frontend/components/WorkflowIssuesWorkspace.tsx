"use client";
import GhidPagina from '@/components/GhidPagina';
import { FeatureGate } from '@/context/AppFeaturesProvider';
import { watchNotificationRefresh } from '@/lib/notificationRefresh';
import { notificationRefreshRelevant } from '@/lib/notificationRealtime';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { allowAppNavigation } from '@/lib/saveFeedback';
import WorkflowIssueForm from '@/components/WorkflowIssueForm';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';

import { ISSUE_CATEGORIES, ISSUE_STATES, issuePendingLate, issueUserName, workflowIssueRequest, loadWorkflowIssues, localIssueDate, issueIsAsap, workflowIssueAction, deleteWorkflowIssue, type IssueUser, type WorkflowIssue } from '@/lib/workflowIssues';

const input = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm disabled:opacity-50';
const button = 'rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40';
const when = (value: string) => value ? new Date(value).toLocaleString('ro-RO', { dateStyle: 'short', timeStyle: 'short' }) : '—';

function WorkflowIssuesWorkspaceContent({ inFereastra = false }: { inFereastra?: boolean }) {
  const { user, isAdmin } = useAuth(), { can } = usePermissions(), params = useSearchParams();
  const [issues, setIssues] = useState<WorkflowIssue[]>([]), [users, setUsers] = useState<IssueUser[]>([]);
  const [resolved, setResolved] = useState(false), [mine, setMine] = useState(false), [query, setQuery] = useState('');
  const [selected, setSelected] = useState(params.get('issue') || ''), [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [configured, setConfigured] = useState(false), [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const version = useRef(0), userId = user?.id as string | undefined;
  const confirmed = useRef(new Map<string, WorkflowIssue>());
  const deleted = useRef(new Set<string>());
  const cancelLoad = useCallback(() => { version.current++; }, []);
  const load = useCallback(async () => {
    if (!userId) return;
    const ticket = ++version.current;
    try {
      await workflowIssueRequest('/health');
      const [rows, people] = await Promise.all([loadWorkflowIssues(resolved), pb.collection('users').getFullList<IssueUser>({ fields: 'id,name,nume_complet', requestKey: null })]);
      if (ticket !== version.current) return;
      const wanted = params.get('issue');
      if (wanted && !deleted.current.has(wanted) && !rows.some(row => row.id === wanted)) {
        try { rows.unshift(await pb.collection('workflow_issues').getOne<WorkflowIssue>(wanted, { expand: 'owner,reporter,escalate_to,order_ref', requestKey: null })); } catch { /* deleted or inaccessible issue */ }
      }
      if (ticket !== version.current) return;
      setIssues(previous => {
        for (let index = rows.length - 1; index >= 0; index--) if (deleted.current.has(rows[index].id)) rows.splice(index, 1);
        for (let index = 0; index < rows.length; index++) {
          const saved = confirmed.current.get(rows[index].id);
          if (saved && rows[index].revision <= saved.revision) rows[index] = { ...rows[index], ...saved };
          else if (saved) confirmed.current.set(rows[index].id, rows[index]);
        }
        const detail = previous.find(row => row.id === selected && !deleted.current.has(row.id));
        return detail && !rows.some(row => row.id === detail.id) ? [...rows, detail] : rows;
      }); setUsers(people.sort((a, b) => issueUserName(a).localeCompare(issueUserName(b), 'ro'))); setConfigured(true); setError(''); setLoading(false);
    } catch (failure) { if (ticket === version.current) { setError(`Problemele nu au putut fi încărcate. ${failure instanceof Error ? failure.message : 'Verifică conexiunea sau configurarea modulului.'}`); setLoading(false); } }
  }, [userId, resolved, params, selected]);
  useEffect(() => { const wanted = params.get('issue'); if (wanted) setSelected(wanted); }, [params]);
  useEffect(() => {
    if (!userId) return;
    let disposed = false, off: (() => void) | undefined;
    const work = watchNotificationRefresh(async () => { await load(); });
    void work.refresh();
    pb.collection('workflow_issues').subscribe('*', event => {
      if (disposed) return;
      if (event.action === 'delete') {
        deleted.current.add(event.record.id); confirmed.current.delete(event.record.id); cancelLoad();
        setIssues(rows => rows.filter(row => row.id !== event.record.id));
        setSelected(current => current === event.record.id ? '' : current);
      }
      work.changed();
    }).then(stop => { if (disposed) stop(); else off = stop; }).catch(() => {});
    return () => { disposed = true; work.stop(); cancelLoad(); off?.(); };
  }, [userId, load, cancelLoad]);
  const choose = (id: string) => { if (allowAppNavigation()) setSelected(id); };
  const syncMachines = async () => {
    setSyncing(true); setSyncNotice('');
    try {
      const result = await workflowIssueRequest<{ scanned: number; pending?: boolean }>('/sync', { method: 'POST' });
      await load(); setSyncNotice(`${result.scanned} surse verificate.${result.pending ? ' Verificarea continuă automat; poți apăsa din nou pentru următorul lot.' : ''}`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Sincronizarea problemelor de pe departamente nu a reușit. Reîncearcă.'); }
    finally { setSyncing(false); }
  };
  const active = issues.find(issue => issue.id === selected);
  const visible = issues.filter(issue => (resolved ? issue.state === 'resolved' : issue.state !== 'resolved') && (!mine || issue.owner === userId || issue.reporter === userId) && `${issue.title} ${issue.description} ${issue.expand?.order_ref?.client || ''}`.toLowerCase().includes(query.toLowerCase()));
  if (!userId) return <p className="text-sm text-slate-500">Autentificarea este necesară.</p>;
  const updated = (issue: WorkflowIssue) => {
    cancelLoad(); confirmed.current.set(issue.id, issue);
    setIssues(rows => [issue, ...rows.filter(row => row.id !== issue.id)]); void load();
  };
  const removed = (id: string) => {
    cancelLoad(); deleted.current.add(id); confirmed.current.delete(id);
    setIssues(rows => rows.filter(row => row.id !== id)); setSelected(''); setSyncNotice('Problema a fost ștearsă.'); void load();
  };
  return <div className="space-y-3">
    <div className={`flex flex-wrap items-center gap-2 ${inFereastra ? 'justify-end' : 'justify-between md:pl-10'}`}>{!inFereastra && <div className="flex items-center gap-2"><h1 className="flex items-center gap-2 text-xl font-bold text-slate-800"><AlertTriangle size={20} className="text-amber-600" />Probleme și blocaje</h1><GhidPagina id="issues"/></div>}<div className="flex gap-2"><button type="button" className={button} disabled={loading} onClick={() => void load()}><RefreshCw size={14} /></button><button type="button" disabled={!configured} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40" onClick={() => { if (allowAppNavigation()) setCreateOpen(true); }}><Plus size={14} />Semnalează problemă</button></div></div>
    <p className="text-xs text-slate-500">Problemele noi trebuie deschise și verificate. Preluarea responsabilității și rezolvarea se fac separat.</p>
    {error && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} <button type="button" onClick={() => void load()} className="font-semibold underline">Reîncearcă</button>{isAdmin && !configured && <p className="mt-2 text-xs">Pentru prima utilizare: importă cele două colecții din pocketbase/workflow-issues/collection.json, activează Batch API și configurează serverul aplicației. Configurarea completă este în docs/WORKFLOW_ISSUES.md.</p>}</div>}
    {loading && <p role="status" className="text-sm text-slate-500">Se încarcă…</p>}
    {syncNotice && <p role="status" className="text-xs text-slate-500">{syncNotice}</p>}
    {configured && <><div data-tour="probleme-filtre" className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2"><button type="button" aria-pressed={!resolved} onClick={() => { if (allowAppNavigation()) { setResolved(false); setSelected(''); } }} className={`${button} ${!resolved ? 'bg-indigo-50 text-indigo-700' : ''}`}>Active</button><button type="button" aria-pressed={resolved} onClick={() => { if (allowAppNavigation()) { setResolved(true); setSelected(''); } }} className={`${button} ${resolved ? 'bg-indigo-50 text-indigo-700' : ''}`}>Rezolvate</button><label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} />Ale mele</label><input aria-label="Caută probleme" className="min-w-[140px] flex-1 rounded-lg border px-2 py-1.5 text-xs" value={query} onChange={event => setQuery(event.target.value)} placeholder="Titlu, detalii sau client…" /><button type="button" disabled={syncing} className={button} onClick={() => void syncMachines()}>Sincronizează departamentele</button></div>
      {resolved && <p className="text-[12px] text-slate-500">Sunt afișate cele mai recente 100 de probleme rezolvate.</p>}
      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.4fr)]"><div data-tour="probleme-lista" className="space-y-2"><p className="text-xs text-slate-500">{visible.length} probleme afișate</p>{visible.map(issue => <button type="button" key={issue.id} onClick={() => choose(issue.id)} className={`block w-full rounded-xl border bg-white p-3 text-left ${selected === issue.id ? 'border-indigo-400 ring-1 ring-indigo-100' : 'border-slate-200'}`}><div className="flex flex-wrap gap-1 text-[11px]"><span className={`rounded px-1.5 py-0.5 ${issue.state === 'resolved' ? 'bg-emerald-50 text-emerald-700' : issue.state === 'claimed' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-800'}`}>{ISSUE_STATES[issue.state]}</span>{issue.severity === 'critical' && <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">Critică</span>}{issueIsAsap(issue) ? <span className="text-rose-700">ASAP</span> : issuePendingLate(issue) && <span className="text-rose-700">Preluare întârziată</span>}{issue.escalated_at && <span className="text-rose-700">Escaladată</span>}</div><p className="mt-1 break-words text-sm font-semibold text-slate-800">{issue.title}</p><p className="mt-1 text-xs text-slate-500">{issueUserName(users.find(person => person.id === issue.owner))}{issue.source_ref ? ' · Departament' : ''}</p></button>)}{!visible.length && <p className="rounded-xl border border-dashed p-5 text-center text-sm text-slate-500">Nicio problemă pentru filtrele alese.</p>}</div>
      <div>{active ? <IssueDetails key={active.id} issue={active} users={users} userId={userId} onUpdated={updated} onDeleted={removed} canDeleteAny={isAdmin || can('zona_admin') === 'edit'} canOpenOrder={can('fise_comanda') !== 'none'} /> : <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">Selectează o problemă pentru detalii și intervenție.</div>}</div></div>
    </>}
    {createOpen && <WorkflowIssueForm key={userId} users={users} defaultOrder={params.get('order') || ''} onClose={() => setCreateOpen(false)} onCreated={issue => { updated(issue); setSelected(issue.id); setResolved(false); setCreateOpen(false); }} />}
  </div>;
}

function IssueDetails({ issue, users, userId, onUpdated, onDeleted, canDeleteAny, canOpenOrder }: { issue: WorkflowIssue; users: IssueUser[]; userId: string; onUpdated: (issue: WorkflowIssue) => void; onDeleted: (id: string) => void; canDeleteAny: boolean; canOpenOrder: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState(''), [resolution, setResolution] = useState(''), [owner, setOwner] = useState(issue.owner), [coordinator, setCoordinator] = useState(issue.escalate_to), [deadline, setDeadline] = useState(localIssueDate(issue.response_due)), [asap, setAsap] = useState(issueIsAsap(issue));
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [receipts, setReceipts] = useState<{ sent: number; confirmed: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const work = watchNotificationRefresh(async isCurrent => {
      try { const value = await workflowIssueRequest<{ sent: number; confirmed: number }>(`/${issue.id}/receipts`, { signal: controller.signal }); if (isCurrent()) setReceipts(value); }
      catch { if (isCurrent() && !controller.signal.aborted) setReceipts(null); }
    });
    const subscribed = pb.collection('notificari').subscribe('*', event => { if (notificationRefreshRelevant(event.record, 'machine') && (!event.record.link || String(event.record.link).includes(`issue=${issue.id}`))) work.changed(); }).catch(() => null);
    void work.refresh();
    return () => { work.stop(); controller.abort(); void subscribed.then(stop => stop?.()); };
  }, [issue.id, issue.revision]);
  const assignmentBaseline = useRef({ owner, coordinator, deadline, asap });
  useUnsavedChanges(() => !!busy || !!message || !!resolution || owner !== assignmentBaseline.current.owner || coordinator !== assignmentBaseline.current.coordinator || deadline !== assignmentBaseline.current.deadline || asap !== assignmentBaseline.current.asap);
  const manages = [issue.owner, issue.reporter, issue.escalate_to].includes(userId);
  const remove = async () => {
    if (busy || !confirm(`Ștergi definitiv problema „${issue.title}”?${issue.source_ref && issue.state !== 'resolved' ? '\nSemnalarea problemei va fi eliminată și de pe departament. Comanda/taskul și progresul se păstrează.' : ''}\nNotificările asociate nu vor mai bloca aplicația.`)) return;
    setBusy('delete'); setError('');
    try { await deleteWorkflowIssue(issue); onDeleted(issue.id); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Problema nu a putut fi ștearsă.'); }
    finally { setBusy(''); }
  };
  const perform = async (action: string, payload: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(action); setError('');
    try { const saved = await workflowIssueAction(issue, action, payload); if (action === 'comment') setMessage(''); if (action === 'resolve') setResolution(''); if (action === 'assign') assignmentBaseline.current = { owner, coordinator, deadline, asap }; onUpdated(saved); }
    catch (failure) { const text = failure instanceof Error ? failure.message : 'Operațiunea nu a reușit.'; setError(text); }
    finally { setBusy(''); }
  };
  const options = users.map(person => <option key={person.id} value={person.id}>{issueUserName(person)}</option>);
  return <section aria-label="Detaliile problemei" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <div><h2 className="break-words text-base font-bold text-slate-800">{issue.title}</h2><p className="mt-1 text-xs text-slate-500">{ISSUE_CATEGORIES[issue.category] || issue.category} · {ISSUE_STATES[issue.state]} · Autor: {issueUserName(users.find(person => person.id === issue.reporter))}</p></div>
    {issue.description && <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{issue.description}</p>}
    {issue.order_ref && canOpenOrder && <button type="button" className="text-xs font-semibold text-indigo-700 underline" onClick={() => { if (allowAppNavigation()) router.push(`/comenzi/${issue.order_ref}`); }}>Deschide comanda {issue.expand?.order_ref?.ibee_id ? `#${issue.expand.order_ref.ibee_id}` : ''}</button>}
    {issue.source_ref && <p className="text-[12px] text-slate-500">Legată de operația {issue.source_key.replace(/__task_.+$/, '') === 'task' ? 'de pe departament' : issue.source_key.replace(/__task_.+$/, '')}. Rezolvarea se reflectă și pe cartonașul departamentului. Confirmările alertei inițiale a operatorului rămân în sistemul existent de notificări.</p>}
    <dl className="grid grid-cols-2 gap-2 text-xs"><div><dt className="text-slate-400">Responsabil</dt><dd>{issueUserName(users.find(person => person.id === issue.owner))}</dd></div><div><dt className="text-slate-400">Preluare până la</dt><dd>{issueIsAsap(issue) ? 'ASAP' : when(issue.response_due)}</dd></div><div><dt className="text-slate-400">Preluată la</dt><dd>{when(issue.taken_at)}</dd></div><div><dt className="text-slate-400">Coordonator escaladare</dt><dd>{issueUserName(users.find(person => person.id === issue.escalate_to))}</dd></div></dl>
    <p className="text-[12px] text-slate-500">{receipts ? `${receipts.confirmed} din ${receipts.sent} notificări ale problemei au confirmare de primire.` : 'Confirmările de primire nu sunt disponibile momentan.'} Preluarea responsabilității este afișată separat.</p>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{error}</p>}
    <fieldset disabled={!!busy} className="space-y-3">
      {issue.state !== 'resolved' && <div className="flex flex-wrap gap-2"><button type="button" disabled={!!issue.owner && issue.owner !== userId || issue.state === 'claimed'} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40" onClick={() => void perform('claim')}>Preiau eu</button>{issue.escalate_to && <button type="button" className={button} onClick={() => void perform('escalate')}>Escaladează</button>}</div>}
      {issue.state !== 'resolved' && (manages || !issue.owner) && <details><summary className="cursor-pointer text-xs font-semibold text-slate-600">Responsabil și escaladare</summary><div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2"><label className="block text-xs">Responsabil<select aria-label="Responsabil nou" value={owner} onChange={event => setOwner(event.target.value)} className={input}><option value="">— Alege —</option>{options}</select></label><label className="block text-xs">Escaladează către<select aria-label="Coordonator nou" value={coordinator} onChange={event => setCoordinator(event.target.value)} className={input}><option value="">Fără escaladare automată</option>{options}</select></label><div className="block text-xs">Preluare până la<label className="ml-2 inline-flex items-center gap-1 text-rose-700"><input type="checkbox" aria-label="Preluare ASAP la reasignare" checked={asap} onChange={event => setAsap(event.target.checked)} />ASAP</label><input aria-label="Termen nou de preluare" type="datetime-local" disabled={asap} value={deadline} onChange={event => setDeadline(event.target.value)} className={input} /></div><button type="button" disabled={!owner} className={button} onClick={() => void perform('assign', { owner, escalate_to: coordinator, asap, response_due: !asap && deadline ? new Date(deadline).toISOString() : '' })}>Salvează responsabilul</button></div></details>}
      {issue.state !== 'resolved' && manages && <div className="space-y-1"><textarea aria-label="Cum s-a rezolvat" value={resolution} onChange={event => setResolution(event.target.value)} placeholder="Ce ai făcut pentru a rezolva problema?" rows={2} className={input} /><button type="button" disabled={!resolution.trim()} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40" onClick={() => void perform('resolve', { resolution })}>Marchează rezolvată</button></div>}
      {issue.state === 'resolved' && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><p className="whitespace-pre-wrap">{issue.resolution}</p>{manages && <button type="button" className="mt-2 text-xs font-semibold underline" onClick={() => void perform('reopen')}>Redeschide problema</button>}</div>}
      <div className="space-y-1"><textarea aria-label="Mesaj despre problemă" value={message} onChange={event => setMessage(event.target.value)} rows={2} placeholder="Actualizare punctuală pentru cei implicați…" className={input} /><button type="button" disabled={!message.trim()} className={button} onClick={() => void perform('comment', { text: message })}>Trimite actualizarea</button></div>
      {(manages || canDeleteAny) && <div className="border-t border-slate-100 pt-2"><button type="button" disabled={!!busy} onClick={() => void remove()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"><Trash2 size={13} />{busy === 'delete' ? 'Se șterge…' : 'Șterge problema'}</button></div>}
    </fieldset>
    <details><summary className="cursor-pointer text-xs font-semibold text-slate-600">Istoric ({issue.history?.length || 0})</summary><ul className="mt-2 space-y-2 text-xs text-slate-600">{issue.history?.map(item => <li key={item.id} className="border-l-2 border-slate-200 pl-2"><p>{when(item.at)} · {issueUserName(users.find(person => person.id === item.actor))} · <strong>{item.action}</strong></p>{item.details && <p className="whitespace-pre-wrap break-words">{item.details}</p>}</li>)}</ul></details>
    {busy && <p role="status" className="text-xs text-slate-500">Se salvează…</p>}
  </section>;
}

export function WorkflowIssueReviewPanel({ issueId, onReviewed, onIssueDeleted, busy }: { issueId: string; onReviewed: (revision: number) => void; onIssueDeleted: () => void; busy: boolean }) {
  const { user, isAdmin } = useAuth(), { can } = usePermissions();
  const [issue, setIssue] = useState<WorkflowIssue | null>(null), [users, setUsers] = useState<IssueUser[]>([]), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false, off: (() => void) | undefined;
    const load = async () => {
      try {
        const [record, people] = await Promise.all([pb.collection('workflow_issues').getOne<WorkflowIssue>(issueId, { expand: 'owner,reporter,escalate_to,order_ref', requestKey: null }), pb.collection('users').getFullList<IssueUser>({ fields: 'id,name,nume_complet', requestKey: null })]);
        if (!disposed) { setIssue(previous => previous && previous.id === record.id && previous.revision > record.revision ? previous : record); setUsers(people); setError(''); }
      } catch { if (!disposed) setError('Problema nu a putut fi încărcată. Reîncearcă pentru a o verifica.'); }
    };
    void load(); pb.collection('workflow_issues').subscribe(issueId, () => void load()).then(stop => { if (disposed) stop(); else off = stop; }).catch(() => {});
    return () => { disposed = true; off?.(); };
  }, [issueId, attempt]);
  return <div className="space-y-3">
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error} <button type="button" className="underline" onClick={() => setAttempt(value => value + 1)}>Reîncearcă</button></p>}
    {issue?.id === issueId && user ? <IssueDetails key={issueId} issue={issue} users={users} userId={user.id} onUpdated={setIssue} onDeleted={() => { setIssue(null); onIssueDeleted(); }} canDeleteAny={isAdmin || can('zona_admin') === 'edit'} canOpenOrder={can('fise_comanda') !== 'none'} /> : <p role="status" className="text-sm text-slate-500">Se încarcă problema…</p>}
    <button type="button" disabled={busy || !!error || !issue || issue.id !== issueId} className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-40" onClick={() => { if (issue && allowAppNavigation()) onReviewed(issue.revision); }}>{busy ? 'Se salvează verificarea…' : 'Am verificat problema'}</button>
  </div>;
}


export default function WorkflowIssuesWorkspace({ inFereastra }: { inFereastra?: boolean }) {
  return <FeatureGate id="workflowIssues" fallback={<p className="rounded-lg border bg-white p-4 text-sm text-slate-600">Modulul Probleme și blocaje este oprit din Administrare → Funcții și automatizări. Problemele și istoricul existente sunt păstrate.</p>}><WorkflowIssuesWorkspaceContent inFereastra={inFereastra} /></FeatureGate>;
}
