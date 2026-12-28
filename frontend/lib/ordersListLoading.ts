import type PocketBase from 'pocketbase';
import type {ListOrder} from './orderListModel';
/** Follow the server's page count, even if its page-size limit is below ours. */
export async function loadOrdersForList(client:PocketBase,options:{filter?:string;signal?:AbortSignal}={}){
  const records=new Map<string,ListOrder>();
  let page=1,totalPages=1;
  do{const result=await client.collection('comenzi').getList<ListOrder>(page,500,{sort:'-created,-id',expand:'cerere_ref,agent_vanzari_ref,tags_utilaje,tags_persoane',requestKey:null,...options});for(const record of result.items)records.set(record.id,record);totalPages=result.totalPages;page++;}while(page<=totalPages);
  return [...records.values()];
}
