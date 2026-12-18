import { enforceAppFeature } from './appFeaturesService';
import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { ProcurementReceiptsService } from './procurementReceiptsService';
export function createProcurementReceiptsHandlers(dependencies=workflowServerAccess){
  const handle=async(request:Request)=>{
    const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
    try{
      const url=new URL(request.url),id=/^\/api\/procurement-receipts\/([a-z0-9]{15})\/?$/.exec(url.pathname)?.[1];
      if(!id)throw new WorkflowIssueError('Comandă invalidă.');
      const origin=request.headers.get('origin');if(origin&&origin!==url.origin)throw new WorkflowIssueError('Origine nepermisă.',403);
      if(!['GET','POST'].includes(request.method))return json({error:'Metodă neacceptată.'},405);
      const actor=await dependencies.authenticate(request),admin=await dependencies.administrator();
      await enforceAppFeature(admin,'procurementReceipts');
      const service=new ProcurementReceiptsService(admin);
      if(request.method==='GET')return json(await service.read(actor,id,url.searchParams.get('rowId')??undefined,Math.min(10000,Math.max(1,Number(url.searchParams.get('page'))||1))));
      const body=await dependencies.readBody(request);
      if(body.warehouse||body.action==='stock_in'||body.action==='stock_out'||body.action==='return_receipt')await enforceAppFeature(admin,'receiptStockTransfers');
      return json(await service.change(actor,id,body));
    }catch(error){
      if(error instanceof WorkflowIssueError)return json({error:error.message},error.status);
      console.error('Procurement receipts request failed',{status:Number((error as {status?:number}).status)||500});
      return json({error:'Recepțiile nu au putut fi încărcate sau salvate. Verifică legătura cu PocketBase și Batch API, apoi reîncearcă.'},503);
    }
  };return {GET:handle,POST:handle};
}
