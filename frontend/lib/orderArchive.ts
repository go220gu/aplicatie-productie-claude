import type PocketBase from 'pocketbase';
import {tipologiiFiltru,tipStatus,type TipRand} from './comercial';
import {isOrderDelivered,type DeliveryStatus} from './orderDelivery';
export type OrderViewRules={tipologie_is?:string[];status_is?:string[];status_not?:string[];priority_is?:string[];agent_is?:string[];logistics_is?:string[];tags_has?:string[];deadline_type_is?:string[];scheduled_is?:string;type_is?:string;only_mine?:boolean;date_mode?:string;custom_interval?:{start?:string|Date|null;end?:string|Date|null};archive_only?:boolean};
export type OrderListView={id:string;name?:string;static?:boolean;rules?:OrderViewRules};
const quote=(value:unknown)=>JSON.stringify(String(value??''));
const any=(values:string[])=>values.length?'('+values.join(' || ')+')':'';
/** Statusurile cererilor (`cerere:<stare>`) se citesc din cererea legată de rând. */
const status=(value:string,not=false)=>value.startsWith('cerere:')?(not?`(status!="cerere" || cerere_ref.stare!=${quote(value.slice(7))})`:`(numar="" && cerere_ref.stare=${quote(value.slice(7))})`):`status${not?'!=':'='}${quote(value)}`;
/** Aceeași regulă ca `potrivesteTip`, scrisă pentru server. */
const RAND:Record<TipRand,string>={releveu:'status="releveu"',cerere:'status="cerere"',montaj:'id ~ "mtj%"',comanda:'status!="releveu" && id !~ "mtj%" && status!="cerere" && (status!="anulata" || numar!="" || cerere_ref="")'};
function tipologie(rules:OrderViewRules){
  const {tip,status:alese}=tipologiiFiltru(rules.tipologie_is,rules.status_is);if(!tip.length)return any(alese.map(value=>status(value)));
  return any(tip.map(t=>{const s=alese.filter(value=>tipStatus(value)===t);return `(${!s.length?RAND[t]:t==='comanda'?`${any(s.map(value=>status(value)))} && ${RAND.comanda}`:any(s.map(value=>status(value)))})`;}));
}
const choices=(field:string,values:string[]|undefined)=>values?.length?any(values.map(v=>`${field}=${quote(v)}`)):'';
export function deliveredStatusSlugs(statuses:DeliveryStatus[]){return [...new Set(['livrat','livrata','livrate','delivered',...statuses.filter(s=>isOrderDelivered(s.slug,statuses)).map(s=>s.slug||'')])].filter(Boolean);}
export function activeOrdersFilter(statuses:DeliveryStatus[]){return deliveredStatusSlugs(statuses).map(status=>`status!=${quote(status)}`).join(' && ');}
export function isHistoryView(view:OrderListView|undefined,statuses:DeliveryStatus[]){return !!view&&(view.rules?.archive_only===true||!!view.rules?.status_is?.some(status=>isOrderDelivered(status,statuses)));}
export function ensureOrderHistoryViews<T extends OrderListView>(views:T[],statuses:DeliveryStatus[]):OrderListView[]{
  const result:OrderListView[]=[...views];
  if(!views.some(v=>v.rules?.status_is?.length&&v.rules.status_is.every(s=>isOrderDelivered(s,statuses))))result.push({id:'livrate',name:'Livrate',static:true,rules:{status_is:deliveredStatusSlugs(statuses)}} as OrderListView);
  if(!views.some(v=>v.rules?.archive_only))result.push({id:'arhiva',name:'Arhivă',static:true,rules:{archive_only:true}} as OrderListView);
  return result;
}
/** Native PocketBase rules remain authoritative: queries use the signed-in client. */
export function orderHistoryFilter(view:OrderListView,statuses:DeliveryStatus[],options:{includeArchive?:boolean;archiveReady?:boolean;search?:string;deep?:boolean;user?:{id?:string};now?:Date}={}){
  const r=view.rules||{},parts:string[]=[];const add=(value:string|undefined)=>{if(value)parts.push(value);};
  if(r.archive_only){add(choices('status',deliveredStatusSlugs(statuses)));add(options.archiveReady?'arhivata_la!=""':'id=""');}
  else if(options.archiveReady&&!options.includeArchive)add('arhivata_la=""');
  add(tipologie(r));if(r.status_not?.length)add(r.status_not.map(value=>status(value,true)).join(' && '));
  add(choices('prioritate',r.priority_is));add(choices('agent_vanzari_ref',r.agent_is));
  const logistics:Record<string,string>={montaj:'montaj=true',curier:'montaj!=true && livrare_curier=true',ridicare:'montaj!=true && livrare_curier!=true && info_livrare="RIDICARE"',livrare:'montaj!=true && livrare_curier!=true && info_livrare!="" && info_livrare!="RIDICARE"'};
  if(r.logistics_is?.length)add(any(r.logistics_is.map(value=>logistics[value]).filter(Boolean).map(value=>`(${value})`))||'id=""');
  if(r.scheduled_is)add(`in_productie=${r.scheduled_is==='yes'?'true':'false'}`);
  if(r.deadline_type_is?.length)add(any(r.deadline_type_is.flatMap(value=>value==='fix'?['tip_deadline="fix"','tip_deadline=""']:[`tip_deadline=${quote(value)}`])));
  if(r.tags_has?.length)add(any(r.tags_has.flatMap(tag=>['tags_utilaje','tags_persoane'].map(field=>`${field} ~ ${quote(JSON.stringify(tag))}`))));
  if(r.type_is==='ferma')add('este_ferma=true');if(r.type_is==='cotatie'){add('este_ferma!=true');add('status="cotatie"');}
  if(r.only_mine&&options.user?.id)add(any([`agent_vanzari_ref=${quote(options.user.id)}`,`agent_vanzari_ref.user_account=${quote(options.user.id)}`]));
  if(r.date_mode&&r.date_mode!=='all'){
    const now=new Date(options.now||new Date());now.setHours(0,0,0,0);let start:Date|undefined,end:Date|undefined;
    if(r.date_mode==='today'){start=new Date(now);end=new Date(now);end.setDate(end.getDate()+1);}
    if(r.date_mode==='late')add(`termen_limita!="" && termen_limita<${quote(now.toISOString())}`);
    if(r.date_mode==='week'){start=new Date(now);start.setDate(start.getDate()-(start.getDay()||7)+1);end=new Date(start);end.setDate(end.getDate()+7);}
    if(r.date_mode==='month'){start=new Date(now.getFullYear(),now.getMonth(),1);end=new Date(now.getFullYear(),now.getMonth()+1,1);}
    if(r.date_mode==='interval'&&r.custom_interval?.start&&r.custom_interval?.end){start=new Date(r.custom_interval.start);end=new Date(r.custom_interval.end);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))add('id=""');else add(`termen_limita>=${quote(start.toISOString())} && termen_limita<=${quote(end.toISOString())}`);start=end=undefined;}
    if(start&&end)add(`termen_limita>=${quote(start.toISOString())} && termen_limita<${quote(end.toISOString())}`);
  }
  const search=options.search?.trim();if(search){const fields=['titlu','client','ibee_id','numar',...(options.deep?['descriere','elemente_oferta','manual_path','path_nas_print']:[])];add(any(fields.map(field=>`${field} ~ ${quote(search)}`)));}
  return parts.map(part=>`(${part})`).join(' && ');
}
export function orderHistorySort(key:string,dir:'asc'|'desc',deliveryReady=true){
  const fields:Record<string,string>={created:'created',termen_limita:'termen_limita',livrata_la:'livrata_la',ibee_id:'ibee_id',client:'client',agent:'agent_vanzari_ref.nume',prioritate:'prioritate'};
  return key==='custom'?(deliveryReady?'-livrata_la,-created,-id':'-created,-id'):`${dir==='desc'?'-':''}${key==='livrata_la'&&!deliveryReady?'created':fields[key]||'created'}${key==='ibee_id'?`,${dir==='desc'?'-':''}numar`:''},-id`;
}
export async function archiveOrders(client:PocketBase,ids:string[],restore:boolean,statuses:DeliveryStatus[],progress?:(done:number,total:number)=>void){
  let done=0;const unique=[...new Set(ids)],identity=client.authStore.record?.id;
  const checkSession=()=>{if(!identity||client.authStore.record?.id!==identity)throw Error(`${done} comenzi procesate. Sesiunea s-a schimbat; reîncearcă din contul curent.`);};
  for(let offset=0;offset<unique.length;offset+=50){
    checkSession();
    const batchIds=unique.slice(offset,offset+50),rows=await client.collection('comenzi').getFullList({filter:choices('id',batchIds),fields:'id,status,arhivata_la',requestKey:null});
    if(rows.length!==batchIds.length)throw Error(`${done} comenzi procesate. Unele comenzi nu mai sunt accesibile; actualizează lista.`);
    if(rows.some(row=>!Object.hasOwn(row,'arhivata_la')))throw Error('Adaugă în PocketBase → comenzi câmpul Date opțional „arhivata_la”.');
    if(!restore&&rows.some(row=>!isOrderDelivered(row.status,statuses)))throw Error(`${done} comenzi procesate. O comandă a fost redeschisă; actualizează selecția.`);
    checkSession();const changed=rows.filter(row=>restore?!!row.arhivata_la:!row.arhivata_la);
    if(changed.length){const batch=client.createBatch(),at=restore?'':new Date().toISOString();changed.forEach(row=>batch.collection('comenzi').update(row.id,{arhivata_la:at}));await batch.send();}done+=rows.length;progress?.(done,unique.length);
  }return done;
}
