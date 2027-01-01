"use client";
import { useEffect, useRef, useState } from 'react';
import { CopyPlus, Search, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { cloneProcurementImport, procurementImportCurrency, procurementImportSource, type ProcurementImportCurrency } from '@/lib/procurementImport';
import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';

type SourceOrder = { id: string; ibee_id?: string; numar?: string; client?: string; titlu?: string; created?: string; status?: string };
type Source = { order: SourceOrder; rows: Record<string, unknown>[]; currency: ProcurementImportCurrency };
type Props = { orderId?: string; rows: AprovRow[]; currency: ProcurementImportCurrency; disabled?: boolean; onImport: (rows: AprovRow[]) => void };
const label = (order: SourceOrder) => `${order.ibee_id ? order.ibee_id + ' · ' : ''}${order.client || 'Fără client'} · ${order.titlu || 'Fără titlu'}`;

function ImportDialog({ orderId, rows, currency, onImport, onClose }: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null), selection = useRef<AbortController | null>(null);
  const [query, setQuery] = useState(''), [page, setPage] = useState(1), [results, setResults] = useState<SourceOrder[]>([]), [more, setMore] = useState(false);
  const [searching, setSearching] = useState(true), [loadingSource, setLoadingSource] = useState(''), [source, setSource] = useState<Source | null>(null), [copyPrices, setCopyPrices] = useState(true), [error, setError] = useState('');
  const imported = useRef(false), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const element = dialog.current; element?.showModal();
    return () => { mounted.current = false; selection.current?.abort(); element?.close(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController(); let alive = true;
    const term = query.trim();
    if (term.length === 1) { setResults([]); setMore(false); setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(() => {
      void withRequestTimeout(20000, controller.signal, async signal => {
        const parts = ['id !~ "mtj%"'];
        if (orderId) parts.push(pb.filter('id!={:id}', { id: orderId }));
        if (term) parts.push(pb.filter('(ibee_id ?~ {:term} || client ?~ {:term} || titlu ?~ {:term})', { term }));
        return pb.collection('comenzi').getList(page, 20, { filter: parts.join(' && '), sort: '-created,-id', fields: 'id,ibee_id,numar,client,titlu,created,status', skipTotal: true, requestKey: null, signal });
      }).then(response => { if (alive) { setResults(previous => page === 1 ? response.items : [...previous, ...response.items.filter(item => !previous.some(old => old.id === item.id))]); setMore(response.items.length === 20); } })
        .catch(failure => { if (alive && !controller.signal.aborted) setError((failure as Error).message || 'Căutarea nu a reușit.'); })
        .finally(() => { if (alive) setSearching(false); });
    }, term ? 250 : 0);
    return () => { alive = false; clearTimeout(timer); controller.abort(); };
  }, [orderId, query, page]);
  const choose = async (order: SourceOrder) => {
    selection.current?.abort(); const controller = new AbortController(); selection.current = controller;
    setLoadingSource(order.id); setSource(null); setError('');
    try {
      const record = await withRequestTimeout(20000, controller.signal, signal => pb.collection('comenzi').getOne(order.id, { fields: 'id,ibee_id,numar,client,titlu,necesar_aprovizionare,aprovizionare_extra.moneda_preturi', requestKey: null, signal }));
      if (!mounted.current || controller.signal.aborted) return;
      const materials = procurementImportSource(record.necesar_aprovizionare);
      const sourceCurrency = procurementImportCurrency(record.aprovizionare_extra);
      setSource({ order: record, rows: materials, currency: sourceCurrency }); setCopyPrices(sourceCurrency === currency);
    } catch (failure) { if (mounted.current && !controller.signal.aborted) setError((failure as Error).message); }
    finally { if (mounted.current && selection.current === controller) setLoadingSource(''); }
  };
  const canCopyPrices = source?.currency === currency;
  return <dialog ref={dialog} aria-labelledby="procurement-import-title" onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }} className="m-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/50">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3"><h2 id="procurement-import-title" className="text-sm font-bold">Importă necesarul din altă comandă</h2><button type="button" aria-label="Închide" onClick={onClose} className="rounded p-1 hover:bg-slate-200"><X size={18} /></button></header>
      <div className="min-h-0 overflow-y-auto p-4">
        <label className="relative block"><span className="sr-only">Caută comanda sursă</span><Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input ref={input} autoFocus type="search" value={query} placeholder="Caută după IBEE, client sau denumirea comenzii…" onChange={event => { selection.current?.abort(); setLoadingSource(''); setSource(null); setQuery(event.target.value); setPage(1); setResults([]); setError(''); }} onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); dialog.current?.querySelector<HTMLButtonElement>('[data-import-result]')?.focus(); } else if (event.key === 'Enter') { event.preventDefault(); if (results.length && !searching) void choose(results[0]); } }} className="w-full rounded-md border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500" /></label>
        <p className="mt-1 text-[11px] text-slate-500">{query.trim() ? 'Căutăm inclusiv în comenzile vechi și livrate.' : 'Comenzi recente · caută pentru a găsi o comandă mai veche.'}</p>
        {query.trim().length === 1 && <p className="mt-2 text-xs text-slate-500">Introdu cel puțin două caractere.</p>}
        <div className="mt-3 max-h-52 space-y-1 overflow-y-auto overscroll-contain" aria-label="Comenzi găsite">
          {results.map((order, index) => <button key={order.id} type="button" data-import-result aria-pressed={source?.order.id === order.id} onClick={() => void choose(order)} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>('[data-import-result]'); if (event.key === 'ArrowUp' && index === 0) input.current?.focus(); else buttons?.[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus(); } }} className={`block w-full rounded-md border px-3 py-2 text-left text-xs hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 ${source?.order.id === order.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}><span className="block font-semibold">{label(order)}</span><span className="mt-0.5 block text-[11px] text-slate-500">{order.created ? new Date(order.created.replace(' ', 'T')).toLocaleDateString('ro-RO') : ''}{order.status ? ` · ${order.status}` : ''}{loadingSource === order.id ? ' · Se încarcă materialele…' : ''}</span></button>)}
        </div>
        {searching && <p role="status" className="mt-2 text-xs text-slate-500">Se caută…</p>}
        {!searching && !results.length && query.trim().length !== 1 && <p className="mt-2 text-xs text-slate-500">Nicio comandă găsită.</p>}
        {more && <button type="button" disabled={searching} onClick={() => { setError(''); setPage(old => old + 1); }} className="mt-2 text-xs font-semibold text-indigo-700 disabled:opacity-40">Mai multe comenzi</button>}
        {source && <section className="mt-4 border-t pt-3" aria-label="Previzualizare necesar"><h3 className="text-xs font-bold">{label(source.order)}</h3><p className="mt-1 text-xs text-slate-600">{source.rows.length} materiale · {source.currency}</p>
          {!source.rows.length ? <p className="mt-2 text-xs text-amber-700">Această comandă nu are necesar de aprovizionare. Alege altă comandă.</p> : <>
            <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b bg-slate-50 text-slate-500"><th className="px-2 py-1">Material</th><th className="px-2 py-1">Format</th><th className="px-2 py-1 text-right">Cantitate</th></tr></thead><tbody>{source.rows.slice(0, 30).map((row, index) => <tr key={index} className="border-b border-slate-100"><td className="px-2 py-1">{typeof row.nume === 'string' ? row.nume : '—'}</td><td className="px-2 py-1">{typeof row.format === 'string' ? row.format : '—'}</td><td className="px-2 py-1 text-right">{typeof row.cantitate === 'number' || typeof row.cantitate === 'string' ? row.cantitate : '—'}</td></tr>)}</tbody></table></div>
            {source.rows.length > 30 && <p className="mt-1 text-[11px] text-slate-500">Previzualizare: primele 30 de rânduri. Se vor importa toate cele {source.rows.length} materiale.</p>}
            <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={canCopyPrices && copyPrices} disabled={!canCopyPrices} onChange={event => setCopyPrices(event.target.checked)} />Copiază și prețurile unitare</label>
            {!canCopyPrices && <p className="mt-1 text-xs text-amber-700">Comanda sursă este în {source.currency}, iar cea curentă în {currency}. Materialele se importă fără prețuri, pentru a evita folosirea unei monede greșite.</p>}
          </>}
        </section>}
        {error && <p role="alert" className="mt-3 rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      </div>
      <footer className="shrink-0 border-t bg-slate-50 p-3"><p className="mb-2 text-[11px] text-slate-600">Materialele se adaugă la lista curentă, cu starea „Necomandat”. Verifică lista și apasă „Salvează modificări”.</p><div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-md border bg-white px-3 py-2 text-xs">Anulează</button><button type="button" disabled={!source?.rows.length || !!loadingSource} onClick={() => {
        if (!source || imported.current) return;
        try { const copied = cloneProcurementImport(source.rows, { current: rows, sourceCurrency: source.currency, targetCurrency: currency, copyPrices: canCopyPrices && copyPrices }); onImport(copied); imported.current = true; onClose(); }
        catch (failure) { setError((failure as Error).message); }
      }} className="rounded-md bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Importă {source?.rows.length || ''} materiale</button></div></footer>
    </div>
  </dialog>;
}

export default function ProcurementImportButton(props: Props) {
  const { can, loading } = usePermissions(), { user } = useAuth();
  const [open, setOpen] = useState(false), [notice, setNotice] = useState('');
  const allowed = can('aprovizionare') === 'edit' || can('fise_comanda') === 'edit';
  return <><button type="button" disabled={props.disabled || loading || !allowed} title={allowed ? 'Copiază materialele dintr-o comandă existentă' : 'Ai nevoie de drept de editare a aprovizionării'} onClick={() => { setNotice(''); setOpen(true); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-40"><CopyPlus size={13} />Importă necesar</button>
    {notice && <span role="status" className="text-[11px] text-indigo-700">{notice}</span>}
    {open && allowed && <ImportDialog key={`${user?.id || ''}:${props.orderId || ''}`} {...props} onClose={() => setOpen(false)} onImport={rows => { props.onImport(rows); setNotice(`${rows.length} materiale adăugate în formular.`); }} />}
  </>;
}
