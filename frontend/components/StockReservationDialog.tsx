"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import {stockReservationsRequest,signalStockReservations} from '@/hooks/useStockReservations';
import {procurementRowSignature,type ProcurementRow} from '@/lib/procurementReceipts';
import {displayStockQuantity as number,stockSourceSignature,reservationCoverage,reservedForRow,stockQuantity,type StockReservationOrderView,type StockReservationMaterialView,type StockReservationEvent} from '@/lib/stockReservations';

export function ReservationHistory({events}:{events:StockReservationEvent[]}){
  return <section><h3 className="mb-1 font-semibold">Istoric rezervări</h3>{!events.length?<p className="text-slate-500">Nu există operațiuni înregistrate.</p>:<ul className="divide-y rounded-lg border border-slate-200">{events.map(event=><li key={event.id} className="p-2"><p className="font-medium">{event.delta>0?'Rezervat +':'Eliberat '}{number(Math.abs(event.delta))} · {event.sourceName} · rămas rezervat {number(event.quantity)}</p><p className="mt-0.5 text-[12px] text-slate-500">{event.actorName} · {new Date(event.at).toLocaleString('ro-RO')}</p>{event.reason&&<p className="mt-1 whitespace-pre-wrap break-words">{event.reason}</p>}</li>)}</ul>}</section>;
}

