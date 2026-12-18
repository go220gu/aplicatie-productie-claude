import type PocketBase from 'pocketbase';
import {createHash} from 'node:crypto';
import {WorkflowIssueError} from './workflowIssuesService';
import {procurementRowSignature,type ProcurementRow} from '../procurementReceipts';
import {stockQuantity,stockSourceSignature,reservationCoverage,normalizedStockUnit,type StockMaterial,type StockSource,type StockAllocation,type StockReservationEvent,type StockReservationOrderView,type StockReservationMaterialView} from '../stockReservations';

type Data=Record<string,unknown>;
type Actor={id:string;client?:PocketBase};
const STORE='workflow_issue_commits',STATE='stock-reservation:state:',EVENT='stock-reservation:event:';
const object=(v:unknown):Data=>v&&typeof v==='object'&&!Array.isArray(v)?v as Data:{};
const hash=(text:string)=>createHash('sha256').update('stock-reservation:'+text).digest('hex');
const key=(text:string)=>hash(text).slice(0,15);
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9]{15}$/.test(value);
const bounded=(value:unknown,limit:number)=>{let result='',size=0;for(const character of String(value||'')){const bytes=Buffer.byteLength(character);if(size+bytes>limit)break;result+=character;size+=bytes;}return result;};
const rowIdentity=(row:ProcurementRow)=>hash(JSON.stringify([row.nume.trim().toLowerCase(),String(row.format||'').trim().toLowerCase()]));
const sourceIdentity=(material:StockMaterial,source:StockSource)=>hash(JSON.stringify([normalizedStockUnit(material.unit),source.id,source.factor,source.label]));
const parseRows=(value:unknown):ProcurementRow[]=>{const parsed=typeof value==='string'?JSON.parse(value):value;return Array.isArray(parsed)?parsed:[];};

