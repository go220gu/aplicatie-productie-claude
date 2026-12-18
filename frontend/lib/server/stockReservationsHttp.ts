import { enforceAppFeature } from './appFeaturesService';
import {workflowServerAccess} from './workflowIssuesHttp';
import {WorkflowIssueError} from './workflowIssuesService';
import {StockReservationsService} from './stockReservationsService';
export function createStockReservationsHandlers(dependencies=workflowServerAccess){
  const handle=async(request:Request)=>{
    const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
    try{
      const url=new URL(request.url),origin=request.headers.get('origin');
      if(origin&&origin!==url.origin)throw new WorkflowIssueError('Origine nepermisă.',403);
      if(!['GET','POST'].includes(request.method))return json({error:'Metodă neacceptată.'},405);
      const actor=await dependencies.authenticate(request),admin=await dependencies.administrator(),service=new StockReservationsService(admin);
      if(request.method==='GET'){
        const page=Math.min(10000,Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)));
        if(url.searchParams.get('mode')==='catalog')return json(await service.catalog(actor,url.searchParams.get('q')||''));
        if(url.searchParams.get('mode')==='material')return json(await service.readMaterial(actor,url.searchParams.get('id')||'',page));
        if(url.searchParams.get('mode')==='order')return json(await service.readOrder(actor,url.searchParams.get('id')||'',url.searchParams.get('rowId')??undefined,page));
      }else{
        const body=await dependencies.readBody(request);
        if(body.action==='warehouse')return json(await service.warehouse(actor,body));
        await enforceAppFeature(admin,'stockReservations');
        return json(await service.change(actor,body));
      }
      throw new WorkflowIssueError('Cerere invalidă.');
    }catch(error){
      if(error instanceof WorkflowIssueError)return json({error:error.message},error.status);
      console.error('Stock reservations request failed',{status:Number((error as {status?:number}).status)||500});
      return json({error:'Rezervările nu au putut fi încărcate sau salvate. Verifică legătura cu PocketBase și Batch API, apoi reîncearcă.'},503);
    }
  };return {GET:handle,POST:handle};
}
