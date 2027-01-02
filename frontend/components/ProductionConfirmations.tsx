"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { CONFIRMATION_SECTIONS, type ConfirmationSection, type ConfirmationStatus, type ProductionConfirmationView } from '@/lib/productionConfirmations';

const labels: Record<ConfirmationSection, [string, string]> = { files: ['Fișiere', 'Files'], technical: ['Detalii tehnice', 'Technical details'], materials: ['Materiale', 'Materials'] };
const states = { pending: ['Neconfirmat', 'Pending'], confirmed: ['Confirmat', 'Confirmed'], not_required: ['Nu este necesar', 'Not required'], outdated: ['Necesită reverificare', 'Needs review'] };
class ConfirmationError extends Error { constructor(message: string, public status: number) { super(message); } }
async function request(orderId: string, body?: unknown): Promise<ProductionConfirmationView> {
  const response = await fetch(`/api/production-readiness/${encodeURIComponent(orderId)}`, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await response.json();
  if (!response.ok) throw new ConfirmationError(value.error || 'Confirmările nu au putut fi salvate.', response.status);
  return value;
}

function ProductionConfirmationsContent({ orderId, active, draft, locale, refreshKey = 0 }: { orderId: string; active: boolean; draft: boolean; locale: string; refreshKey?: number }) {
  const [snapshot, setSnapshot] = useState<ProductionConfirmationView | null>(null);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const generation = useRef(0), refresh = useRef<() => void>(() => {});
  const localeIndex = locale === 'en' ? 1 : 0;
  const tr = (ro: string, en: string) => localeIndex ? en : ro;
  useEffect(() => {
    generation.current++; setError(''); setMessage('');
    if (!active || orderId === 'noua') return;
    let alive = true;
    const invalidate = () => { generation.current++; };
    const load = async () => {
      const current = ++generation.current; setLoading(true);
      try { const view = await request(orderId); if (alive && current === generation.current) { setSnapshot(view); setError(''); } }
      catch (failure) { if (alive && current === generation.current) { setError(failure instanceof Error ? failure.message : 'Confirmările nu au putut fi încărcate.'); setSnapshot(null); } }
      finally { if (alive && current === generation.current) setLoading(false); }
    };
    refresh.current = () => void load(); void load();
    let debounce: ReturnType<typeof setTimeout>;
    const changed = () => { clearTimeout(debounce); debounce = setTimeout(() => void load(), 250); };
    const subscriptions = ['comenzi', 'calendar_entries', 'estimari_articole', 'estimari'].map(collection => pb.collection(collection).subscribe(collection === 'comenzi' && !orderId.startsWith('machine-task:') ? orderId : '*', changed).catch(() => null));
    const focused = () => { if (document.visibilityState === 'visible') changed(); };
    const timer = window.setInterval(focused, 30000);
    window.addEventListener('focus', focused); window.addEventListener('production-confirmation-updated', changed); document.addEventListener('visibilitychange', focused);
    return () => { alive = false; invalidate(); clearTimeout(debounce); window.clearInterval(timer); window.removeEventListener('focus', focused); window.removeEventListener('production-confirmation-updated', changed); document.removeEventListener('visibilitychange', focused); subscriptions.forEach(subscription => { void subscription.then(unsubscribe => unsubscribe?.()); }); refresh.current = () => {}; };
  }, [orderId, active, refreshKey]);
  const view = snapshot?.orderId === orderId ? snapshot : null;
  const perform = async (section: ConfirmationSection, status: ConfirmationStatus) => {
    if (!view?.canConfirm || draft || busy || loading) return;
    if (status === 'pending' && !window.confirm(tr('Retragi confirmarea acestei secțiuni? Acțiunea va rămâne în istoric.', 'Withdraw this confirmation? The action will remain in the history.'))) return;
    const current = ++generation.current;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await request(orderId, { section, status, revision: view.sections[section].revision, signature: view.sections[section].signature });
      if (current === generation.current) { setSnapshot(result); setMessage(tr('Confirmarea a fost salvată.', 'Confirmation saved.')); }
      window.dispatchEvent(new Event('production-confirmation-updated'));
    } catch (failure) {
      if (current === generation.current) {
        setError(failure instanceof Error ? failure.message : 'Confirmarea nu a fost salvată.');
        if (failure instanceof ConfirmationError && [401, 403, 409].includes(failure.status)) setSnapshot(null);
      }
    } finally { setBusy(false); }
  };
  const date = (value: string) => new Date(value).toLocaleString(localeIndex ? 'en-GB' : 'ro-RO', { dateStyle: 'short', timeStyle: 'short' });
  if (orderId === 'noua') return null;
  return <div aria-label={tr('Confirmări pregătire producție', 'Production readiness confirmations')} aria-busy={busy || loading} className="space-y-2 border-b border-slate-100 pb-3">
    <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-semibold text-slate-700">{tr('Confirmări echipă', 'Team confirmations')}</h3>{error && <button type="button" disabled={loading || busy} onClick={() => refresh.current()} className="text-xs font-semibold text-indigo-700 disabled:opacity-40">{tr('Reîncearcă', 'Retry')}</button>}</div>
    {loading && <p role="status" className="text-[12px] text-slate-500">{tr('Se verifică confirmările…', 'Checking confirmations…')}</p>}
    {error && <p role="alert" className="rounded bg-amber-50 p-2 text-xs text-amber-800">{error}</p>}
    {message && <p role="status" className="text-xs text-emerald-700">{message}</p>}
    {draft && view?.canConfirm && <p className="text-[12px] text-amber-700">{tr('Salvează modificările comenzii înainte de confirmare.', 'Save the order changes before confirming.')}</p>}
    {view && <div className="grid gap-2 md:grid-cols-3">{CONFIRMATION_SECTIONS.map(section => {
      const confirmation = view.sections[section];
      return <div key={section} aria-label={`${labels[section][localeIndex]} · ${tr('confirmare', 'confirmation')}`} className="min-w-0 rounded-lg border border-slate-200 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-xs font-semibold text-slate-700">{labels[section][localeIndex]}</span><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${draft || confirmation.state === 'outdated' ? 'bg-amber-50 text-amber-800' : confirmation.state === 'confirmed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{draft ? tr('Modificări nesalvate', 'Unsaved changes') : states[confirmation.state][localeIndex]}</span></div>
        {confirmation.event && <p className="mt-1 break-words text-[11px] text-slate-500">{confirmation.state === 'outdated' ? tr('Confirmare anterioară:', 'Previous confirmation:') : confirmation.event.status === 'pending' ? tr('Retrasă de', 'Withdrawn by') : tr('De către', 'By')} {confirmation.event.actorName} · {date(confirmation.event.at)}</p>}
        {view.canConfirm && <div className="mt-2 flex flex-wrap gap-1">
          <button type="button" disabled={draft || busy || loading || confirmation.state === 'confirmed'} onClick={() => void perform(section, 'confirmed')} className="rounded border border-emerald-200 px-2 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40">{tr('Confirmă', 'Confirm')}</button>
          <button type="button" disabled={draft || busy || loading || confirmation.state === 'not_required'} onClick={() => void perform(section, 'not_required')} className="rounded border border-slate-200 px-2 py-1 text-[12px] text-slate-600 hover:bg-slate-50 disabled:opacity-40">{tr('Nu este necesar', 'Not required')}</button>
          {confirmation.state !== 'pending' && <button type="button" disabled={draft || busy || loading} onClick={() => void perform(section, 'pending')} className="px-1 py-1 text-[12px] text-slate-500 underline disabled:opacity-40">{tr('Retrage', 'Withdraw')}</button>}
        </div>}
      </div>;
    })}</div>}
    {!!view?.history.length && <details><summary className="cursor-pointer text-[12px] font-medium text-slate-500">{tr('Istoric confirmări', 'Confirmation history')} ({view.history.length})</summary><ol className="mt-2 max-h-44 space-y-1 overflow-y-auto text-[12px] text-slate-600">{view.history.map(event => <li key={`${event.section}:${event.revision}`} className="break-words">{labels[event.section][localeIndex]} · {event.status === 'pending' ? tr('Retrasă', 'Withdrawn') : states[event.status][localeIndex]} · {event.actorName} · {date(event.at)}</li>)}</ol></details>}
  </div>;
}

export default function ProductionConfirmations(props: ComponentProps<typeof ProductionConfirmationsContent>) {
  return <FeatureGate id="productionReadiness"><ProductionConfirmationsContent {...props} /></FeatureGate>;
}
