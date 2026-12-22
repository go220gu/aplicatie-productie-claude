import {workflowServerAccess} from './workflowIssuesHttp';
import {WorkflowIssueError} from './workflowIssuesService';
import {enforceAppFeature} from './appFeaturesService';
import {GuidedToursService} from './guidedToursService';
export function createGuidedToursHandlers(dependencies=workflowServerAccess){
  const handle=async(request:Request)=>{
    const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
    try{
      const origin=request.headers.get('origin');
      if(origin&&origin!==new URL(request.url).origin)throw new WorkflowIssueError('Origine nepermisă.',403);
      const actor=await dependencies.authenticate(request),admin=await dependencies.administrator();
      await enforceAppFeature(admin,'guidedTutorials');
      const service=new GuidedToursService(admin);
      return json(request.method==='GET'?await service.read(actor,new URL(request.url).searchParams.get('tour')):await service.save(actor,await dependencies.readBody(request)));
    }catch(error){
      if(error instanceof WorkflowIssueError)return json({error:error.message},error.status);
      console.error('Tutorial preference request failed',{status:Number((error as {status?:number}).status)||500});
      return json({error:'Parcurgerea ghidului nu a putut fi sincronizată. Ghidul rămâne disponibil local.'},503);
    }
  };
  return {GET:handle,POST:handle};
}
