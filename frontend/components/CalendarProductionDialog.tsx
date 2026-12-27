"use client";
import { MaterialAvailabilityPanel } from '@/components/MaterialAvailability';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import pb from '@/lib/pocketbase';
import ProductionConfirmations from '@/components/ProductionConfirmations';
import { ProductionRevisionHistory } from '@/components/ProductionRevisionCenter';
import OpenExplorerButton from '@/components/OpenExplorerButton';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { productionTaskId } from '@/lib/productionTaskTargets';

type Order = { id: string; titlu?: string; client?: string; ibee_id?: string; numar?: string; manual_path?: string; path_nas_print?: string; descriere?: string; linkedOrderId?: string };
export default function CalendarProductionDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [order,setOrder] = useState<Order | null>(null), [error,setError] = useState(''), [reload,setReload] = useState(0);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  useEffect(() => {
    let alive=true, version=0;
    const load=async()=>{const current=++version;try{
      let record: Order;
      if(productionTaskId(orderId)) {
        const response=await fetch(`/api/production-revisions/target/${encodeURIComponent(orderId)}`,{cache:'no-store',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${pb.authStore.token}`}});
        if(!response.ok)throw Error('Task indisponibil'); record=await response.json();
      } else record=await pb.collection('comenzi').getOne<Order>(orderId,{fields:'id,titlu,client,ibee_id,numar,manual_path,path_nas_print,descriere',requestKey:null});
      if(alive&&current===version){setOrder(record);setError('');}
    }catch{if(alive&&current===version){setOrder(null);setError('Lucrarea nu a putut fi încărcată. Reîncearcă.');}}};
    void load();const subscriptions=(productionTaskId(orderId)?['comenzi','calendar_entries']:['comenzi']).map(collection=>pb.collection(collection).subscribe(productionTaskId(orderId)?'*':orderId,()=>void load()).catch(()=>null));const focused=()=>void load();window.addEventListener('focus',focused);
    return()=>{alive=false;subscriptions.forEach(subscription=>{void subscription.then(stop=>stop?.());});window.removeEventListener('focus',focused);};
  },[orderId,reload]);
  const productionPath = (order?.manual_path || '').trim(), printPath = (order?.path_nas_print || '').trim();
  return <dialog ref={dialog} aria-label="Pregătire și modificări" className="m-auto max-h-[88dvh] w-[calc(100%_-_1rem)] max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/35" onCancel={event=>{event.preventDefault();onClose();}}>
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white p-3"><div><h2 className="text-sm font-semibold">Pregătire și modificări</h2>{order&&<p className="mt-1 text-xs text-slate-600">{order.ibee_id?`#${order.ibee_id} · `:''}{order.client} · {order.titlu}</p>}</div><button type="button" onClick={onClose} className="shrink-0 rounded border px-2 py-1 text-xs">Închide</button></div>
    <div className="space-y-3 p-3">
      {error&&<p role="alert" className="rounded bg-amber-50 p-2 text-xs text-amber-800">{error} <button type="button" onClick={()=>setReload(n=>n+1)} className="underline">Reîncearcă</button></p>}
      {!order&&!error&&<p role="status" className="text-xs text-slate-500">Se încarcă pregătirea…</p>}
      {order&&<><div className="space-y-1.5 rounded-lg bg-slate-50 p-2 text-xs"><p className="break-all">Prelucrare: {productionPath||'Cale necompletată'} {productionPath&&<OpenExplorerButton value={productionPath}/>}</p><p className="break-all">Print: {printPath||'Cale necompletată'} {printPath&&<OpenExplorerButton value={printPath}/>}</p>{order.descriere&&<details><summary className="cursor-pointer text-slate-600">Detalii tehnice</summary><p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap break-words">{order.descriere}</p></details>}</div>{productionTaskId(orderId)&&<p className="text-[11px] text-slate-500">Materialele se verifică pe baza detaliilor taskului; acesta nu are un consum structurat.</p>}<ProductionConfirmations orderId={orderId} active draft={false} locale="ro" refreshKey={reload}/><MaterialAvailabilityPanel orderId={orderId} refreshKey={reload}/><ProductionRevisionHistory orderId={orderId} active/><p className="text-[11px] text-slate-500">Confirmările se aplică informațiilor salvate ale lucrării. Confirmarea primirii unei modificări rămâne separată de verificarea tehnică.</p><Link href={productionTaskId(orderId)?(order.linkedOrderId?`/comenzi/${order.linkedOrderId}`:`/operator`):`/comenzi/${orderId}`} onClick={event=>{if(!allowAppNavigation())event.preventDefault();}} className="inline-block text-xs font-semibold text-indigo-700 hover:underline">{productionTaskId(orderId)&&!order.linkedOrderId?'Deschide modul operator →':'Deschide fișa completă →'}</Link></>}
    </div>
  </dialog>;
}
