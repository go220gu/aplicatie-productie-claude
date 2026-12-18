"use client";
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { PROCUREMENT_RECEIPTS_EVENT, type ProcurementReceiptView } from '@/lib/procurementReceipts';
export async function requestProcurementReceipts(orderId:string,body?:unknown,rowId?:string,page=1,signal?:AbortSignal):Promise<ProcurementReceiptView>{
  const query=rowId?`?${new URLSearchParams({rowId,page:String(page)})}`:'';
  const response=await fetch(`/api/procurement-receipts/${orderId}${query}`,{method:body?'POST':'GET',cache:'no-store',signal:signal||AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${pb.authStore.token}`,...body?{'Content-Type':'application/json'}:{}},...body?{body:JSON.stringify(body)}:{}});
  const value=await response.json();if(!response.ok)throw Object.assign(Error(value.error||'Recepțiile nu au putut fi salvate.'),{status:response.status});return value;
}
export function useProcurementReceipts(orderId?:string){
  const featureEnabled=useAppFeature('procurementReceipts');
  const [view,setView]=useState<ProcurementReceiptView|null>(null),[error,setError]=useState('');
  const refreshRef=useRef<()=>void>(()=>{});
  useEffect(()=>{
    setView(null);setError('');if(!featureEnabled||!orderId||!/^[a-z0-9]{15}$/.test(orderId))return;
    let alive=true,version=0;const controller=new AbortController();
    const load=async()=>{const current=++version;try{const next=await requestProcurementReceipts(orderId,undefined,undefined,1,controller.signal);if(alive&&current===version){setView(next);setError('');}}catch(e){if(alive&&current===version)setError(e instanceof Error?e.message:'Recepțiile nu au putut fi încărcate.');}};
    const changed=()=>{if(document.visibilityState==='visible')void load();};refreshRef.current=changed;changed();
    const storage=(event:StorageEvent)=>{if(event.key===PROCUREMENT_RECEIPTS_EVENT)changed();};
    window.addEventListener('focus',changed);window.addEventListener(PROCUREMENT_RECEIPTS_EVENT,changed);window.addEventListener('storage',storage);
    const interval=window.setInterval(changed,15000);
    return()=>{alive=false;controller.abort();refreshRef.current=()=>{};window.clearInterval(interval);window.removeEventListener('focus',changed);window.removeEventListener(PROCUREMENT_RECEIPTS_EVENT,changed);window.removeEventListener('storage',storage);};
  },[orderId,featureEnabled]);
  const refresh=useCallback(()=>refreshRef.current(),[]);
  return {view:featureEnabled?view:null,error:featureEnabled?error:'',refresh};
}
