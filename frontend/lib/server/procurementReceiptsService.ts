import {prepareReceiptStockTransfer,optionalStockRecord} from './procurementStockTransfer';
import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { procurementRowSignature, procurementQuantity, procurementSummary, type ProcurementRow, type ProcurementReceiptState, type ProcurementReceiptEvent, type ProcurementReceiptView } from '../procurementReceipts';

type Data = Record<string, unknown>;
type Actor = {id:string;client?:PocketBase};
const STORE='workflow_issue_commits';
const object=(v:unknown):Data=>v&&typeof v==='object'&&!Array.isArray(v)?v as Data:{};
const hash=(s:string)=>createHash('sha256').update('procurement:'+s).digest('hex');
const key=(s:string)=>hash(s).slice(0,15);
const stateId=(orderId:string,rowId:string)=>key(`state:${orderId}:${rowId}`);
const stockStateId=(orderId:string,rowId:string)=>key(`stock-state:${orderId}:${rowId}`);
const identity=(row:ProcurementRow)=>hash(JSON.stringify([row.nume.trim().toLowerCase(),String(row.format||'').trim().toLowerCase()]));
const rowIdValid=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=100;
const bounded=(value:string,limit:number)=>{let result='',size=0;for(const character of value){const bytes=Buffer.byteLength(character);if(size+bytes>limit)break;result+=character;size+=bytes;}return result;};
const parseRows=(v:unknown):ProcurementRow[]=>{const parsed=typeof v==='string'?JSON.parse(v):v;return Array.isArray(parsed)?parsed:[];};

