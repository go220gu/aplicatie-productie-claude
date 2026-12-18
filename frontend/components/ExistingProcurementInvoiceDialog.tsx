"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Link2,X,RefreshCw} from 'lucide-react';
import {mobileProcurementRequest,signalInvoices} from '@/hooks/useProcurementInvoices';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import type {ExistingInvoice,InvoiceLinks} from '@/lib/mobileProcurement';
import {INVOICES_EVENT} from '@/lib/mobileProcurement';
import ProcurementInvoiceBadge from './ProcurementInvoiceBadge';

type Page={items:ExistingInvoice[];hasMore:boolean};
export default function ExistingProcurementInvoiceDialog({links,onClose,onSaved}:{links:InvoiceLinks;onClose:()=>void;onSaved:()=>void}) {
  const [search,setSearch]=useState(''),[items,setItems]=useState<ExistingInvoice[]>([]),[page,setPage]=useState(1),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const controller=useRef<AbortController|null>(null),generation=useRef(0),saving=useRef(false);
  const [reload,setReload]=useState(0);
  useUnsavedChanges(()=>saving.current);
  useEffect(()=>{
    const token=++generation.current,current=new AbortController();controller.current=current;
    const timer=setTimeout(()=>{
      void mobileProcurementRequest<Page>(`/api/procurement-invoices?available=1&page=1&search=${encodeURIComponent(search)}`,undefined,current.signal).then(result=>{
        if(!current.signal.aborted&&token===generation.current){setItems(result.items);setPage(1);setMore(result.hasMore);setError('');}
      }).catch(e=>{if(!current.signal.aborted&&token===generation.current)setError(e.message);}).finally(()=>{if(!current.signal.aborted&&token===generation.current)setLoading(false);});
    },180);
    return()=>{clearTimeout(timer);current.abort();};
  },[search,reload]);
  useEffect(()=>{
    const changed=()=>{generation.current++;controller.current?.abort();setLoading(true);setReload(value=>value+1);};
    window.addEventListener(INVOICES_EVENT,changed);return()=>window.removeEventListener(INVOICES_EVENT,changed);
  },[]);
  const loadMore=async()=>{
    const token=generation.current;setLoading(true);setError('');
    try {const result=await mobileProcurementRequest<Page>(`/api/procurement-invoices?available=1&page=${page+1}&search=${encodeURIComponent(search)}`,undefined,controller.current?.signal);if(token===generation.current){setItems(previous=>[...new Map([...previous,...result.items].map(item=>[item.id,item])).values()]);setPage(value=>value+1);setMore(result.hasMore);}}
    catch(e){if(token===generation.current&&!controller.current?.signal.aborted)setError((e as Error).message);}
    finally{if(token===generation.current&&!controller.current?.signal.aborted)setLoading(false);}
  };
  const attach=async(invoice:ExistingInvoice)=>{
    if(saving.current)return;saving.current=true;setBusy(invoice.id);setError('');
    try {await mobileProcurementRequest('/api/procurement-invoices',{action:'link',id:invoice.id,links});signalInvoices();onSaved();}
    catch(e){setError((e as Error).message);}
    finally{saving.current=false;setBusy('');}
  };
  return createPortal(<div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/50 p-2" onClick={event=>{event.stopPropagation();if(!saving.current)onClose();}}>
    <section role="dialog" aria-modal="true" aria-label="Alege o factură existentă" className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={event=>event.stopPropagation()} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'&&!saving.current)onClose();}}>
      <header className="flex items-center gap-1 border-b px-3 py-2"><h2 className="mr-auto text-sm font-bold text-slate-800">Factură existentă</h2><button type="button" aria-label="Reîncarcă facturile" disabled={loading||!!busy} onClick={()=>{setLoading(true);setReload(value=>value+1);}} className="rounded p-2"><RefreshCw size={15}/></button><button type="button" aria-label="Închide alegerea facturii" disabled={!!busy} onClick={onClose} className="rounded p-2"><X size={17}/></button></header>
      <div className="shrink-0 space-y-2 border-b p-3"><p className="text-xs text-slate-600">Alege factura pentru <b>{links.length===1?'materialul selectat':`${links.length} materiale selectate`}</b>. Imaginea și asocierile existente se păstrează.</p><input autoFocus type="search" disabled={!!busy} aria-label="Caută factură existentă" value={search} placeholder="Caută după comandă, client sau material…" className="min-h-10 w-full rounded-md border px-3 text-sm" onChange={event=>{generation.current++;controller.current?.abort();setSearch(event.target.value);setItems([]);setPage(1);setMore(false);setLoading(true);setError('');}}/></div>
      {error&&<p role="alert" className="shrink-0 border-b bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      <div className="min-h-0 flex-1 space-y-2 overflow-auto overscroll-contain p-3">
        {items.map(invoice=><article key={invoice.id} className="rounded-lg border border-slate-200 p-3"><div className="flex items-center justify-between gap-2"><b className="text-xs text-slate-800">{new Date(invoice.created.replace(' ','T')).toLocaleString('ro-RO')}</b><ProcurementInvoiceBadge invoices={[{id:invoice.id,created:invoice.created}]}/></div><p className="mt-1 whitespace-pre-wrap break-words text-xs text-indigo-800">{invoice.orders.join('\n')}</p><p className="mt-1 break-words text-xs text-slate-600">{invoice.materials.join(', ')}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="text-[11px] text-slate-500">{invoice.linkedCount} materiale asociate</span><button type="button" disabled={!!busy} onClick={()=>void attach(invoice)} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"><Link2 size={13}/>{busy===invoice.id?'Se leagă…':'Leagă factura'}</button></div></article>)}
        {loading&&<p role="status" className="p-3 text-center text-xs text-slate-500">Se încarcă facturile…</p>}
        {!loading&&!items.length&&<p className="p-3 text-center text-sm text-slate-500">{more?'Încearcă și facturile mai vechi pentru alte rezultate.':'Nu am găsit facturi pentru această căutare.'}</p>}
        {more&&<button type="button" disabled={loading||!!busy} onClick={()=>void loadMore()} className="min-h-10 w-full rounded-md border text-xs text-indigo-700 disabled:opacity-40">Încarcă facturi mai vechi</button>}
      </div>
    </section>
  </div>,document.body);
}
