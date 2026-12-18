import type PocketBase from 'pocketbase';
import {createHash} from 'node:crypto';
import {WorkflowIssueError} from './workflowIssuesService';
import {reservationCoverage,stockQuantity,stockSourceSignature,type StockMaterial,type StockSource} from '../stockReservations';
import {procurementQuantity,type ProcurementRow,type ReceiptStockTarget,type ProcurementReceiptState} from '../procurementReceipts';

type Data=Record<string,unknown>;
const STORE='workflow_issue_commits';
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9]{15}$/.test(value);
const object=(value:unknown):Data=>value&&typeof value==='object'&&!Array.isArray(value)?value as Data:{};
// These IDs deliberately share the material lock used by StockReservationsService.
const stockKey=(value:string)=>createHash('sha256').update('stock-reservation:'+value).digest('hex').slice(0,15);
const bounded=(value:unknown,limit:number)=>{let result='',size=0;for(const character of String(value||'')){const bytes=Buffer.byteLength(character);if(size+bytes>limit)break;result+=character;size+=bytes;}return result;};
export async function optionalStockRecord(admin:PocketBase,id:string){try{return await admin.collection(STORE).getOne(id);}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}}

export async function prepareReceiptStockTransfer(admin:PocketBase,client:PocketBase,row:ProcurementRow,state:ProcurementReceiptState|undefined,input:Data,rowQuantity:number,reverse:boolean,operationId:string,movementLabel?:string){
  const mapping=reverse?state?.stockTarget:input;
  if(!mapping||!validId(mapping.materialId)||mapping.formatId!==''&&!validId(mapping.formatId))throw new WorkflowIssueError('Selectează materialul și destinația reală din magazie.');
  const materialId=String(mapping.materialId),formatId=String(mapping.formatId);
  const materialStateId=stockKey(`material:${materialId}`),materialState=await optionalStockRecord(admin,materialStateId),materialRevision=Number(object(materialState?.cursor).revision)||0;
  const material=await client.collection('materiale').getOne(materialId,{fields:'id,nume,unitate_masura,stoc_curent',requestKey:null});
  const format=formatId?await client.collection('formate').getOne(formatId,{fields:'id,nume,material_id,factor_conversie,stoc',requestKey:null}):null;
  if(format&&format.material_id!==materialId)throw new WorkflowIssueError('Formatul nu are stoc propriu pe materialul selectat. Activează formatul corect în magazie.');
  const factor=format?Number(format.factor_conversie):1;
  const source:StockSource={id:formatId,label:format?String(format.nume):`Vrac (${material.unitate_masura||'buc'})`,factor,physical:Number(format?format.stoc:material.stoc_curent)||0,reserved:0,available:0,valid:Number.isFinite(factor)&&factor>0};
  const stockMaterial:StockMaterial={id:materialId,nume:String(material.nume),unit:String(material.unitate_masura||'buc'),sources:[source],physical:source.physical,reserved:0,available:source.physical,incomplete:!source.valid};
  const signature=stockSourceSignature(stockMaterial,source);
  if(mapping.sourceSignature!==signature)throw new WorkflowIssueError('Unitatea sau formatul destinației s-au schimbat. Reîncarcă și verifică transferul.',409);
  let coverageFactor:number;
  try{coverageFactor=reverse&&state?.stockTarget?state.stockTarget.coverageFactor:reservationCoverage({...row,format:row.format?.trim()||stockMaterial.unit},stockMaterial,source);}catch(e){throw new WorkflowIssueError((e as Error).message);}
  if((state?.transferred||0)>0&&(!state?.stockTarget||state.stockTarget.sourceSignature!==signature))throw new WorkflowIssueError('Retrage transferurile vechi înainte de a schimba destinația acestui rând.',409);
  const sourceQuantity=stockQuantity(rowQuantity/coverageFactor);
  if(!Number.isFinite(sourceQuantity)||sourceQuantity<=0||sourceQuantity>1e9||procurementQuantity(sourceQuantity*coverageFactor)!==rowQuantity)throw new WorkflowIssueError('Cantitatea nu se convertește exact în destinația aleasă. Verifică unitățile și factorul.');
  if(formatId&&!Number.isInteger(sourceQuantity))throw new WorkflowIssueError('Transferul în stocul unui format trebuie să reprezinte un număr întreg de formate. Verifică recepția sau alege stocul vrac în unitatea de bază.');
  if(reverse){
    const held=await admin.collection(STORE).getFullList({filter:admin.filter('fingerprint={:f} && cursor.quantity>0',{f:'stock-reservation:state:'+materialId}),requestKey:null});
    const reserved=held.reduce((sum,record)=>{const allocation=object(record.cursor);return allocation.formatId===formatId?sum+Number(allocation.quantity):sum;},0);
    if(stockQuantity(source.physical-reserved-sourceQuantity)<0)throw new WorkflowIssueError('Retragerea ar afecta stocul consumat sau rezervat. Verifică și eliberează rezervările înainte de retragere.',409);
  }
  const target:ReceiptStockTarget={materialId,formatId,materialName:bounded(material.nume,140),sourceName:bounded(source.label,140),baseUnit:bounded(stockMaterial.unit,40),rowUnit:reverse?String(state?.stockTarget?.rowUnit||row.format||stockMaterial.unit):bounded(row.format||stockMaterial.unit,80),sourceFactor:factor,coverageFactor,sourceSignature:signature};
  const movementId=createHash('sha256').update('receipt-stock-movement:'+operationId).digest('hex').slice(0,15);
  return {target,sourceQuantity,movementId,materialStateId,materialRevision,
    append(batch:ReturnType<PocketBase['createBatch']>,orderId:string,userId:string){
      const record=(id:string,fingerprint:string,cursor:unknown)=>({id,kind:'cursor',issue_key:materialId,fingerprint,cursor});
      batch.collection(STORE).create(record(stockKey(`guard:${materialId}:${materialRevision}`),'stock-reservation:guard',{}));
      const next=record(materialStateId,'stock-reservation:material',{revision:materialRevision+1});
      if(materialState)batch.collection(STORE).update(materialStateId,next);else batch.collection(STORE).create(next);
      // Numeric modifiers are applied by PocketBase inside this same transaction, never from an old browser snapshot.
      batch.collection(formatId?'formate':'materiale').update(formatId||materialId,{[formatId?'stoc+':'stoc_curent+']:reverse?-sourceQuantity:sourceQuantity});
      batch.collection('stoc_miscari').create({id:movementId,tip:reverse?'iesire':'intrare',material_id:materialId,format_id:formatId,comanda_id:orderId,user_id:userId,cantitate:sourceQuantity,...movementLabel?{lucrare:movementLabel}:{} });
    },
  };
}
