'use client';
import { useEffect, useRef, useState } from 'react';
import { MessageSquareWarning, X, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import OperatorReportImages from './OperatorReportImages';
import { useAuth } from '@/context/AuthProvider';
import { reportsRequest } from '@/lib/operatorReportsClient';
import { watchNotificationRefresh } from '@/lib/notificationRefresh';
import { REPORT_EVENT, type OperatorReport, type ReportAccess } from '@/lib/operatorReports';


export default function OperatorReportsButton({orderId}:{orderId?:string}={}){
  const {user}=useAuth();const actorId=user?.id;
  const [access,setAccess]=useState<ReportAccess|null>(null),[error,setError]=useState(''),[open,setOpen]=useState(false),[history,setHistory]=useState(false),[total,setTotal]=useState(0),[items,setItems]=useState<OperatorReport[]>([]),[hasMore,setHasMore]=useState(false),[page,setPage]=useState(1),[selected,setSelected]=useState<OperatorReport|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[reload,setReload]=useState(0);
  const [accessReload,setAccessReload]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null),identity=useRef(actorId);identity.current=actorId;
  const scope=orderId?`orderId=${encodeURIComponent(orderId)}`:'';
  useEffect(()=>{
    setAccess(null);setOpen(false);setItems([]);setTotal(0);setSelected(null);setError('');if(!actorId)return;
    const controller=new AbortController();let disposed=false;
    reportsRequest<ReportAccess & {total:number}>(`/summary?${scope}`,undefined,controller.signal).then(result=>{if(!disposed){setAccess(result);setTotal(result.total);}}).catch(e=>{if(!disposed)setError(e.message);});
    return()=>{disposed=true;controller.abort();};
  },[actorId,accessReload,scope]);
  useEffect(()=>{
    if(!access?.allowed || !actorId)return;
    const watcher=watchNotificationRefresh(async current=>{
      try{const result=await reportsRequest<ReportAccess & {total:number}>(`/summary?${scope}`);if(current()){setTotal(result.total);setAccess(result);if(!result.allowed){setOpen(false);setSelected(null);setItems([]);}}}
      catch(e){if(current())setError((e as Error).message);}
    },[REPORT_EVENT]);
    return watcher.stop;
  },[access?.allowed,actorId,reload,scope]);
  useEffect(()=>{
    if(!open || !access?.allowed)return;
    const controller=new AbortController();let disposed=false;setLoading(true);setError('');
    reportsRequest<{items:OperatorReport[];total:number;hasMore:boolean}>(`?${scope}&status=${orderId?'all':history?'history':'new'}&page=${page}`,undefined,controller.signal).then(result=>{
      if(disposed)return;setItems(old=>page===1?result.items:[...old,...result.items.filter(item=>!old.some(existing=>existing.id===item.id))]);setHasMore(result.hasMore);if(orderId||!history)setTotal(result.total);
    }).catch(e=>{if(!disposed)setError(e.message);}).finally(()=>{if(!disposed)setLoading(false);});
    return()=>{disposed=true;controller.abort();};
  },[open,history,page,access?.allowed,reload,scope,orderId]);
  useEffect(()=>{const modal=dialog.current;if(open&&!modal?.open)modal?.showModal();if(!open&&modal?.open)modal.close();},[open,access?.allowed]);
  const review=async(status:'resolved'|'not_needed')=>{
    if(!selected||busy)return;setBusy(true);setError('');const actor=actorId;
    try{
      await reportsRequest('/review',{id:selected.id,status,revision:selected.revision});
      if(identity.current!==actor)return;
      if(!orderId){setItems(old=>old.filter(item=>item.id!==selected.id));setTotal(old=>Math.max(0,old-1));}setSelected(null);setPage(1);window.dispatchEvent(new Event(REPORT_EVENT));setReload(n=>n+1);
    }catch(e){if(identity.current===actor)setError((e as Error).message);}finally{if(identity.current===actor)setBusy(false);}
  };
  const control='inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold disabled:opacity-50';
  if(!actorId)return null;
  if(!access?.allowed)return error?<button type="button" title={error} className={control+' text-amber-800'} onClick={()=>setAccessReload(n=>n+1)}>Semnalări · Reîncearcă</button>:null;
  return <>
    <button type="button" onClick={()=>{setOpen(true);setHistory(false);setPage(1);setSelected(null);}} className={control+` shrink-0 ${total&&!orderId?'border-red-300 bg-red-50 text-red-700':'text-slate-700 hover:bg-slate-50'}`} title={error || 'Semnalări și mențiuni de la colegi'}><MessageSquareWarning size={14}/> {orderId?'Istoric semnalări':'Semnalări'} <b>{total}</b>{error?' !':''}</button>
    <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else setOpen(false);}} onClose={()=>setOpen(false)} onKeyDown={e=>e.stopPropagation()} className="m-auto max-h-[92dvh] w-[min(56rem,96vw)] rounded-xl border p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/50">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-white px-4 py-3"><h2 className="font-bold">{orderId?'Istoricul semnalărilor comenzii':'Semnalări și mențiuni'}</h2><button disabled={busy} className={control} aria-label="Închide semnalările" onClick={()=>setOpen(false)}><X size={16}/></button></header>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">{orderId?<span className="text-xs text-slate-500">Toate semnalările: active, rezolvate și marcate „Nu este necesară”.</span>:<><button className={control+(!history?' border-indigo-400 text-indigo-700':'')} disabled={busy} onClick={()=>{setHistory(false);setPage(1);setSelected(null);}}>Active · {total}</button><button className={control+(history?' border-indigo-400 text-indigo-700':'')} disabled={busy} onClick={()=>{setHistory(true);setPage(1);setSelected(null);}}>Istoric</button></>}<button disabled={busy} className={control} onClick={()=>{setPage(1);setReload(n=>n+1);}}><RefreshCw size={13}/> Reîncarcă</button></div>
        {error&&<p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {selected?<article className="space-y-4 rounded-lg border p-4">
          <button className={control} disabled={busy} onClick={()=>setSelected(null)}>← Înapoi la listă</button>
          <div><h3 className="font-bold">{selected.data.work.number?`#${selected.data.work.number} · `:''}{selected.data.work.client}</h3><p>{selected.data.work.title}</p><p className="text-sm text-indigo-700">{selected.data.work.departments.join(' · ')}</p><p className="mt-1 text-xs text-slate-500">{selected.data.author} · {new Date(selected.submitted).toLocaleString('ro-RO')}</p></div>
          <p className="whitespace-pre-wrap break-words text-sm">{selected.data.text}</p><OperatorReportImages key={selected.id} report={selected}/>
          {selected.status==='new'?<div className="flex flex-wrap gap-2"><button disabled={busy} className={control+' border-emerald-500 text-emerald-800'} onClick={()=>void review('resolved')}>{busy?'Se salvează…':'Rezolvată'}</button><button disabled={busy} className={control} onClick={()=>void review('not_needed')}>Nu este necesară</button></div>:<p className="text-sm text-emerald-800">{selected.status==='resolved'?'Rezolvată':'Nu este necesară'} · {selected.data.reviewerName} · {selected.data.reviewedAt?new Date(selected.data.reviewedAt).toLocaleString('ro-RO'):''}</p>}
        </article>:<>
          {!loading&&!items.length&&<p className="py-8 text-center text-sm text-slate-500">{orderId?'Nu există semnalări pentru această comandă.':history?'Nu există semnalări verificate.':'Nu există semnalări active.'}</p>}
          {Array.from(new Set(items.map(item=>item.target))).map(target=>{const group=items.filter(item=>item.target===target),work=group[0].data.work;return <section key={target} className="overflow-hidden rounded-lg border"><h3 className="bg-slate-100 px-3 py-2 text-sm font-bold">{work.number?`#${work.number} · `:''}{work.client} · {work.title}</h3>{group.map(item=><button key={item.id} className="block w-full border-t bg-white p-3 text-left hover:bg-indigo-50" onClick={()=>setSelected(item)}><p className="line-clamp-2 whitespace-pre-wrap text-sm">{item.data.text}</p><p className="mt-1 text-xs text-slate-500">{item.data.author} · {new Date(item.submitted).toLocaleString('ro-RO')} · {item.images.length} fotografii{item.status!=='new'?` · ${item.status==='resolved'?'Rezolvată':'Nu este necesară'}`:''}</p></button>)}</section>;})}
          {loading&&<p>Se încarcă…</p>}{hasMore&&!loading&&<button className={control} onClick={()=>setPage(n=>n+1)}>Mai multe</button>}
        </>}
        <Link href="/semnaleaza" className="inline-block text-xs text-red-700 underline">Trimite o semnalare</Link>
      </div>
    </dialog>
  </>;
}
