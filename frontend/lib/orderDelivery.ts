export type DeliveryStatus={slug?:string;nume?:string};
export function isProductionStatus(status: unknown, definitions: DeliveryStatus[] = []) {
  return normalized(status) === 'in_productie' ||
    normalized(definitions.find(s => s.slug === status)?.nume) === 'in_productie';
}
const normalized=(value:unknown)=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[\s-]+/g,'_');
export function isOrderDelivered(status:unknown,definitions:DeliveryStatus[]=[]){
  const slug=normalized(status),label=normalized(definitions.find(s=>s.slug===status)?.nume);
  if(slug.includes('partial')||label.includes('partial'))return false;
  return ['livrat','livrata','livrate','delivered'].includes(slug)||['livrat','livrata','livrate','delivered'].includes(label);
}
export function isDeliveredOnlyView(rules:{status_is?:string[]}|undefined,definitions:DeliveryStatus[]=[]){return !!rules?.status_is?.length&&rules.status_is.every(status=>isOrderDelivered(status,definitions));}
export function orderDeadlineLate(order:{status?:string;termen_limita?:string},definitions:DeliveryStatus[]=[],now=Date.now()){return !isOrderDelivered(order.status,definitions)&&!!order.termen_limita&&now>new Date(order.termen_limita).getTime();}
export function deliveryTimestamp(previous:{status?:string;livrata_la?:string}|null,status:unknown,definitions:DeliveryStatus[]=[],now=new Date()){
  return isOrderDelivered(status,definitions)&&(!previous||!isOrderDelivered(previous.status,definitions))?now.toISOString():null;
}
