import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { SurveysService } from './surveysService';
async function surveyBody(request:Request):Promise<Record<string,unknown>>{
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new WorkflowIssueError('Cerere JSON necesară.',415);
  const reader=request.body?.getReader();if(!reader)throw new WorkflowIssueError('Formular gol.');const chunks:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>786432){await reader.cancel();throw new WorkflowIssueError('Schița depășește limita formularului.',413);}chunks.push(part.value);}
  try{const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body;}catch{throw new WorkflowIssueError('Cerere JSON invalidă.');}
}
export function createSurveysHandler(deps=workflowServerAccess){return async(request:Request)=>{
  const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  try{
    const url=new URL(request.url),origin=request.headers.get('origin');if(origin&&origin!==url.origin)throw new WorkflowIssueError('Origine nepermisă.',403);
    if(/\/surveys\/(analyze|live(?:\/|$))/.test(url.pathname))return json({error:'Releveul AI a fost eliminat. Folosește schițele manuale și fotografiile cotate.'},410);
    const actor=await deps.authenticate(request),admin=await deps.administrator(),service=new SurveysService(admin),path=url.pathname.replace(/^\/api\/surveys\/?/,'').replace(/\/$/,'');
    const page=Number(url.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)throw new WorkflowIssueError('Pagină invalidă.');
    if(request.method==='GET'){if(path==='order-mode')return json(await service.orderMode(actor,url.searchParams.get('order')));if(path==='access')return json(await service.access(actor,url.searchParams.get('manage')==='1'));if(!path)return json(await service.projects(actor,page,url.searchParams.get('order')||undefined));if(path==='items')return json(await service.items(actor,url.searchParams.get('project')||'',page));const image=/^([a-z0-9]{15})\/image$/.exec(path);if(image)return await service.image(actor,image[1],Number(url.searchParams.get('index')||0));}
    if(request.method==='POST'&&path!=='access')return json({error:'Fluxul vechi de relevee este arhivat. Folosește Releveu nou din calendar.'},410);
    if(request.method==='POST'){
      if(path==='upload'||path==='photos'){
        // Check membership before consuming an image body.
        if(!(await service.access(actor)).allowed)throw new WorkflowIssueError('Nu ai acces la Releveu.',403);
        if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new WorkflowIssueError('Formular invalid.',415);
        const reader=request.body?.getReader();if(!reader)throw new WorkflowIssueError('Formular gol.');const chunks:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>2000000){await reader.cancel();throw new WorkflowIssueError('Fotografiile sunt prea mari.',413);}chunks.push(part.value);}
        const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type')!}}).formData(),photos=form.getAll('photo');if(!photos.length||photos.some(photo=>typeof photo==='string'))throw new WorkflowIssueError('Alege fotografii valide.');
        if(path==='photos')return json(await service.updatePhotos(actor,String(form.get('id')||''),Number(form.get('revision')),photos as File[],form.has('replace')?Number(form.get('replace')):undefined));
        return json(await service.upload(actor,String(form.get('project')||''),String(form.get('prompt')||''),String(form.get('requestId')||''),photos as File[]));
      }
      const input=await surveyBody(request);if(path==='order-mode')return json(await service.markOrderMode(actor,input.order));if(path==='access')return json(await service.saveAccess(actor,input));if(!path)return json(await service.createProject(actor,input));if(path==='manual')return json(await service.manualPage(actor,input));if(path==='link')return json(await service.linkOrder(actor,input));if(path==='save')return json(await service.save(actor,input));if(path==='remove')return json(await service.removePage(actor,input));
    }
    return json({error:'Ruta nu există.'},404);
  }catch(e){if(e instanceof WorkflowIssueError)return json({error:e.message},e.status);console.error('Site survey request failed',{status:Number((e as {status?:number}).status)||500});return json({error:'Operațiunea nu a reușit. Verifică legătura la server și importul colecțiilor; datele introduse sunt păstrate în formular.'},503);}
};}
