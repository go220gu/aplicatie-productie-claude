import {workflowServerAccess} from './workflowIssuesHttp';
import {WorkflowIssueError} from './workflowIssuesService';
import {SurveyJobsService} from './surveyJobsService';
export function createSurveyJobsHandler(deps=workflowServerAccess){return async(request:Request)=>{
  const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  try{
    const url=new URL(request.url);if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)throw new WorkflowIssueError('Origine nepermisă.',403);
    const actor=await deps.authenticate(request),service=new SurveyJobsService(await deps.administrator());
    const path=url.pathname.replace(/^\/api\/survey-jobs\/?/,'').split('/').filter(Boolean),page=Number(url.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)throw new WorkflowIssueError('Pagină invalidă.');
    if(request.method==='GET'){
      if(!path.length)return json(await service.list(actor,page,url.searchParams.get('parent')||undefined));
      if(path[0]==='access') {const a=await service.access(actor);return json({canCreate:a.canCreate,archive:a.archive});}
      if(path.length===1)return json(await service.get(actor,path[0]));
      if(path[1]==='photos'&&path.length===2)return json(await service.photos(actor,path[0],page));
      if(path[1]==='references'&&path.length===2)return json(await service.references(actor,path[0]));
      if(path[1]==='image'&&/^[a-z0-9]{15}$/.test(path[2]||''))return await service.image(actor,path[0],path[2]);
      if(path[1]==='reference'&&/^[a-z0-9]{15}$/.test(path[2]||''))return await service.reference(actor,path[0],path[2]);
    }
    if(request.method==='POST'){
      if(path.length===2&&['photos','references'].includes(path[1])){
        // Authorize before reading file bodies; enforce the platform request ceiling.
        await service.get(actor,path[0]);const reader=request.body?.getReader();if(!reader)throw new WorkflowIssueError('Formular gol.');const chunks:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>3200000){await reader.cancel();throw new WorkflowIssueError('Fișierul este prea mare.',413);}chunks.push(part.value);}
        const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type')||''}}).formData(),file=form.get('photo');if(!(file instanceof File))throw new WorkflowIssueError('Alege un fișier.');return json(path[1]==='photos'?await service.upload(actor,path[0],String(form.get('requestId')||''),file):await service.addReference(actor,path[0],file));
      }
      const input=await deps.readBody(request,path.length===2&&path[1]==='save-photo'?512*1024:65536);
      if(path[1]==='save-detail'&&path.length===2)return json(await service.detail(actor,path[0],input));
      if(!path.length)return json(await service.save(actor,input));
      if(path.length===2&&path[1]==='delete')return json(await service.remove(actor,path[0]));
      if(path[1]==='save-photo'||path[1]==='delete-photo')return json(await service.editPhoto(actor,path[0],input,path[1]==='delete-photo'));
    }
    return json({error:'Ruta nu există.'},404);
  }catch(e){if(e instanceof WorkflowIssueError)return json({error:e.message},e.status);console.error('Survey job request failed',{status:Number((e as {status?:number}).status)||500});return json({error:'Releveul nu a putut fi salvat sau încărcat. Verifică legătura și colecțiile; valorile introduse sunt păstrate.'},503);}
};}
