import type PocketBase from 'pocketbase';
import {deliveryTimestamp,isOrderDelivered,type DeliveryStatus} from './orderDelivery';
/** Stamp the actual status mutation, irrespective of the UI that initiated it. */
export function installOrderDeliveryTracking(pb:PocketBase){
  if(typeof window==='undefined')return;
  let definitions:Promise<DeliveryStatus[]>|undefined,expires=0;
  const statuses=()=>{if(!definitions||Date.now()>expires){expires=Date.now()+60000;definitions=pb.collection('workflow_statuses').getFullList<DeliveryStatus>({fields:'id,slug,nume',requestKey:null}).catch(error=>{definitions=undefined;throw error;});}return definitions;};
  const before=pb.beforeSend;
  pb.beforeSend=async(url,options)=>{
    const match=/\/api\/collections\/comenzi\/records(?:\/([a-z0-9]{15}))?\/?$/.exec(new URL(url,'http://fixture.invalid').pathname),method=String(options.method).toUpperCase();
    let data:Record<string,unknown>|null=null;
    if(match&&['PATCH','POST'].includes(method)){try{data=typeof options.body==='string'?JSON.parse(options.body):options.body instanceof FormData?Object.fromEntries(options.body.entries()):options.body as Record<string,unknown>;}catch{/* PocketBase reports malformed payloads. */}}
    let stamp:string|null=null,clearArchive=false;
    if(data&&Object.hasOwn(data,'status')){
      const identity=pb.authStore.record?.id,definitions=await statuses();
      const previous=match?.[1]?await pb.collection('comenzi').getOne<{id:string;status:string;livrata_la?:string;arhivata_la?:string}>(match[1],{fields:'id,status,livrata_la,arhivata_la',requestKey:null}):null;
      if(isOrderDelivered(data.status,definitions)){
        stamp=deliveryTimestamp(previous,data.status,definitions);
        if(stamp&&previous&&!Object.hasOwn(previous,'livrata_la'))throw Error('Adaugă în PocketBase → comenzi câmpul Date opțional „livrata_la”, apoi reîncearcă marcarea ca livrată. Statusul nu a fost modificat.');
      }
      clearArchive=!!previous?.arhivata_la&&(!isOrderDelivered(data.status,definitions)||stamp!==null);
      if(pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat. Reîncearcă din contul curent.');
    }
    // Let existing observers see the original business change, without turning
    // delivery bookkeeping into an additional production-revision event.
    const result=before?await before(url,options):{url,options},next=result?.options||options;
    if(stamp||clearArchive){if(next.body instanceof FormData){if(stamp)next.body.set('livrata_la',stamp);if(clearArchive)next.body.set('arhivata_la','');}else{const body=typeof next.body==='string'?JSON.parse(next.body):next.body;next.body=JSON.stringify({...body,...(stamp?{livrata_la:stamp}:{}),...(clearArchive?{arhivata_la:''}:{})});}}
    return {url:result?.url||url,options:next};
  };
}
