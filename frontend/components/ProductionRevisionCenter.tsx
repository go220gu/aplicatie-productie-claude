"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import { watchNotificationRefresh } from '@/lib/notificationRefresh';
import { notificationRefreshRelevant } from '@/lib/notificationRealtime';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { REVISION_OPEN_EVENT, REVISION_UPDATE_EVENT, type ProductionRevision, type RevisionHead } from '@/lib/productionRevisions';

const labels = { files: 'Fișiere', technical: 'Detalii tehnice / cantități', materials: 'Materiale și aprovizionare' };
async function request<T>(path: string, post = false, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/production-revisions/'+path, { method: post ? 'POST' : 'GET', cache: 'no-store', signal: signal || AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${pb.authStore.token}` } });
  const data = await response.json(); if (!response.ok) throw Error(data.error || 'Modificările nu au putut fi încărcate.'); return data;
}
export function openProductionRevision(id: string) { window.dispatchEvent(new CustomEvent(REVISION_OPEN_EVENT, { detail: { id } })); }

function RevisionDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [revision, setRevision] = useState<ProductionRevision | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [reload, setReload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const loadVersion = useRef(0);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  useEffect(() => {
    const controller = new AbortController(); setError(''); setRevision(null);
    const work = watchNotificationRefresh(async isCurrent => {
      const version = ++loadVersion.current;
      try { const value = await request<ProductionRevision>(`event/${id}`, false, controller.signal); if (isCurrent() && version === loadVersion.current) { setRevision(value); setError(''); } }
      catch (e) { if (isCurrent() && !controller.signal.aborted && version === loadVersion.current) setError((e as Error).message); }
    }, [REVISION_UPDATE_EVENT]);
    const subscribed = pb.collection('notificari').subscribe('*', event => { if (notificationRefreshRelevant(event.record, 'production', undefined, event.action)) work.changed(); }).catch(() => null);
    void work.refresh();
    return () => { work.stop(); controller.abort(); void subscribed.then(stop => stop?.()); };
  }, [id, reload]);
  const acknowledge = async () => {
    loadVersion.current++; setBusy(true); setError('');
    try { const value = await request<ProductionRevision>(`event/${id}/ack`, true); loadVersion.current++; setRevision(value); window.dispatchEvent(new Event(REVISION_UPDATE_EVENT)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Confirmarea nu a fost salvată.'); }
    finally { setBusy(false); }
  };
  return <dialog ref={dialog} aria-label="Modificări de producție" className="m-auto max-h-[88dvh] w-[calc(100%_-_1rem)] max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/45" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white p-4"><div><h2 className="text-sm font-bold">Modificări de producție</h2>{revision && <p className="mt-1 text-xs text-slate-600">{revision.title} · {revision.actorName} · {new Date(revision.at).toLocaleString('ro-RO')}</p>}</div><div className="flex shrink-0 flex-col gap-1 sm:flex-row"><button type="button" disabled={busy} onClick={() => setReload(value => value + 1)} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Actualizează primirea</button><button type="button" disabled={busy} onClick={onClose} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Închide</button></div></div>
    <div className="space-y-3 p-4">
      {error && <div role="alert" className="rounded bg-amber-50 p-2 text-xs text-amber-800">{error} <button type="button" disabled={busy} onClick={() => setReload(n => n+1)} className="font-semibold underline">Reîncearcă</button></div>}
      {!revision && !error && <p role="status" className="text-xs text-slate-500">Se încarcă modificările…</p>}
      {revision?.incompleteBefore && <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">Captura anterioară nu a fost disponibilă. Verifică datele salvate ale comenzii.</p>}
      {revision?.changes.map(change => <section key={change.section} className="rounded-lg border border-slate-200 p-3"><h3 className="mb-2 text-xs font-semibold">{labels[change.section]}</h3><div className="grid gap-2 sm:grid-cols-2"><div className="rounded bg-slate-50 p-2"><p className="mb-1 text-[10px] font-semibold uppercase text-slate-500">Înainte</p><p className="whitespace-pre-wrap break-words text-xs">{change.before}</p></div><div className="rounded bg-indigo-50 p-2"><p className="mb-1 text-[10px] font-semibold uppercase text-indigo-700">După</p><p className="whitespace-pre-wrap break-words text-xs">{change.after}</p></div></div></section>)}
      {revision && <><p className="text-[11px] text-slate-500">Comparația afișează un extras din datele salvate. Consultă comanda pentru lista completă. Confirmarea primirii este separată de verificarea tehnică a lucrării.</p><h3 className="text-xs font-semibold">Primire confirmată: {revision.recipients.filter(r => r.acknowledgedAt).length}/{revision.recipientCount}</h3>{!revision.recipientCount && <p className="text-xs text-amber-700">Nu au fost identificați destinatari asociați. Verifică operatorii departamentelor, agentul și persoanele comenzii.</p>}<ul className="grid gap-1 text-xs sm:grid-cols-2">{revision.recipients.map(recipient => <li key={recipient.id} className="break-words rounded bg-slate-50 p-2">{recipient.name} · {recipient.acknowledgedAt ? `Confirmat ${new Date(recipient.acknowledgedAt).toLocaleString('ro-RO')}` : 'Așteaptă confirmarea'}</li>)}</ul>{revision.canAcknowledge && <button type="button" disabled={busy} onClick={() => void acknowledge()} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy ? 'Se salvează…' : 'Confirm primirea modificărilor'}</button>}</>}
    </div>
  </dialog>;
}

function ProductionRevisionCenterContent() {
  const { user } = useAuth(); const userId = user?.id || '';
  const search = useSearchParams(); const linked = search.get('production_revision') || '';
  const [pending, setPending] = useState<RevisionHead[]>([]), [selected, setSelected] = useState(''), [outbox, setOutbox] = useState({ pending: 0, error: '' });
  useEffect(() => {
    setPending([]); setSelected(''); setOutbox({ pending: 0, error: '' }); if (!userId) return;
    let alive = true, version = 0;
    const controller = new AbortController();
    try { let count = 0; for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(`production-revision-outbox-v1:${userId}:`)) count++; setOutbox({ pending: count, error: '' }); } catch { /* A storage failure is reported by the tracker. */ }
    const work = watchNotificationRefresh(async isCurrent => { const requestId = ++version; try { const rows = await request<RevisionHead[]>('pending', false, controller.signal); if (alive && isCurrent() && requestId === version) setPending(rows); } catch { /* Retain the last known pending queue across temporary network failures. */ } });
    const changed = work.changed;
    const opened = (event: Event) => { const id = (event as CustomEvent).detail?.id; if (/^[a-z0-9]{15}$/.test(id || '')) setSelected(id); };
    const delivery = (event: Event) => { const state = (event as CustomEvent).detail; setOutbox({ pending: state.pending || 0, error: state.error || '' }); if (!state.pending) changed(); };
    const subscribed = pb.collection('notificari').subscribe('*', event => { if (notificationRefreshRelevant(event.record, 'production', userId, event.action)) changed(); }).catch(() => null);
    window.addEventListener(REVISION_UPDATE_EVENT, changed); window.addEventListener(REVISION_OPEN_EVENT, opened); window.addEventListener('production-revision-outbox', delivery);
    void work.refresh();
    return () => { alive = false; work.stop(); controller.abort(); void subscribed.then(stop => stop?.()); window.removeEventListener(REVISION_UPDATE_EVENT, changed); window.removeEventListener(REVISION_OPEN_EVENT, opened); window.removeEventListener('production-revision-outbox', delivery); };
  }, [userId]);
  useEffect(() => { if (userId && /^[a-z0-9]{15}$/.test(linked)) setSelected(linked); }, [userId, linked]);
  if (!userId) return null;
  return <>
    {(pending.length > 0 || outbox.pending > 0) && <aside aria-label="Notificări de producție" className="fixed bottom-3 left-1/2 z-[90] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-xl border border-amber-200 bg-amber-50 p-3 shadow-lg">
      {!!pending.length && <button type="button" onClick={() => setSelected(pending[0].id)} className="w-full text-left text-xs font-semibold text-amber-900">{pending.length} modificări de producție de verificat · Deschide</button>}
      {!!outbox.pending && <p role="status" className="mt-1 text-xs text-amber-800">{outbox.error || `${outbox.pending} notificări în curs de trimitere…`} <button type="button" onClick={() => window.dispatchEvent(new Event('production-revision-retry'))} className="font-semibold underline">Reîncearcă trimiterea</button></p>}
    </aside>}
    {selected && <RevisionDialog key={`${userId}:${selected}`} id={selected} onClose={() => setSelected('')} />}
  </>;
}

function ProductionRevisionHistoryContent({ orderId, active }: { orderId: string; active: boolean }) {
  const [rows, setRows] = useState<RevisionHead[]>([]), [error, setError] = useState(''), [reload, setReload] = useState(0);
  useEffect(() => {
    if (!active || orderId === 'noua') return;
    const controller = new AbortController();
    const work = watchNotificationRefresh(async isCurrent => {
      try { const value = await request<RevisionHead[]>(`order/${encodeURIComponent(orderId)}`, false, controller.signal); if (isCurrent()) { setRows(value); setError(''); } }
      catch (e) { if (isCurrent() && !controller.signal.aborted) setError((e as Error).message); }
    }, [REVISION_UPDATE_EVENT]);
    const subscribed = pb.collection('notificari').subscribe('*', event => { if (notificationRefreshRelevant(event.record, 'production', undefined, event.action)) work.changed(); }).catch(() => null);
    void work.refresh();
    return () => { work.stop(); controller.abort(); void subscribed.then(stop => stop?.()); };
  }, [orderId, active, reload]);
  return <details className="rounded-lg border border-slate-200 p-2.5"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Modificări comunicate ({rows.length})</summary>{error && <p role="alert" className="mt-2 text-xs text-amber-700">{error} <button type="button" onClick={() => setReload(n => n+1)} className="underline">Reîncearcă</button></p>}<ul className="mt-2 space-y-1">{rows.map(row => <li key={row.id}><button type="button" onClick={() => openProductionRevision(row.id)} className="w-full rounded bg-slate-50 p-2 text-left text-xs text-slate-700 hover:bg-indigo-50">{row.actorName} · {new Date(row.at).toLocaleString('ro-RO')} · {row.sections.map(section => labels[section]).join(', ')} · Vezi primirea</button></li>)}</ul>{!rows.length && !error && <p className="mt-2 text-xs text-slate-500">Nu există modificări comunicate pentru această comandă.</p>}</details>;
}

export default function ProductionRevisionCenter() {
  return <FeatureGate id="productionRevisions"><ProductionRevisionCenterContent /></FeatureGate>;
}

export function ProductionRevisionHistory(props: ComponentProps<typeof ProductionRevisionHistoryContent>) { return <FeatureGate id="productionRevisions"><ProductionRevisionHistoryContent {...props}/></FeatureGate>; }
