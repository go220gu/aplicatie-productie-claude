"use client";
import { useAppFeature } from '@/context/AppFeaturesProvider';
import {useCallback,useEffect,useRef,useState} from 'react';
import { useAuth } from '@/context/AuthProvider';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { PROCUREMENT_RECEIPTS_EVENT } from '@/lib/procurementReceipts';
import pb from '@/lib/pocketbase';
import {STOCK_RESERVATIONS_EVENT,type StockReservationOrderView} from '@/lib/stockReservations';
export async function stockReservationsRequest<T>(query:Record<string,string>={},body?:unknown,signal?:AbortSignal):Promise<T>{
  return withRequestTimeout(20000,signal,async requestSignal=>{
    const response=await fetch(`/api/stock-reservations?${new URLSearchParams(query)}`,{method:body?'POST':'GET',cache:'no-store',signal:requestSignal,headers:{Authorization:`Bearer ${pb.authStore.token}`,...body?{'Content-Type':'application/json'}:{}},...body?{body:JSON.stringify(body)}:{}});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Rezervarea nu a putut fi salvată.');return data;
  });
}
export function signalStockReservations(){window.dispatchEvent(new Event(STOCK_RESERVATIONS_EVENT));try{localStorage.setItem(STOCK_RESERVATIONS_EVENT,crypto.randomUUID());}catch{/* Focus refresh and polling remain available. */}}
export function useStockReservations(orderId?:string){
  const featureEnabled=useAppFeature('stockReservations');
  const {user}=useAuth(),actor=String(user?.id||'');
  const [result,setResult]=useState<{owner:string;orderId?:string;view:StockReservationOrderView|null;error:string}>({owner:'',view:null,error:''});
  const refreshRef=useRef<()=>void>(()=>{});
  useEffect(()=>{
    if(!featureEnabled||!actor||!orderId||!/^[a-z0-9]{15}$/.test(orderId))return;
    const controller=new AbortController();
    const work=createCalendarRefresh({targets:[orderId],isVisible:()=>document.visibilityState==='visible'&&navigator.onLine,read:async(_,isCurrent)=>{
      try{const next=await stockReservationsRequest<StockReservationOrderView>({mode:'order',id:orderId},undefined,controller.signal);if(isCurrent())setResult(old=>old.owner===actor&&old.orderId===orderId&&!old.error&&JSON.stringify(old.view)===JSON.stringify(next)?old:{owner:actor,orderId,view:next,error:''});}
      catch(error){if(isCurrent())setResult(old=>({owner:actor,orderId,view:old.owner===actor&&old.orderId===orderId?old.view:null,error:error instanceof Error?error.message:'Rezervările nu au putut fi verificate.'}));}
    }});
    const stop=watchCalendarRecords(work.invalidate,{collections:['comenzi'],events:[STOCK_RESERVATIONS_EVENT,PROCUREMENT_RECEIPTS_EVENT],targets:()=>[orderId]});
    refreshRef.current=work.invalidate;work.invalidate();
    return()=>{work.stop();controller.abort();stop();refreshRef.current=()=>{};};
  },[orderId,featureEnabled,actor]);
  const current=featureEnabled&&result.owner===actor&&result.orderId===orderId;
  return {view:current?result.view:null,error:current?result.error:'',refresh:useCallback(()=>refreshRef.current(),[])};
}