/** Receipt ledger is private and independent of editable order JSON; a draft save cannot erase it. */
export class ProcurementReceiptsService {
  constructor(private admin:PocketBase,private clock=()=>Date.now()){}
  private async access(actor:Actor,orderId:string){
    if(!/^[a-z0-9]{15}$/.test(orderId))throw new WorkflowIssueError('Comandă invalidă.');
    if(!actor.client)throw new WorkflowIssueError('Autentificarea este necesară.',401);
    const user=await this.admin.collection('users').getOne(actor.id,{fields:'id,username,roluri,name,nume_complet,email'}),roles=Array.isArray(user.roluri)?user.roluri:[];
    const isAdmin=user.username==='admin'||roles.includes('admin');
    const permissions=isAdmin?[]:await this.admin.collection('role_permissions').getFullList({fields:'role_id,role_name,permissions'});
    const levels=permissions.filter(p=>roles.includes(p.role_id)||roles.includes(p.role_name)).flatMap(p=>[object(p.permissions).aprovizionare,object(p.permissions).fise_comanda]);
    const canEdit=isAdmin||levels.includes('edit');
    const warehouseEdit=isAdmin||permissions.filter(p=>roles.includes(p.role_id)||roles.includes(p.role_name)).some(p=>object(p.permissions).magazie==='edit');
    if(!canEdit&&!levels.includes('view'))throw new WorkflowIssueError('Nu ai acces la aprovizionarea comenzii.',403);
    const order=await actor.client.collection('comenzi').getOne(orderId,{fields:'id,necesar_aprovizionare',requestKey:null});
    return {user,canEdit,canTransferStock:canEdit&&warehouseEdit,rows:parseRows(order.necesar_aprovizionare)};
  }
  private async optional(id:string){try{return await this.admin.collection(STORE).getOne(id);}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}}
  async read(actor:Actor,orderId:string,rowId?:string,page=1):Promise<ProcurementReceiptView>{
    const {canEdit,canTransferStock,rows}=await this.access(actor,orderId);
    if(rowId!==undefined&&(!rowIdValid(rowId)||!rows.some(row=>row.id===rowId)))throw new WorkflowIssueError('Salvează mai întâi materialul în lista comenzii.',409);
    const [records,stockRecords]=await Promise.all([
      this.admin.collection(STORE).getFullList({filter:this.admin.filter('issue_key={:id} && fingerprint="procurement:state"',{id:orderId})}),
      this.admin.collection(STORE).getFullList({filter:this.admin.filter('issue_key={:id} && fingerprint="procurement:stock-state"',{id:orderId})}),
    ]);
    const stockByRow=new Map(stockRecords.map(record=>{const data=object(record.cursor);return [data.rowId,data];}));
    const states=Object.fromEntries(records.map(record=>object(record.cursor) as unknown as ProcurementReceiptState).map(raw=>{
      const stock=stockByRow.get(raw.rowId),state={...raw,...stock?{transferred:Number(stock.transferred)||0,stockTarget:stock.stockTarget}:{}} as ProcurementReceiptState;
      const row=rows.find(row=>row.id===state.rowId);return [state.rowId,{...state,outdated:!row||state.identity!==identity(row)||(state.transferred||0)>0&&!!stock&&stock.identity!==identity(row!)}];
    }));
    if(rowId===undefined)return {states,canEdit,canTransferStock};
    const history=await this.admin.collection(STORE).getList(Math.max(1,page),30,{filter:this.admin.filter('issue_key={:id} && fingerprint={:f}',{id:orderId,f:'procurement:event:'+key(rowId)}),sort:'-created,-id'});
    return {states,canEdit,canTransferStock,history:history.items.map(record=>object(record.cursor) as unknown as ProcurementReceiptEvent),historyPage:history.page,historyPages:history.totalPages};
  }
  async change(actor:Actor,orderId:string,body:Data){
    const {user,canEdit,canTransferStock,rows}=await this.access(actor,orderId);
    if(!canEdit)throw new WorkflowIssueError('Ai nevoie de drept de editare pentru a înregistra recepția.',403);
    const action=String(body.action||'receipt'),stockAction=action==='stock_in'||action==='stock_out'||action==='return_receipt',reverse=action==='stock_out'||action==='return_receipt';
    if(!['receipt','stock_in','stock_out','return_receipt'].includes(action)||!rowIdValid(body.rowId)||!/^[a-z0-9]{15}$/.test(String(body.operationId||'')))throw new WorkflowIssueError('Recepție invalidă.');
    const rowId=body.rowId,matches=rows.filter(row=>row.id===rowId),row=matches[0];
    if(matches.length!==1||!row?.nume?.trim())throw new WorkflowIssueError('Materialul nu este salvat sau are un identificator duplicat. Reverifică lista.',409);
    if(procurementRowSignature(row)!==body.rowSignature)throw new WorkflowIssueError('Materialul are modificări nesalvate sau a fost schimbat de un coleg. Salvează și reîncarcă lista înainte de recepție.',409);
    const [stored,stockStored]=await Promise.all([this.optional(stateId(orderId,rowId)),this.optional(stockStateId(orderId,rowId))]);
    const stockSnapshot=object(stockStored?.cursor);
    const state=stored?{...object(stored.cursor),...stockStored?{transferred:Number(stockSnapshot.transferred)||0,stockTarget:stockSnapshot.stockTarget}:{}} as ProcurementReceiptState:undefined;
    const ordered=stockAction?Number(state?.ordered||0):Number(body.ordered),quantity=Number(body.quantity),reason=String(body.reason||'').trim(),mapping=object(body.warehouse);
    const stockRequested=stockAction||body.warehouse!==undefined;
    if(stockRequested&&!canTransferStock)throw new WorkflowIssueError('Transferul necesită drept de editare în magazie și în aprovizionare sau fișa comenzii.',403);
    if(!Number.isFinite(ordered)||ordered<0||ordered>1e9||!Number.isFinite(quantity)||Math.abs(quantity)>1e9||reason.length>500)throw new WorkflowIssueError('Cantitățile sau explicația recepției sunt nevalide.');
    if(procurementQuantity(ordered)!==ordered||procurementQuantity(quantity)!==quantity)throw new WorkflowIssueError('Cantitățile pot avea cel mult șase zecimale.');
    if(stockRequested&&quantity<=0)throw new WorkflowIssueError('Transferul în sau din magazie necesită o cantitate pozitivă.');
    if((quantity<0||reverse)&&!reason)throw new WorkflowIssueError('Completează motivul rectificării sau al retragerii.');
    const mappingKey=[mapping.materialId,mapping.formatId,mapping.sourceSignature];
    const payload=stockAction?[action,quantity,reason,reverse?null:mappingKey]:body.warehouse!==undefined?[ordered,quantity,reason,mappingKey]:[ordered,quantity,reason];
    const operationId=key(`event:${orderId}:${rowId}:${actor.id}:${body.operationId}`),payloadHash=hash(JSON.stringify(payload));
    const previous=await this.optional(operationId);
    if(previous){if(object(previous.cursor).payloadHash!==payloadHash)throw new WorkflowIssueError('Această operațiune a fost deja salvată cu alte valori.',409);return this.read(actor,orderId,rowId);}
    if(state&&state.identity!==identity(row)&&!reverse)throw new WorkflowIssueError('Denumirea sau formatul materialului cu recepții a fost schimbat. Folosește un rând nou pentru alt material; istoricul inițial este păstrat.',409);
    if(!reverse&&(state?.transferred||0)>0&&stockStored&&stockSnapshot.identity!==identity(row))throw new WorkflowIssueError('Asocierea transferurilor existente nu corespunde rândului. Retrage transferurile vechi înainte de o asociere nouă.',409);
    if(!Number.isInteger(body.revision)||(state?.revision||0)!==body.revision)throw new WorkflowIssueError('Un coleg a modificat recepțiile sau transferurile. Reîncarcă înainte de a continua.',409);
    const current=procurementSummary(row,state),received=procurementQuantity(current.received+(action==='return_receipt'?-quantity:stockAction?0:quantity)),nextOrdered=procurementQuantity(ordered);
    if(received<0||received>nextOrdered)throw new WorkflowIssueError('Cantitatea primită trebuie să fie între zero și totalul comandat. Actualizează totalul comandat dacă este necesar.');
    const transferred=procurementQuantity(current.transferred+(stockRequested?(reverse?-quantity:quantity):0));
    if(transferred<0||transferred>received)throw new WorkflowIssueError(reverse?'Nu poți retrage mai mult decât cantitatea transferată.':'Cantitatea disponibilă pentru transfer este depășită. Dacă rectifici o recepție, retrage mai întâi partea deja transferată în magazie.');
    if(!stockRequested&&quantity===0&&current.ordered===nextOrdered&&(state||nextOrdered===0))return this.read(actor,orderId,rowId);
    const transfer=stockRequested?await prepareReceiptStockTransfer(this.admin,actor.client!,row,state,mapping,quantity,reverse,operationId):undefined;
    const lastReceivedAt = !stockAction && quantity > 0 ? new Date(this.clock()).toISOString() : state?.lastReceivedAt;
    const next:ProcurementReceiptState={rowId,identity:state?.identity||identity(row),ordered:nextOrdered,received,revision:(state?.revision||0)+1,transferred,...lastReceivedAt ? {lastReceivedAt} : {},...transferred>0?{stockTarget:transfer?.target||state?.stockTarget}:{}};
    const event:ProcurementReceiptEvent={id:operationId,rowId,kind:stockAction?action as 'stock_in'|'stock_out'|'return_receipt':quantity<0?'correction':quantity>0?'receipt':'ordered',quantity:action==='return_receipt'?-quantity:stockAction?0:procurementQuantity(quantity),ordered:nextOrdered,received,transferred,reason,actorId:actor.id,actorName:bounded(String(user.nume_complet||user.name||user.email||actor.id),180),at:new Date(this.clock()).toISOString(),...transfer?{stock:{materialId:transfer.target.materialId,formatId:transfer.target.formatId,materialName:transfer.target.materialName,sourceName:transfer.target.sourceName,sourceQuantity:reverse?-transfer.sourceQuantity:transfer.sourceQuantity,rowQuantity:reverse?-quantity:quantity,movementId:transfer.movementId}}:{}};
    const audit={...event,payloadHash,material:bounded(row.nume,240),format:bounded(reverse?state?.stockTarget?.rowUnit||row.format||'':row.format||'',160)};
    if([audit,next].some(value=>Buffer.byteLength(JSON.stringify(value))>2048))throw new WorkflowIssueError('Explicația sau identificarea materialului sunt prea lungi pentru jurnal. Scurtează explicația și reîncearcă.');
    const batch=this.admin.createBatch();
    const record=(id:string,fingerprint:string,cursor:unknown)=>({id,kind:'cursor',issue_key:orderId,revision:next.revision,fingerprint,cursor});
    batch.collection(STORE).create(record(key(`guard:${orderId}:${rowId}:${next.revision}`),'procurement:guard',{}));
    batch.collection(STORE).create(record(operationId,'procurement:event:'+key(rowId),audit));
    if(stored)batch.collection(STORE).update(stored.id,record(stored.id,'procurement:state',next));
    else batch.collection(STORE).create(record(stateId(orderId,rowId),'procurement:state',next));
    // Keep the authoritative stock provenance outside the older receipt-state format, including across code rollbacks.
    if(transfer){
      const stockData=record(stockStateId(orderId,rowId),'procurement:stock-state',{rowId,identity:stockStored?stockSnapshot.identity:state?.identity||identity(row),transferred,...transferred>0?{stockTarget:next.stockTarget}:{}});
      if(stockStored)batch.collection(STORE).update(stockStored.id,stockData);else batch.collection(STORE).create(stockData);
    }
    transfer?.append(batch,orderId,actor.id);
    try{await batch.send();}catch(error){
      if(await this.optional(operationId))return this.read(actor,orderId,rowId);
      if((Number(object((await this.optional(stateId(orderId,rowId)))?.cursor).revision)||0)!==(state?.revision||0)||transfer&&(Number(object((await optionalStockRecord(this.admin,transfer.materialStateId))?.cursor).revision)||0)!==transfer.materialRevision)throw new WorkflowIssueError('Un coleg a modificat recepția, transferul sau rezervările. Reîncarcă înainte de a continua.',409);
      throw error;
    }
    return this.read(actor,orderId,rowId);
  }
}
