"use client";
import { useAppFeature } from '@/context/AppFeaturesProvider';

import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Search, FileText, LayoutGrid, Users, Box, X, LoaderCircle } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/context/AuthProvider';
import dynamic from 'next/dynamic';
const OrderContextMenu = dynamic(() => import('@/components/OrderContextMenu'));
const SearchQuickActions = dynamic(() => import('@/components/SearchQuickActions'));
import { useUiCustomization } from '@/context/UiCustomizationProvider';
import { shortcutLabel } from '@/lib/uiCustomization';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { WORKFLOW_ISSUE_CREATE_EVENT } from '@/lib/workflowIssueLauncher';
import { groupedResults, matchingPages, searchPages, searchRecords, SEARCH_GROUPS, type SearchResult, type SearchKind } from '@/lib/globalSearch';

export default function CommandPalette() {
  const router = useRouter();
  const { user } = useAuth();
  const { can, loading: permissionsLoading } = usePermissions();
  const { preferences, ganttAllowed } = useUiCustomization();
  const [open, setOpen] = useState(false), [query, setQuery] = useState(''), [retry, setRetry] = useState(0);
  const [response, setResponse] = useState<{ key: string; searchKey: string; results: SearchResult[]; errors: SearchKind[] } | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [contextMenu, setContextMenu] = useState<{ orderId: string; x: number; y: number } | null>(null);
  const [quickResult, setQuickResult] = useState<SearchResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null), dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wasQuickOpen = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);
  // can() is recreated by the permissions hook; stabilize its result to avoid repeating requests.
  const issuesEnabled=useAppFeature('workflowIssues');
  const pageSnapshot = JSON.stringify(searchPages(can, ganttAllowed, preferences).filter(item => issuesEnabled || item.url !== '/probleme'));
  const pages = useMemo<SearchResult[]>(() => JSON.parse(pageSnapshot), [pageSnapshot]);
  const orders = can('lista_comenzi') !== 'none' && can('fise_comanda') !== 'none';
  const clients = can('clienti') !== 'none', materials = can('magazie') !== 'none';
  const term = query.trim(), ready = !!user && !permissionsLoading;
  const searchKey = JSON.stringify([term, orders, clients, materials, user?.id]);
  const requestKey = JSON.stringify([searchKey, retry]);
  const loading = ready && term.length >= 2 && response?.searchKey !== searchKey;
  const refreshing = ready && term.length >= 2 && !loading && response?.key !== requestKey;
  const results = useMemo(() => [
    ...(ready && term.length >= 2 && response?.searchKey === searchKey ? response.results : []),
    ...(ready ? matchingPages(pages, term) : []),
  ], [ready, term, response, searchKey, pages]);
  const groups = groupedResults(results), selected = results[selectedIndex];
  const errors = response?.key === requestKey ? response.errors : [];
  const quickActionsEnabled=useAppFeature('searchQuickActions');
  const activeQuickResult=quickActionsEnabled?quickResult:null;
  const close = () => { if (activeQuickResult) return; setOpen(false); setContextMenu(null); };
  const openQuick = (result: SearchResult) => {
    if(!quickActionsEnabled)return;
    if (result.type === 'comanda' && can('meniu_contextual') !== 'none' || result.type === 'material' && can('magazie') !== 'none') setQuickResult(result);
  };
  const navigate = (result: SearchResult) => {
    if (!ready || loading || !allowAppNavigation()) return;
    router.push(result.url); close();
  };

  useEffect(() => {
    const toggle = () => {
      if (activeQuickResult) return;
      if (!user || document.querySelector('[data-machine-alert-overlay]')) return;
      setOpen(previous => !previous); setContextMenu(null); setQuery(''); setResponse(null); setSelectedIndex(0);
    };
    window.addEventListener('app-command-palette-toggle', toggle);
    const report = () => { setOpen(false); setContextMenu(null); setQuickResult(null); };
    window.addEventListener(WORKFLOW_ISSUE_CREATE_EVENT, report);
    return () => { window.removeEventListener('app-command-palette-toggle', toggle); window.removeEventListener(WORKFLOW_ISSUE_CREATE_EVENT, report); };
  }, [user, activeQuickResult]);
  useEffect(() => {
    if (!open || !ready || term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchRecords(pb, term, { orders, clients, materials }, controller.signal).then(value => {
        if (!controller.signal.aborted) { setResponse({ key: requestKey, searchKey, ...value }); setSelectedIndex(index => Math.min(index, Math.max(0, value.results.length + matchingPages(pages, term).length - 1))); }
      }).catch(() => {
        if (!controller.signal.aborted) setResponse({ key: requestKey, searchKey, results: [], errors: [...orders ? ['comanda' as const] : [], ...clients ? ['client' as const] : [], ...materials ? ['material' as const] : []] });
      });
    }, 220);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, ready, term, orders, clients, materials, requestKey, searchKey, pages]);
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => { if (openerRef.current?.isConnected) openerRef.current.focus(); };
  }, [open]);
  useLayoutEffect(() => {
    if (wasQuickOpen.current && !activeQuickResult) inputRef.current?.focus();
    wasQuickOpen.current = !!activeQuickResult;
  }, [activeQuickResult]);
  useLayoutEffect(() => {
    if (!open || activeQuickResult) return;
    const list = listRef.current, item = document.getElementById(`global-search-result-${selectedIndex}`);
    if (!list || !item) return;
    const frame = requestAnimationFrame(() => {
      const viewport = list.getBoundingClientRect(), row = item.getBoundingClientRect();
      // Account for the sticky group heading and scroll only the result container.
      const top = viewport.top + 30;
      if (row.top < top) list.scrollTop -= top - row.top;
      else if (row.bottom > viewport.bottom) list.scrollTop += row.bottom - viewport.bottom;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, selectedIndex, results, activeQuickResult]);

  if (!open || !user) return null;
  return <div className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/50 px-2 pt-[5vh] backdrop-blur-sm sm:px-4 sm:pt-[10vh]" onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Căutare globală" className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onKeyDown={event => {
      if (contextMenu || activeQuickResult || event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('[data-machine-alert-overlay]')) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !loading) {
        event.preventDefault(); setSelectedIndex(index => Math.max(0, Math.min(results.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))); inputRef.current?.focus();
      }
      if ((event.key === 'Enter' || event.key === 'ArrowRight') && event.target === inputRef.current && selected) { event.preventDefault(); navigate(selected); }
      if (quickActionsEnabled && event.key === 'ArrowLeft' && event.target === inputRef.current && selected && !loading && (selected.type === 'comanda' || selected.type === 'material')) { event.preventDefault(); openQuick(selected); }
      if (event.key === 'Tab') {
        const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input,button:not(:disabled),[tabindex="0"]') || []).filter(element => element.tabIndex >= 0);
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <Search size={20} className="shrink-0 text-indigo-500" />
        <input ref={inputRef} type="text" role="combobox" aria-label="Caută comenzi, clienți, materiale sau pagini" aria-autocomplete="list" aria-expanded="true" aria-controls="global-search-results" aria-activedescendant={!loading && selected ? `global-search-result-${selectedIndex}` : undefined} autoComplete="off" value={query} onChange={event => { setQuery(event.target.value); setSelectedIndex(0); }} placeholder="Comenzi, clienți, materiale, pagini…" className="min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400" />
        <button type="button" onClick={close} aria-label="Închide căutarea" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
      </div>
      <div ref={listRef} className="min-h-0 overflow-y-auto overscroll-contain" aria-busy={loading || refreshing || permissionsLoading}>
        <div role="status" aria-live="polite" className="px-4 py-2 text-xs text-slate-500">
          {permissionsLoading ? 'Se verifică accesul…' : loading ? <span className="flex items-center gap-2"><LoaderCircle size={14} className="animate-spin" />Se caută…</span> : term.length < 2 ? 'Navighează la o pagină sau scrie minimum 2 caractere pentru a căuta în date.' : refreshing ? 'Se actualizează rezultatele…' : `${results.length} rezultate afișate · maximum 15 comenzi, 10 clienți și 10 materiale.`}
        </div>
        {!!errors.length && <div role="alert" className="mx-3 mb-2 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"><span>Unele date nu au putut fi încărcate ({errors.map(type => SEARCH_GROUPS.find(group => group.type === type)?.label).join(', ')}). Lista poate fi incompletă.</span><button type="button" onClick={() => setRetry(value => value + 1)} className="shrink-0 font-semibold underline">Reîncearcă</button></div>}
        <div id="global-search-results" role="listbox" aria-label="Rezultatele căutării" className="pb-2">
          {!loading && !permissionsLoading && groups.length === 0 && <div className="px-4 py-8 text-center text-sm text-slate-500">{errors.length ? 'Căutarea nu este completă. Reîncearcă încărcarea.' : 'Niciun rezultat. Încearcă alt număr sau o parte din denumire.'}</div>}
          {!loading && groups.map(group => <div key={group.type} role="group" aria-label={group.label}>
            <div className="sticky top-0 z-10 flex items-center justify-between border-y border-slate-100 bg-slate-50 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500"><span>{group.label}</span><span>{group.items.length}</span></div>
            {group.items.map(result => {
              const index = results.indexOf(result), Icon = result.type === 'comanda' ? FileText : result.type === 'client' ? Users : result.type === 'material' ? Box : LayoutGrid;
              return <button key={result.id} id={`global-search-result-${index}`} type="button" role="option" aria-selected={index === selectedIndex} tabIndex={-1} onMouseMove={() => setSelectedIndex(index)} onClick={() => navigate(result)} onContextMenu={event => {
                if (quickActionsEnabled && result.type === 'material') { event.preventDefault(); event.stopPropagation(); openQuick(result); return; }
                if (result.type !== 'comanda' || can('meniu_contextual') === 'none') return;
                event.preventDefault(); event.stopPropagation(); setContextMenu({ orderId: result.id, x: event.clientX, y: event.clientY });
              }} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${index === selectedIndex ? 'bg-indigo-50 text-indigo-950' : 'text-slate-800 hover:bg-slate-50'}`}>
                <Icon size={17} className={`shrink-0 ${result.type === 'comanda' ? 'text-blue-500' : result.type === 'client' ? 'text-emerald-500' : result.type === 'material' ? 'text-amber-500' : 'text-slate-400'}`} />
                <div className="min-w-0 flex-1">
                  <div className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{result.number && <span className="mr-2 font-mono text-xs text-indigo-600">#{result.number}</span>}{result.title}</div>
                  {result.subtitle && <div className="mt-0.5 break-words text-xs text-slate-500">{result.subtitle}</div>}
                  {result.status && <span className="mt-1 inline-block max-w-full break-words rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">{result.status}</span>}
                </div>
              </button>;
            })}
          </div>)}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500"><span>↑ ↓ navigare · → / Enter deschide · ← acțiuni · Esc închide</span>{preferences.shortcuts.search && <span>{shortcutLabel(preferences.shortcuts.search)} căutare</span>}{results.some(result => result.type === 'comanda') && can('meniu_contextual') !== 'none' && <span>Click dreapta pe comandă: meniu complet</span>}</div>
    </div>
    {contextMenu && <OrderContextMenu orderId={contextMenu.orderId} x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)} onUpdate={() => { setContextMenu(null); setRetry(value => value + 1); window.dispatchEvent(new CustomEvent('comenzi-updated')); }} />}
    {quickActionsEnabled && quickResult && <SearchQuickActions result={quickResult} onClose={() => setQuickResult(null)} onSaved={() => setRetry(value => value + 1)} />}
  </div>;
}
