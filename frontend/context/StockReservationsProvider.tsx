"use client";
import { useAppFeature } from '@/context/AppFeaturesProvider';
import {createContext,lazy,Suspense,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { watchCalendarRecords } from '@/lib/watchCalendarRecords';
import { mapBatches, mergeViewBatch } from '@/lib/refreshWork';
import {useAuth} from '@/context/AuthProvider';
import {stockReservationsRequest} from '@/hooks/useStockReservations';
import {STOCK_RESERVATIONS_EVENT,type StockMaterial} from '@/lib/stockReservations';
import { PROCUREMENT_RECEIPTS_EVENT } from '@/lib/procurementReceipts';
const MaterialReservationsDialog=lazy(()=>import('@/components/MaterialReservationsDialog'));
type Context={register:(id:string)=>()=>void;materials:Record<string,StockMaterial>;error:string;open:(id:string)=>void;refresh:()=>void};
const StockContext=createContext<Context|null>(null);
export function useWarehouseReservations(id:string){const context=useContext(StockContext),register=context?.register;useEffect(()=>{if(register)return register(id);},[id,register]);return context;}
export default function StockReservationsProvider({children}:{children:ReactNode}){
  const featureEnabled = useAppFeature('stockReservations');
  const {user}=useAuth(),userId=user?.id||'',refs=useRef(new Map<string,number>()),refreshRef=useRef<()=>void>(()=>{});
  const [visible,setVisible]=useState<string[]>([]),[selection,setSelection]=useState({owner:'',id:''});
  const [result,setResult]=useState<{owner:string;materials:Record<string,StockMaterial>;error:string}>({owner:'',materials:{},error:''});
  const selected=selection.owner===userId?selection.id:'';
  useEffect(()=>{setSelection({owner:userId,id:''});},[userId]);
  const register=useCallback((id:string)=>{if(!/^[a-z0-9]{15}$/.test(id))return()=>{};const count=refs.current.get(id)||0;refs.current.set(id,count+1);if(!count)setVisible(ids=>[...ids,id]);return()=>{const next=(refs.current.get(id)||1)-1;if(next)refs.current.set(id,next);else{refs.current.delete(id);setVisible(ids=>ids.filter(value=>value!==id));}};},[]);
  const scope=[...new Set([...visible,selected].filter(Boolean))].sort().join('|');
  useEffect(()=>{
    const ids=scope?scope.split('|'):[];
    setResult(old=>{
      const materials=mergeViewBatch(old.owner===userId?old.materials:{},[],{},ids);
      return old.owner===userId&&materials===old.materials?old:{owner:userId,materials,error:''};
    });
    if(!featureEnabled||!scope||!userId)return;
    const controller=new AbortController();
    const work=createCalendarRefresh({targets:ids,isVisible:()=>document.visibilityState==='visible'&&navigator.onLine,read:async(dirty,isCurrent)=>{
      try{
        const values=await mapBatches(dirty,50,materialIds=>stockReservationsRequest<StockMaterial[]>({}, {action:'warehouse',materialIds},controller.signal));
        if(isCurrent())setResult(old=>{
          const materials=mergeViewBatch(old.owner===userId?old.materials:{},dirty,Object.fromEntries(values.map(material=>[material.id,material])),ids);
          return old.owner===userId&&materials===old.materials&&!old.error?old:{owner:userId,materials,error:''};
        });
      }catch(error){if(isCurrent())setResult(old=>{
        const message=error instanceof Error?error.message:'Rezervările nu au putut fi verificate.';
        return old.owner===userId&&old.error===message?old:{owner:userId,materials:old.owner===userId?old.materials:{},error:message};
      });}
    }});
    const stop=watchCalendarRecords(work.invalidate,{collections:['materiale','formate'],events:[STOCK_RESERVATIONS_EVENT,PROCUREMENT_RECEIPTS_EVENT]});
    refreshRef.current=work.invalidate;work.invalidate();
    return()=>{work.stop();controller.abort();stop();refreshRef.current=()=>{};};
  },[scope,userId,featureEnabled]);
  const refresh=useCallback(()=>refreshRef.current(),[]);
  const open=useCallback((id:string)=>{if(/^[a-z0-9]{15}$/.test(id))setSelection({owner:userId,id});},[userId]);
  const value=useMemo(()=>featureEnabled?{register,materials:result.owner===userId?result.materials:{},error:result.owner===userId?result.error:'',open,refresh}:null,[featureEnabled,register,result,userId,open,refresh]);
  return <StockContext.Provider value={value}>{children}{featureEnabled&&selected&&<Suspense fallback={null}><MaterialReservationsDialog key={`${userId}:${selected}`} materialId={selected} onClose={()=>setSelection({owner:userId,id:''})}/></Suspense>}</StockContext.Provider>;
}
