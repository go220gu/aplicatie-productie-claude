"use client";

import {useCallback,useEffect,useState} from 'react';
import type {ListOrder} from '@/lib/orderListModel';
import pb from '@/lib/pocketbase';
import {loadOrdersForList} from '@/lib/ordersListLoading';
import {applyRules} from '@/lib/viewHelpers';
import {activeOrdersFilter,isHistoryView,orderHistoryFilter,orderHistorySort,type OrderListView} from '@/lib/orderArchive';
import type {DeliveryStatus} from '@/lib/orderDelivery';

type Options={
  ready:boolean; views:OrderListView[]; activeViewId:string; statuses:DeliveryStatus[];
  user:{id?:string}|null; page:number; search:string; deep:boolean;
  sort:{key:string;dir:'asc'|'desc'}; includeArchive:boolean;
  setOrders:(rows:ListOrder[])=>void; setPage:(page:number)=>void; setLoading:(loading:boolean)=>void;
};

/** Ordinary screens fetch active records only; delivered/history views use server pagination. */
export function useOrdersArchiveData({ready,views,activeViewId,statuses,user,page,search,deep,sort,includeArchive,setOrders,setPage,setLoading}:Options){
  const [revision,setRevision]=useState(0);
  const [archiveReady,setArchiveReady]=useState<boolean|null>(null);
  const [deliveryReady,setDeliveryReady]=useState(false);
  const [error,setError]=useState('');
  const [counts,setCounts]=useState<Record<string,number>>({});
  const [totals,setTotals]=useState({totalItems:0,totalPages:0});
  const [debouncedSearch,setDebouncedSearch]=useState(search);
  const refresh=useCallback(()=>setRevision(n=>n+1),[]);
  const view=views.find(v=>v.id===activeViewId)||views[0];
  const serverMode=isHistoryView(view,statuses);
  const statusKey=JSON.stringify(statuses),viewKey=JSON.stringify(view),viewsKey=JSON.stringify(views),userId=user?.id||'';

  useEffect(()=>{
    const timer=setTimeout(()=>setDebouncedSearch(search),250);
    return()=>clearTimeout(timer);
  },[search]);

  useEffect(()=>{
    if(!ready||!userId)return;
    const abort=new AbortController();
    pb.collection('comenzi').getList(1,1,{fields:'id,arhivata_la,livrata_la',signal:abort.signal,requestKey:null}).then(result=>{
      if(abort.signal.aborted||pb.authStore.record?.id!==userId)return;
      setArchiveReady(!!result.items[0]&&Object.hasOwn(result.items[0],'arhivata_la'));
      setDeliveryReady(!!result.items[0]&&Object.hasOwn(result.items[0],'livrata_la'));
    }).catch(()=>{if(!abort.signal.aborted)setArchiveReady(false);});
    return()=>abort.abort();
  },[ready,userId,revision]);

  const historySearch=serverMode?debouncedSearch:'';
  const historyPage=serverMode?page:1;
  const historySort=serverMode?orderHistorySort(sort.key,sort.dir,deliveryReady):'';
  const historyView=serverMode?viewKey:'';
  const activeViews=serverMode?'':viewsKey;
  useEffect(()=>{
    if(!ready||!userId||(serverMode&&archiveReady===null))return;
    const abort=new AbortController();
    setLoading(true);setError('');
    const run=async()=>{
      try{
        if(serverMode){
          const filter=orderHistoryFilter(view,statuses,{includeArchive,archiveReady:!!archiveReady,search:historySearch,deep,user:user||undefined});
          const result=await pb.collection('comenzi').getList<ListOrder>(historyPage,50,{filter,sort:historySort,expand:'cerere_ref,agent_vanzari_ref,tags_utilaje,tags_persoane',signal:abort.signal,requestKey:null});
          if(abort.signal.aborted||pb.authStore.record?.id!==userId)return;
          setTotals({totalItems:result.totalItems,totalPages:result.totalPages});
          if(historyPage>Math.max(1,result.totalPages)){setPage(Math.max(1,result.totalPages));return;}
          setOrders(result.items);
        }else{
          const rows=await loadOrdersForList(pb,{filter:activeOrdersFilter(statuses),signal:abort.signal});
          if(abort.signal.aborted||pb.authStore.record?.id!==userId)return;
          setOrders(rows);
          // Reuse the active payload for active counters rather than querying every tab.
          const activeCounts=Object.fromEntries(views.filter(v=>!isHistoryView(v,statuses)).map(v=>[
            v.id,rows.filter(row=>applyRules(row,row.id.startsWith('rv2')&&v.id==='toate'?{...v.rules,status_is:[]}:v.rules,user)).length,
          ]));
          setCounts(previous=>({...previous,...activeCounts}));
        }
      }catch(e){
        if(!abort.signal.aborted)setError(`Lista nu a putut fi actualizată. ${(e as Error).message||'Reîncearcă.'}`);
      }finally{if(!abort.signal.aborted)setLoading(false);}
    };
    void run();return()=>abort.abort();
  // Serialized inputs prevent unrelated preference/state renders from fetching again.
  },[ready,userId,revision,statusKey,serverMode,historyView,activeViews,historySearch,historyPage,historySort,serverMode&&deep,serverMode&&includeArchive,serverMode&&archiveReady]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(()=>{
    if(!ready||!userId||archiveReady===null)return;
    const abort=new AbortController();
    const remoteViews=serverMode?views:views.filter(v=>isHistoryView(v,statuses));
    void Promise.allSettled(remoteViews.map(async v=>{
      const history=isHistoryView(v,statuses);
      let filter=orderHistoryFilter(v,statuses,{archiveReady:!!archiveReady,includeArchive:!history,user:user||undefined});
      if(!history)filter=[activeOrdersFilter(statuses),filter].filter(Boolean).map(s=>`(${s})`).join(' && ');
      const result=await pb.collection('comenzi').getList(1,1,{filter,fields:'id',signal:abort.signal,requestKey:null});
      return [v.id,result.totalItems] as const;
    })).then(results=>{
      if(abort.signal.aborted||pb.authStore.record?.id!==userId)return;
      setCounts(previous=>({...previous,...Object.fromEntries(results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]))}));
    });
    return()=>abort.abort();
  },[ready,userId,revision,statusKey,viewsKey,archiveReady,serverMode]); // eslint-disable-line react-hooks/exhaustive-deps

  return {serverMode,deliveryReady,archiveReady:archiveReady===true,error,counts,totals,refresh,searchPending:serverMode&&search!==debouncedSearch};
}
