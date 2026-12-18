"use client";
import {useEffect,useState} from 'react';
import {stockReservationsRequest} from '@/hooks/useStockReservations';
import {reservationCoverage,stockSourceSignature,displayStockQuantity as number,stockQuantity,type StockReservationMaterialView} from '@/lib/stockReservations';
import {procurementQuantity,type ProcurementRow,type ReceiptStockTarget,type ReceiptStockSelection} from '@/lib/procurementReceipts';
type MaterialOption={id:string;nume:string;unitate_masura:string};
export default function ReceiptStockDestination({row,quantity,target,locked,disabled,onChange}:{row:ProcurementRow;quantity:number;target?:ReceiptStockTarget;locked:boolean;disabled:boolean;onChange:(selection:ReceiptStockSelection|null)=>void}){
  const [query,setQuery]=useState(row.nume),[options,setOptions]=useState<MaterialOption[]>([]),[materialId,setMaterialId]=useState(target?.materialId||''),[formatId,setFormatId]=useState<string|null>(target?.formatId??null),[view,setView]=useState<StockReservationMaterialView|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const loading=!!materialId&&!view&&!error;
  useEffect(()=>{if(materialId)return;let alive=true;const controller=new AbortController();const timer=window.setTimeout(()=>{stockReservationsRequest<MaterialOption[]>({mode:'catalog',q:query},undefined,controller.signal).then(next=>{if(alive){setOptions(next);setError('');}}).catch(e=>{if(alive)setError(e.message);});},200);return()=>{alive=false;clearTimeout(timer);controller.abort();};},[query,materialId,reload]);
  useEffect(()=>{if(!materialId)return;let alive=true;const controller=new AbortController();stockReservationsRequest<StockReservationMaterialView>({mode:'material',id:materialId},undefined,controller.signal).then(next=>{if(!alive)return;setView(next);setFormatId(previous=>{
    if(previous!==null&&next.material.sources.some(source=>source.id===previous))return previous;
    return next.material.sources.find(source=>{try{return reservationCoverage(row,next.material,source)>0;}catch{return false;}})?.id??null;
  });}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;controller.abort();};},[materialId,row,reload]);
  const source=view?.material.sources.find(source=>source.id===formatId);let factor=0,conversionError='';
  if(view&&source){try{factor=reservationCoverage(row,view.material,source);}catch(e){conversionError=(e as Error).message;}}
  const sourceQuantity=factor>0&&Number.isFinite(quantity)?stockQuantity(quantity/factor):0;
  if(factor>0&&quantity>0&&(sourceQuantity<=0||procurementQuantity(sourceQuantity*factor)!==quantity))conversionError='Cantitatea nu se convertește exact. Verifică unitatea și factorul.';
  if(formatId&&quantity>0&&!Number.isInteger(sourceQuantity))conversionError='Cantitatea ar crea fracțiuni de formate. Alege vrac sau corectează cantitatea recepționată conform formatelor primite.';
  const signature=view&&source&&factor>0?stockSourceSignature(view.material,source):'';
  if(locked&&target&&signature&&target.sourceSignature!==signature)conversionError='Destinația transferurilor existente a fost modificată. Verifică unitatea și factorul în magazie înainte de a continua.';
  const ready=!!signature&&!conversionError&&quantity>0;
  useEffect(()=>{onChange(ready&&signature&&materialId&&formatId!==null?{materialId,formatId,sourceSignature:signature}:null);},[ready,signature,materialId,formatId,onChange]);
  return <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-2" aria-label="Destinație recepție în magazie">
    {!materialId?<><label className="block">Material din magazie<input aria-label="Caută material destinație" disabled={disabled} value={query} onChange={event=>setQuery(event.target.value)} className="mt-1 w-full rounded border bg-white px-2 py-1.5"/></label><ul className="max-h-28 overflow-y-auto rounded border bg-white">{options.map(material=><li key={material.id}><button type="button" disabled={disabled} onClick={()=>{setView(null);setError('');setFormatId(null);setMaterialId(material.id);}} className="w-full px-2 py-1.5 text-left hover:bg-indigo-50">{material.nume} · {material.unitate_masura}</button></li>)}</ul>{!options.length&&!error&&<p className="text-slate-500">Caută materialul real din magazie.</p>}</>:<div className="flex justify-between gap-2"><b>{view?.material.nume||target?.materialName||'Material selectat'}</b>{!locked&&<button type="button" disabled={disabled} onClick={()=>{setMaterialId('');setView(null);setFormatId(null);}} className="text-indigo-700 underline">Schimbă materialul</button>}</div>}
    {loading&&<p role="status">Se verifică destinația…</p>}{error&&<p role="alert" className="text-amber-800">{error} <button type="button" disabled={disabled} onClick={()=>{setView(null);setError('');setReload(n=>n+1);}} className="underline">Reîncearcă</button></p>}
    {view&&<><label className="block">Destinație fizică<select aria-label="Destinație stoc recepție" value={formatId??'__none'} disabled={disabled||locked} onChange={event=>setFormatId(event.target.value)} className="mt-1 w-full rounded border bg-white px-2 py-1.5"><option value="__none" disabled>Alege destinația</option>{view.material.sources.map(source=><option key={source.id} value={source.id} disabled={!source.valid}>{source.label} · fizic {number(source.physical)}</option>)}</select></label>{quantity>0&&factor>0&&<p className="font-medium text-indigo-800">Va intra în magazie: {number(sourceQuantity)} în {source?.label} · echivalent {number(quantity)} {row.format}</p>}{locked&&<p className="text-slate-500">Destinația este legată de transferurile deja înregistrate. Retrage-le înainte de a schimba asocierea.</p>}</>}
    {conversionError&&<p role="alert" className="text-amber-800">{conversionError}</p>}
  </div>;
}
