import { formatNamesMatch } from './magazieFormate';
import type { ProcurementRow } from './procurementReceipts';

export const STOCK_RESERVATIONS_EVENT='stock-reservations-updated';
export const stockQuantity=(value:number)=>Math.round(value*1e6)/1e6;
export const displayStockQuantity=(value:number)=>value.toLocaleString('ro-RO',{maximumFractionDigits:6});
export const normalizedStockUnit=(value:string)=>{
  const unit=value.trim().toLowerCase().replace(/\s+/g,'');
  return ['mp','m2','m²'].includes(unit)?'mp':['m','ml'].includes(unit)?'ml':['buc','bucata','bucată','bucati','bucăți'].includes(unit)?'buc':unit;
};
export type StockSource={id:string;label:string;physical:number;reserved:number;available:number;factor:number;valid:boolean};
export type StockMaterial={id:string;nume:string;unit:string;sources:StockSource[];physical:number;reserved:number;available:number;incomplete:boolean;reservationsOutdated?:boolean};
export type StockAllocation={id:string;orderId:string;rowId:string;materialId:string;formatId:string;quantity:number;coverageFactor:number;rowUnit:string;baseUnit:string;sourceFactor:number;rowIdentity:string;sourceIdentity:string;materialName:string;sourceName:string;orderLabel:string;rowName:string;revision:number;outdated?:boolean};
export type StockReservationEvent={id:string;allocationId:string;orderId:string;rowId:string;materialId:string;formatId:string;delta:number;quantity:number;coverageFactor:number;sourceName:string;reason:string;actorId:string;actorName:string;at:string};
export type StockReservationOrderView={states:Record<string,StockAllocation>;canEdit:boolean;history?:StockReservationEvent[];page?:number;pages?:number};
export type StockReservationMaterialView={material:StockMaterial;allocations:StockAllocation[];canRelease:boolean;history:StockReservationEvent[];page:number;pages:number};
export const stockSourceSignature=(material:StockMaterial,source:StockSource)=>JSON.stringify([material.id,normalizedStockUnit(material.unit),source.id,source.label,source.factor]);

/** An exact stock format maps 1:1. Only a base-unit requirement uses the stored conversion factor. */
export function reservationCoverage(row:ProcurementRow,material:StockMaterial,source:StockSource){
  if(!row.format?.trim())throw Error('Completează și salvează formatul sau unitatea necesarului înainte de rezervare.');
  if(!source.valid)throw Error('Sursa are un factor de conversie nevalid. Corectează formatul în magazie.');
  if(normalizedStockUnit(row.format)===normalizedStockUnit(material.unit))return source.factor;
  if(source.id&&formatNamesMatch(row.format,source.label))return 1;
  throw Error('Formatul sursei nu corespunde necesarului. Alege același format sau exprimă necesarul în unitatea de bază a materialului.');
}
export const reservedForRow=(state?:StockAllocation)=>!state||state.outdated?0:stockQuantity(state.quantity*state.coverageFactor);