export class StockReservationsService{
  constructor(private admin:PocketBase,private clock=()=>Date.now()){}
  private client(actor:Actor){if(!actor.client)throw new WorkflowIssueError('Autentificarea este necesară.',401);return actor.client;}
  private async access(actor:Actor){
    this.client(actor);
    const user=await this.admin.collection('users').getOne(actor.id,{fields:'id,username,roluri,name,nume_complet,email'}),roles=Array.isArray(user.roluri)?user.roluri:[];
    const admin=user.username==='admin'||roles.includes('admin');
    const records=admin?[]:await this.admin.collection('role_permissions').getFullList({fields:'role_id,role_name,permissions'});
    const levels=records.filter(row=>roles.includes(row.role_id)||roles.includes(row.role_name)).map(row=>object(row.permissions));
    const permit=(areas:string[],edit=false)=>admin||levels.some(p=>areas.some(area=>p[area]==='edit'||!edit&&p[area]==='view'));
    return {user,orderView:permit(['aprovizionare','fise_comanda']),orderEdit:permit(['aprovizionare','fise_comanda'],true),warehouseView:permit(['magazie']),warehouseEdit:permit(['magazie'],true)};
  }
  private async order(actor:Actor,id:string){
    if(!validId(id))throw new WorkflowIssueError('Comandă invalidă.');
    const record=await this.client(actor).collection('comenzi').getOne(id,{fields:'id,titlu,ibee_id,status,necesar_aprovizionare',requestKey:null});
    return {record,rows:parseRows(record.necesar_aprovizionare)};
  }
  private async optional(id:string){try{return await this.admin.collection(STORE).getOne(id);}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}}
  private async active(materialIds:string[]){
    if(!materialIds.length)return [];
    const filter=materialIds.map(id=>this.admin.filter('fingerprint={:f}',{f:STATE+id})).join(' || ');
    const rows=await this.admin.collection(STORE).getFullList({filter:`(${filter}) && cursor.quantity>0`,requestKey:null});
    return rows.map(row=>({...object(row.cursor),id:row.id}) as StockAllocation);
  }
  private async materials(actor:Actor,ids:string[]):Promise<StockMaterial[]>{
    if(!ids.length)return [];
    const client=this.client(actor),filter=(field:string)=>ids.map(id=>client.filter(`${field}={:id}`,{id})).join(' || ');
    const [materials,formats,allocations]=await Promise.all([
      client.collection('materiale').getFullList({filter:filter('id'),fields:'id,nume,unitate_masura,stoc_curent',requestKey:null}),
      client.collection('formate').getFullList({filter:filter('material_id'),fields:'id,nume,material_id,stoc,factor_conversie',requestKey:null}),this.active(ids),
    ]);
    return materials.map(material=>{
      const owned=formats.filter(format=>format.material_id===material.id),held=allocations.filter(row=>row.materialId===material.id);
      const sources:StockSource[]=[{id:'',label:`Vrac (${material.unitate_masura||'buc'})`,physical:Number(material.stoc_curent)||0,reserved:0,available:0,factor:1,valid:true},...owned.map(format=>({id:format.id,label:String(format.nume||''),physical:Number(format.stoc)||0,reserved:0,available:0,factor:Number(format.factor_conversie),valid:Number.isFinite(Number(format.factor_conversie))&&Number(format.factor_conversie)>0}))];
      for(const source of sources){source.reserved=stockQuantity(held.filter(row=>row.formatId===source.id).reduce((sum,row)=>sum+row.quantity,0));source.available=stockQuantity(source.physical-source.reserved);}
      // Deleted formats remain visible as deficits until their reservations are released.
      for(const row of held)if(!sources.some(source=>source.id===row.formatId))sources.push({id:row.formatId,label:row.sourceName+' (sursă ștearsă)',physical:0,reserved:0,available:0,factor:row.sourceFactor,valid:false});
      for(const source of sources.filter(source=>!source.valid&&source.reserved===0)){source.reserved=stockQuantity(held.filter(row=>row.formatId===source.id).reduce((sum,row)=>sum+row.quantity,0));source.available=stockQuantity(source.physical-source.reserved);}
      const sum=(field:'physical'|'reserved')=>stockQuantity(sources.reduce((total,source)=>total+source[field]*(Number.isFinite(source.factor)&&source.factor>0?source.factor:0),0));
      const physical=sum('physical'),reserved=sum('reserved');
      const result:StockMaterial={id:material.id,nume:String(material.nume),unit:String(material.unitate_masura||'buc'),sources,physical,reserved,available:stockQuantity(physical-reserved),incomplete:sources.some(source=>!source.valid)};
      result.reservationsOutdated=held.some(row=>{const source=sources.find(source=>source.id===row.formatId);return !source||sourceIdentity(result,source)!==row.sourceIdentity;});
      result.incomplete=result.incomplete||result.reservationsOutdated;return result;
    });
  }
  async warehouse(actor:Actor,body:Data){
    const access=await this.access(actor);if(!access.warehouseView)throw new WorkflowIssueError('Nu ai acces la magazie.',403);
    const ids=Array.isArray(body.materialIds)?[...new Set(body.materialIds)]:[];
    if(ids.length>50||ids.some(id=>!validId(id)))throw new WorkflowIssueError('Selectează maximum 50 de materiale valide.');
    return this.materials(actor,ids as string[]);
  }
  async catalog(actor:Actor,query:string){
    const access=await this.access(actor);if(!access.orderView&&!access.warehouseView)throw new WorkflowIssueError('Nu ai acces la materiale.',403);
    const client=this.client(actor),result=await client.collection('materiale').getList(1,30,{filter:query.trim()?client.filter('nume~{:q}',{q:query.trim().slice(0,150)}):'',fields:'id,nume,unitate_masura',sort:'nume',requestKey:null});
    return result.items;
  }
  async readOrder(actor:Actor,id:string,rowId?:string,page=1):Promise<StockReservationOrderView>{
    const access=await this.access(actor);if(!access.orderView)throw new WorkflowIssueError('Nu ai acces la necesarul comenzii.',403);
    const {rows}=await this.order(actor,id);
    const records=await this.admin.collection(STORE).getFullList({filter:this.admin.filter('issue_key={:id} && fingerprint~{:f}',{id,f:STATE}),requestKey:null});
    const states=records.map(record=>({...object(record.cursor),id:record.id}) as StockAllocation);
    const materials=await this.materials(actor,[...new Set(states.filter(state=>state.quantity>0).map(state=>state.materialId))]);
    for(const state of states){const row=rows.find(row=>row.id===state.rowId),material=materials.find(material=>material.id===state.materialId),source=material?.sources.find(source=>source.id===state.formatId);state.outdated=state.quantity>0&&(!row||rowIdentity(row)!==state.rowIdentity||!material||!source||sourceIdentity(material,source)!==state.sourceIdentity);}
    if(rowId===undefined)return {states:Object.fromEntries(states.map(state=>[state.rowId,state])),canEdit:access.orderEdit};
    if(!rowId||rowId.length>100)throw new WorkflowIssueError('Rând invalid.');
    const history=await this.admin.collection(STORE).getList(page,30,{filter:this.admin.filter('issue_key={:id} && fingerprint~{:f} && cursor.rowId={:rowId}',{id,f:EVENT,rowId}),sort:'-created,-id'});
    return {states:Object.fromEntries(states.map(state=>[state.rowId,state])),canEdit:access.orderEdit,history:history.items.map(record=>object(record.cursor) as unknown as StockReservationEvent),page:history.page,pages:history.totalPages};
  }
  async readMaterial(actor:Actor,id:string,page=1):Promise<StockReservationMaterialView>{
    if(!validId(id))throw new WorkflowIssueError('Material invalid.');
    const access=await this.access(actor);if(!access.orderView&&!access.warehouseView)throw new WorkflowIssueError('Nu ai acces la material.',403);
    const [materials,allocations,history]=await Promise.all([this.materials(actor,[id]),this.active([id]),this.admin.collection(STORE).getList(page,30,{filter:this.admin.filter('fingerprint={:f}',{f:EVENT+id}),sort:'-created,-id'})]);
    if(!materials[0])throw new WorkflowIssueError('Materialul nu mai este disponibil.',404);
    return {material:materials[0],allocations:access.warehouseView?allocations:[],canRelease:access.warehouseEdit,history:access.warehouseView?history.items.map(record=>object(record.cursor) as unknown as StockReservationEvent):[],page:history.page,pages:history.totalPages};
  }
  async change(actor:Actor,body:Data){
    const access=await this.access(actor),release=body.action==='release';
    if(!['reserve','release'].includes(String(body.action))||!validId(body.operationId))throw new WorkflowIssueError('Operațiune invalidă.');
    const amount=Number(body.quantity),reason=String(body.reason||'').trim();
    if(!Number.isFinite(amount)||amount<=0||amount>1e9||Math.round(amount*1000)/1000!==amount||reason.length>300)throw new WorkflowIssueError('Introdu o cantitate pozitivă, cu maximum trei zecimale, și o explicație de maximum 300 de caractere.');
    let allocation:StockAllocation|undefined,orderId='',rowId='',materialId='',formatId='',row:ProcurementRow|undefined,orderLabel='';
    if(release){
      if(!validId(body.allocationId))throw new WorkflowIssueError('Rezervare invalidă.');
      const record=await this.optional(body.allocationId);if(!record?.fingerprint.startsWith(STATE))throw new WorkflowIssueError('Rezervarea nu mai este disponibilă.',404);
      allocation={...object(record.cursor),id:record.id} as StockAllocation;
      ({orderId,rowId,materialId,formatId}=allocation);
      if(!access.warehouseEdit){if(!access.orderEdit)throw new WorkflowIssueError('Nu ai drept de eliberare a rezervării.',403);await this.order(actor,orderId);}
    }else{
      if(!access.orderEdit)throw new WorkflowIssueError('Ai nevoie de drept de editare a aprovizionării sau a fișei comenzii.',403);
      if(!validId(body.orderId)||!validId(body.materialId)||typeof body.rowId!=='string'||!body.rowId||body.rowId.length>100||body.formatId!==''&&!validId(body.formatId))throw new WorkflowIssueError('Materialul, sursa sau rândul sunt nevalide.');
      orderId=body.orderId;rowId=body.rowId;materialId=body.materialId;formatId=String(body.formatId);
      const order=await this.order(actor,orderId),matches=order.rows.filter(item=>item.id===rowId);row=matches[0];
      if(matches.length!==1||!row?.nume?.trim()||procurementRowSignature(row)!==body.rowSignature)throw new WorkflowIssueError('Salvează și reîncarcă rândul de material înainte de rezervare. Este posibil să fi fost modificat de un coleg.',409);
      if(['livrat','anulata'].includes(String(order.record.status)))throw new WorkflowIssueError('Nu se pot adăuga rezervări unei comenzi livrate sau anulate.');
      orderLabel=bounded(`${order.record.ibee_id?'#'+order.record.ibee_id+' · ':''}${order.record.titlu||orderId}`,160);
      const stored=await this.optional(key(`allocation:${orderId}:${rowId}`));if(stored)allocation={...object(stored.cursor),id:stored.id} as StockAllocation;
    }
    const operationId=key(`event:${actor.id}:${body.operationId}`),payloadHash=hash(JSON.stringify([body.action,orderId,rowId,materialId,formatId,amount,reason]));
    const previous=await this.optional(operationId);if(previous){if(object(previous.cursor).payloadHash!==payloadHash)throw new WorkflowIssueError('Operațiunea a fost deja salvată cu alte valori.',409);return {orderId,materialId};}
    if(!Number.isInteger(body.revision)||(allocation?.revision||0)!==body.revision)throw new WorkflowIssueError('Rezervarea a fost modificată. Reîncarcă înainte de a continua.',409);
    const materialStateId=key(`material:${materialId}`),materialState=await this.optional(materialStateId),materialRevision=Number(object(materialState?.cursor).revision)||0;
    let next:StockAllocation;
    if(release){
      if(!allocation||amount>allocation.quantity)throw new WorkflowIssueError('Nu poți elibera mai mult decât cantitatea rezervată.');
      next={...allocation,quantity:stockQuantity(allocation.quantity-amount),revision:allocation.revision+1};delete next.outdated;
    }else{
      const material=(await this.materials(actor,[materialId]))[0],source=material?.sources.find(source=>source.id===formatId);
      if(!material||!source||!source.valid)throw new WorkflowIssueError('Alege o sursă de stoc reală, activată pe material, cu factor valid. Șabloanele de format nu sunt stoc.');
      if(body.sourceSignature!==stockSourceSignature(material,source))throw new WorkflowIssueError('Unitatea sau formatul sursei s-au schimbat. Reîncarcă disponibilul și verifică echivalentul înainte de rezervare.',409);
      if(material.reservationsOutdated)throw new WorkflowIssueError('Există rezervări cu unități sau formate modificate. Verifică și eliberează alocările vechi înainte de o rezervare nouă.',409);
      let coverageFactor:number;try{coverageFactor=reservationCoverage(row!,material,source);}catch(e){throw new WorkflowIssueError((e as Error).message);}
      if(allocation&&allocation.quantity>0&&(allocation.materialId!==materialId||allocation.formatId!==formatId||allocation.rowIdentity!==rowIdentity(row!)||allocation.sourceIdentity!==sourceIdentity(material,source)))throw new WorkflowIssueError('Eliberează rezervarea existentă înainte de a schimba materialul, formatul sau unitatea.',409);
      if(stockQuantity(amount-source.available)>0)throw new WorkflowIssueError(`Stoc insuficient. Disponibil acum: ${stockQuantity(source.available)} în sursa selectată. Poți rezerva o cantitate parțială.`,409);
      next={id:key(`allocation:${orderId}:${rowId}`),orderId,rowId,materialId,formatId,quantity:stockQuantity((allocation?.quantity||0)+amount),coverageFactor,rowUnit:bounded(row!.format,80),baseUnit:bounded(material.unit,40),sourceFactor:source.factor,rowIdentity:rowIdentity(row!),sourceIdentity:sourceIdentity(material,source),materialName:bounded(material.nume,160),sourceName:bounded(source.label,160),orderLabel,rowName:bounded(row!.nume,160),revision:(allocation?.revision||0)+1};
    }
    const event:StockReservationEvent={id:operationId,allocationId:next.id,orderId,rowId,materialId,formatId,delta:release?-amount:amount,quantity:next.quantity,coverageFactor:next.coverageFactor,sourceName:next.sourceName,reason,actorId:actor.id,actorName:bounded(access.user.nume_complet||access.user.name||access.user.email||actor.id,160),at:new Date(this.clock()).toISOString()};
    const audit={...event,payloadHash,orderLabel:next.orderLabel,rowName:next.rowName};
    if([next,audit].some(value=>Buffer.byteLength(JSON.stringify(value))>2048))throw new WorkflowIssueError('Explicația sau identificarea materialului sunt prea lungi pentru jurnal. Scurtează explicația.');
    const batch=this.admin.createBatch(),record=(id:string,fingerprint:string,issue_key:string,cursor:unknown)=>({id,kind:'cursor',fingerprint,issue_key,cursor});
    batch.collection(STORE).create(record(key(`guard:${materialId}:${materialRevision}`),'stock-reservation:guard',materialId,{}));
    batch.collection(STORE).create(record(key(`allocation-guard:${next.id}:${allocation?.revision||0}`),'stock-reservation:allocation-guard',orderId,{}));
    const materialData=record(materialStateId,'stock-reservation:material',materialId,{revision:materialRevision+1});
    if(materialState)batch.collection(STORE).update(materialStateId,materialData);else batch.collection(STORE).create(materialData);
    const allocationData=record(next.id,STATE+materialId,orderId,next);
    if(allocation)batch.collection(STORE).update(next.id,allocationData);else batch.collection(STORE).create(allocationData);
    batch.collection(STORE).create(record(operationId,EVENT+materialId,orderId,audit));
    try{await batch.send();}catch(error){if(await this.optional(operationId))return {orderId,materialId};if((Number(object((await this.optional(materialStateId))?.cursor).revision)||0)!==materialRevision||(Number(object((await this.optional(next.id))?.cursor).revision)||0)!==(allocation?.revision||0))throw new WorkflowIssueError('Stocul sau rezervarea au fost modificate de un coleg. Reîncarcă disponibilul și reîncearcă.',409);throw error;}
    return {orderId,materialId};
  }
}