type CatalogItem={id:string;nume:string;unitate_masura:string};
function StockReservationDialogContent({orderId,row,onClose}:{orderId:string;row:ProcurementRow;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),operation=useRef({signature:'',id:''});
  const [view,setView]=useState<StockReservationOrderView|null>(null),[stock,setStock]=useState<StockReservationMaterialView|null>(null),[catalog,setCatalog]=useState<CatalogItem[]>([]);
  const [query,setQuery]=useState(row.nume),[materialId,setMaterialId]=useState(''),[sourceId,setSourceId]=useState<string|null>(null),[quantity,setQuantity]=useState(''),[reason,setReason]=useState(''),[mode,setMode]=useState<'reserve'|'release'>('reserve');
  const [loading,setLoading]=useState(true),[stockLoading,setStockLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[catalogError,setCatalogError]=useState(''),[message,setMessage]=useState(''),[reload,setReload]=useState(0),[page,setPage]=useState(1);
  const dirty=()=>quantity.trim()!==''||reason.trim()!=='';useUnsavedChanges(()=>busy||dirty());
  const close=()=>{if(!busy&&(!dirty()||window.confirm('Renunți la rezervarea neînregistrată?')))onClose();};
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  useEffect(()=>{let alive=true;const controller=new AbortController();setLoading(true);setError('');
    stockReservationsRequest<StockReservationOrderView>({mode:'order',id:orderId,rowId:row.id,page:String(page)},undefined,controller.signal).then(next=>{if(!alive)return;setView(next);const allocation=next.states[row.id];if(allocation?.quantity){setMaterialId(allocation.materialId);setSourceId(allocation.formatId);}}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;controller.abort();};
  },[orderId,row,page,reload]);
  useEffect(()=>{if(materialId)return;let alive=true;const controller=new AbortController();setCatalogError('');const timer=window.setTimeout(()=>{
    stockReservationsRequest<CatalogItem[]>({mode:'catalog',q:query},undefined,controller.signal).then(items=>{if(alive)setCatalog(items);}).catch(e=>{if(alive)setCatalogError(e.message);});
  },200);return()=>{alive=false;clearTimeout(timer);controller.abort();};},[query,materialId]);
  useEffect(()=>{setStock(null);if(!materialId)return;let alive=true;const controller=new AbortController();setStockLoading(true);
    stockReservationsRequest<StockReservationMaterialView>({mode:'material',id:materialId},undefined,controller.signal).then(next=>{if(!alive)return;setStock(next);setSourceId(previous=>{
      if(previous!==null&&next.material.sources.some(source=>source.id===previous))return previous;
      const candidates=next.material.sources.filter(source=>{try{return reservationCoverage(row,next.material,source)>0;}catch{return false;}});
      return candidates.find(source=>source.available>0)?.id??candidates[0]?.id??null;
    });}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setStockLoading(false);});return()=>{alive=false;controller.abort();};
  },[materialId,row,reload]);
  const allocation=view?.states[row.id],source=stock?.material.sources.find(source=>source.id===sourceId),covered=reservedForRow(allocation),missing=stockQuantity(Math.max(0,Number(row.cantitate)-covered));
  let coverage=0,coverageError='';if(stock&&source){try{coverage=reservationCoverage(row,stock.material,source);}catch(e){coverageError=(e as Error).message;}}
  const entered=Number(quantity.replace(',','.'));
  const save=async()=>{
    if(busy||loading||!view?.canEdit)return;
    if(!quantity.trim()||!Number.isFinite(entered)||entered<=0){setError('Introdu o cantitate pozitivă în unitatea sursei alese.');return;}
    if(mode==='reserve'&&(!source||!stock||!coverage||allocation?.outdated||stock.material.reservationsOutdated)){setError(coverageError||'Verifică materialul, sursa și rezervarea existentă.');return;}
    const body=mode==='release'?{action:'release',allocationId:allocation?.id,quantity:entered,revision:allocation?.revision||0,reason:reason.trim()}:{action:'reserve',orderId,rowId:row.id,rowSignature:procurementRowSignature(row),sourceSignature:stock&&source?stockSourceSignature(stock.material,source):'',materialId,formatId:sourceId,quantity:entered,revision:allocation?.revision||0,reason:reason.trim()};
    const signature=JSON.stringify(body);if(operation.current.signature!==signature)operation.current={signature,id:crypto.randomUUID().replaceAll('-','').slice(0,15)};
    setBusy(true);setError('');setMessage('');
    try{await stockReservationsRequest({}, {...body,operationId:operation.current.id});setQuantity('');setReason('');if(mode==='release'&&allocation&&entered>=allocation.quantity)setMode('reserve');setMessage(mode==='release'?'Cantitatea a fost eliberată.':'Cantitatea a fost rezervată.');setLoading(true);setPage(1);setReload(n=>n+1);signalStockReservations();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  const changePage=(next:number)=>{if(!dirty()||window.confirm('Renunți la valorile neînregistrate?')){setQuantity('');setReason('');setPage(next);}};
  return createPortal(<dialog ref={dialog} aria-label="Rezervare din stoc" onCancel={event=>{event.preventDefault();close();}} className="m-auto max-h-[88dvh] w-[calc(100%_-_1rem)] max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/35">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white p-3"><div><h2 className="text-sm font-semibold">Rezervare din stoc</h2><p className="mt-1 break-words text-xs text-slate-600">{row.nume} · {row.format||'Format necompletat'}</p></div><button type="button" disabled={busy} onClick={close} className="rounded border px-2 py-1 text-xs disabled:opacity-40">Închide</button></div>
    <div className="space-y-3 p-3 text-xs">
      {loading&&<p role="status">Se încarcă rezervările…</p>}
      {error&&<p role="alert" className="rounded bg-amber-50 p-2 text-amber-900">{error} <button type="button" disabled={busy} onClick={()=>setReload(n=>n+1)} className="underline">Reîncarcă disponibilul</button></p>}
      {message&&<p role="status" className="rounded bg-emerald-50 p-2 text-emerald-800">{message}</p>}
      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2"><p>Necesar<strong className="block text-sm">{number(Number(row.cantitate)||0)} {row.format}</strong></p><p>Acoperit din rezervare<strong className="block text-sm text-indigo-700">{allocation?.outdated?'De verificat':number(covered)}</strong></p><p>Necesar neacoperit<strong className="block text-sm text-amber-700">{number(missing)}</strong></p></div>
      {allocation&&allocation.quantity>0&&<div className="rounded-lg border border-indigo-100 bg-indigo-50 p-2"><p className="font-semibold">{allocation.materialName} · {allocation.sourceName}</p><p>Rezervat: {number(allocation.quantity)} în sursă · echivalent {number(allocation.quantity*allocation.coverageFactor)} {allocation.rowUnit}</p>{allocation.outdated&&<p className="mt-1 text-amber-800">Materialul, formatul sau unitatea au fost schimbate. Eliberează rezervarea veche înainte de a face o asociere nouă.</p>}</div>}
      {view&&<>
        {!materialId?<div className="space-y-1"><label className="block font-medium">Material din magazie<input aria-label="Caută material pentru rezervare" value={query} onChange={event=>setQuery(event.target.value)} className="mt-1 w-full rounded border px-2 py-1.5" placeholder="Caută material…"/></label>{catalogError&&<p className="text-amber-700">{catalogError}</p>}<ul className="max-h-36 overflow-y-auto rounded border border-slate-200">{catalog.map(material=><li key={material.id}><button type="button" className="w-full px-2 py-1.5 text-left hover:bg-indigo-50" onClick={()=>{setSourceId(null);setMaterialId(material.id);setError('');}}>{material.nume} · {material.unitate_masura}</button></li>)}</ul>{!catalog.length&&!catalogError&&<p className="text-slate-500">Nu sunt materiale potrivite. Modifică textul căutării.</p>}</div>:<div className="flex items-center justify-between gap-2"><p className="font-semibold">{stock?.material.nume||allocation?.materialName||'Material selectat'}</p>{!allocation?.quantity&&<button type="button" disabled={busy} onClick={()=>{setMaterialId('');setSourceId(null);}} className="text-indigo-700 underline">Schimbă materialul</button>}</div>}
        {stockLoading&&<p role="status">Se verifică disponibilul…</p>}
        {stock?.material.reservationsOutdated&&<p role="alert" className="rounded bg-amber-50 p-2 text-amber-900">Există alocări cu unități sau formate schimbate. Revizuiește și eliberează alocările vechi din magazie înainte de o rezervare nouă.</p>}
        {stock&&<div className="space-y-2 rounded-lg border border-slate-200 p-2"><label className="block font-medium">Sursă de stoc<select aria-label="Sursă rezervare" disabled={busy||!!allocation?.quantity} value={sourceId??'__none'} onChange={event=>setSourceId(event.target.value)} className="mt-1 w-full rounded border bg-white px-2 py-1.5"><option value="__none" disabled>Alege sursa</option>{stock.material.sources.map(source=><option key={source.id} value={source.id} disabled={!source.valid}>{source.label} · disponibil {number(source.available)}{!source.valid?' · necesită verificare':''}</option>)}</select></label>{source&&<p className={source.available<0?'text-red-700':'text-slate-600'}>Fizic {number(source.physical)} · Rezervat {number(source.reserved)} · Disponibil {number(source.available)} în sursa selectată</p>}{coverageError&&<p className="text-amber-800">{coverageError}</p>}{coverage>0&&source&&<p className="text-slate-500">1 din sursa aleasă acoperă {number(coverage)} {row.format}. {coverage!==1?'Echivalentul cantitativ se bazează pe factorul salvat; verifică încadrarea fizică a reperelor.':''}</p>}</div>}
        {view.canEdit&&<form onSubmit={event=>{event.preventDefault();void save();}} className="space-y-2 rounded-lg border border-slate-200 p-2.5"><div className="flex gap-3"><label className="flex gap-1"><input type="radio" checked={mode==='reserve'} onChange={()=>setMode('reserve')} disabled={busy}/> Rezervă</label><label className="flex gap-1"><input type="radio" checked={mode==='release'} onChange={()=>setMode('release')} disabled={busy||!allocation?.quantity}/> Eliberează</label></div><label className="block">Cantitate în sursa de stoc<input aria-label="Cantitate rezervare" type="number" min="0.001" step="0.001" required disabled={busy} value={quantity} onChange={event=>setQuantity(event.target.value)} className="mt-1 w-full rounded border px-2 py-1.5"/></label>{mode==='reserve'&&entered>0&&coverage>0&&<p className="text-slate-600">Acoperă încă {number(entered*coverage)} {row.format}{covered+entered*coverage>Number(row.cantitate)?` · peste necesar: ${number(covered+entered*coverage-Number(row.cantitate))}`:''}</p>}<label className="block">Observații (opțional)<input aria-label="Observații rezervare" maxLength={200} disabled={busy} value={reason} onChange={event=>setReason(event.target.value)} className="mt-1 w-full rounded border px-2 py-1.5"/></label><button type="submit" disabled={busy||loading||mode==='reserve'&&(stockLoading||!source||!coverage||!!allocation?.outdated||!!stock?.material.reservationsOutdated)} className="rounded bg-indigo-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">{busy?'Se salvează…':mode==='release'?'Eliberează cantitatea':'Rezervă cantitatea'}</button></form>}
        <p className="text-slate-500">Rezervarea păstrează stocul fizic și alocă disponibilul acestei comenzi. Recepțiile și rezervările sunt evidențe separate.</p>
        <ReservationHistory events={view.history||[]}/>{(view.pages||0)>1&&<div className="flex items-center justify-between"><button type="button" disabled={busy||page<=1} onClick={()=>changePage(page-1)} className="rounded border px-2 py-1 disabled:opacity-30">Anterior</button><span>{page}/{view.pages}</span><button type="button" disabled={busy||page>=(view.pages||1)} onClick={()=>changePage(page+1)} className="rounded border px-2 py-1 disabled:opacity-30">Următor</button></div>}
      </>}
    </div>
  </dialog>,document.body);
}

export default function StockReservationDialog(props: ComponentProps<typeof StockReservationDialogContent>) {
  return <FeatureGate id="stockReservations"><StockReservationDialogContent {...props} /></FeatureGate>;
}
