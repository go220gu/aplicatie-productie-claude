"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Star, RefreshCw } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { usePermissions } from '@/hooks/usePermissions';
import { allowAppNavigation } from '@/lib/saveFeedback';
import ColleagueTasksPreviewModal from '@/components/ColleagueTasksPreviewModal';
import { changePinnedColleague, colleagueName, loadColleagueActivities, loadTeamDirectory, type ActivityColleague, type ColleagueActivity } from '@/lib/teamActivity';

function TeamActivityPanelContent({ userId, english = false, onNavigate }: { userId: string; english?: boolean; onNavigate: () => void }) {
  const router = useRouter(), { can } = usePermissions();
  const [users, setUsers] = useState<ActivityColleague[]>([]), [pinned, setPinned] = useState<string[]>([]);
  const [activities, setActivities] = useState<Record<string, ColleagueActivity>>({});
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [activityError, setActivityError] = useState(false);
  const [activityLoading, setActivityLoading] = useState(true);
  const [saving, setSaving] = useState(''), [saveError, setSaveError] = useState(''), [query, setQuery] = useState(''), [all, setAll] = useState(false);
  const [preview, setPreview] = useState<ActivityColleague | null>(null), [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  const previewOpener = useRef<HTMLButtonElement | null>(null);
  const previewDialog = useRef<HTMLDivElement>(null);
  const closePreview = () => { setPreview(null); requestAnimationFrame(() => previewOpener.current?.focus()); };
  useLayoutEffect(() => { if (preview) (previewDialog.current?.querySelector<HTMLElement>('button') || previewDialog.current)?.focus(); }, [preview]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    void loadTeamDirectory(pb, userId, controller.signal).then(result => { if (!controller.signal.aborted) { setUsers(result.users); setPinned(result.pinned); setLoading(false); } }).catch(() => { if (!controller.signal.aborted) { setError(english ? 'Team data could not be loaded.' : 'Lista colegilor nu a putut fi încărcată.'); setLoading(false); } });
    return () => controller.abort();
  }, [userId, attempt, english]);
  useEffect(() => {
    const controller = new AbortController(); let version = 0;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      const ticket = ++version;
      void loadColleagueActivities(pb, controller.signal).then(result => { if (!controller.signal.aborted && ticket === version) { setActivities(result); setActivityError(false); setActivityLoading(false); } }).catch(() => { if (!controller.signal.aborted && ticket === version) { setActivityError(true); setActivityLoading(false); } });
    };
    refresh(); const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [userId, attempt]);
  const retry = () => { setError(''); setLoading(true); setAttempt(value => value + 1); };
  const pin = async (user: ActivityColleague) => {
    if (saving) return;
    setSaving(user.id); setSaveError('');
    try { const next = await changePinnedColleague(pb, userId, user.id, !pinned.includes(user.id)); if (alive.current) setPinned(next); }
    catch { if (alive.current) setSaveError(english ? 'Favorites were not saved. Try again.' : 'Colegii favoriți nu au putut fi salvați. Reîncearcă.'); }
    finally { if (alive.current) setSaving(''); }
  };
  const shown = users.filter(user => (all || pinned.includes(user.id)) && colleagueName(user).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div onKeyDown={event => { if (preview && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closePreview(); } }} className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><button type="button" aria-pressed={!all} onClick={() => setAll(false)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${!all ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}>{english ? 'Favorites' : 'Colegii mei'} ({pinned.filter(id => users.some(user => user.id === id)).length})</button><button type="button" aria-pressed={all} onClick={() => setAll(true)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${all ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}>{english ? 'All colleagues' : 'Toți colegii'}</button><button type="button" onClick={retry} disabled={loading} aria-label={english ? 'Refresh team' : 'Reîncarcă echipa'} className="ml-auto rounded-lg border p-2 text-slate-500 disabled:opacity-40"><RefreshCw size={14} /></button></div>
    <input aria-label={english ? 'Search colleagues' : 'Caută un coleg'} value={query} onChange={event => setQuery(event.target.value)} placeholder={english ? 'Colleague name…' : 'Numele colegului…'} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
    <p className="text-[11px] text-slate-500">{english ? 'Current work sessions; refreshes every 30 seconds while this panel is open. No active session does not mean offline.' : 'Sesiuni de lucru curente; actualizare la 30 de secunde cât panoul este deschis. Lipsa unei sesiuni nu înseamnă că persoana este offline.'}</p>
    {loading && <p role="status" className="text-sm text-slate-500">{english ? 'Loading…' : 'Se încarcă…'}</p>}
    {error && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error} <button type="button" onClick={retry} className="underline">{english ? 'Retry' : 'Reîncearcă'}</button></div>}
    {activityError && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{english ? 'Activity could not be refreshed. Use Refresh team to retry.' : 'Activitatea nu a putut fi actualizată. Folosește Reîncarcă echipa pentru reîncercare.'}</p>}
    {saveError && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{saveError}</p>}
    {!loading && !error && !shown.length && <p className="py-4 text-sm text-slate-500">{query ? english ? 'No matching colleagues.' : 'Nu există colegi care corespund căutării.' : all ? english ? 'No colleagues available.' : 'Nu există colegi disponibili.' : english ? 'Choose All colleagues and use the star to select favorites.' : 'Alege Toți colegii și folosește steluța pentru a adăuga favoriți.'}</p>}
    {!loading && !error && <ul className="space-y-2">{shown.map(user => {
      const session = activities[user.id], order = session?.expand?.comanda;
      return <li key={user.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center gap-2"><button type="button" onClick={event => { previewOpener.current = event.currentTarget; setPreview(user); }} className="min-w-0 flex-1 break-words text-left text-sm font-bold text-slate-800 hover:text-indigo-700" title={english ? 'View colleague tasks' : 'Vezi taskurile colegului'}>{colleagueName(user)}</button><button type="button" disabled={!!saving} aria-label={`${pinned.includes(user.id) ? english ? 'Unpin' : 'Scoate din favoriți' : english ? 'Pin' : 'Adaugă la favoriți'} ${colleagueName(user)}`} aria-pressed={pinned.includes(user.id)} onClick={() => void pin(user)} className="shrink-0 rounded-lg p-1.5 text-amber-500 hover:bg-amber-50 disabled:opacity-40"><Star size={17} fill={pinned.includes(user.id) ? 'currentColor' : 'none'} /></button></div>
        {activityLoading ? <p className="text-xs text-slate-400">{english ? 'Loading activity…' : 'Se încarcă activitatea…'}</p> : activityError ? <p className="text-xs text-slate-400">{english ? 'Activity unavailable' : 'Activitate indisponibilă'}</p> : order ? <button type="button" disabled={can('fise_comanda') === 'none'} onClick={() => { if (allowAppNavigation()) { onNavigate(); router.push(`/comenzi/${encodeURIComponent(order.id)}`); } }} className="mt-1 block w-full break-words text-left text-xs text-emerald-700 hover:underline disabled:cursor-default disabled:no-underline"><span className="mr-1">●</span>{order.ibee_id ? `#${order.ibee_id} · ` : ''}{[order.client, order.titlu].filter(Boolean).join(' · ')}</button> : <p className="mt-1 text-xs text-slate-500">{session ? english ? 'Active session without a linked order' : 'Sesiune activă fără comandă asociată' : english ? 'No active work session' : 'Fără sesiune de lucru activă'}</p>}
      </li>;
    })}</ul>}
    {preview && <div ref={previewDialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={english ? 'Colleague tasks' : 'Taskurile colegului'}><ColleagueTasksPreviewModal userId={preview.id} userName={colleagueName(preview)} onClose={closePreview} /></div>}
  </div>;
}

export default function TeamActivityPanel(props: ComponentProps<typeof TeamActivityPanelContent>) {
  return <FeatureGate id="teamActivity"><TeamActivityPanelContent {...props} /></FeatureGate>;
}
