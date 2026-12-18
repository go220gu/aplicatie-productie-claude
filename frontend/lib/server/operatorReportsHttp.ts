import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { OperatorReportsService } from './operatorReportsService';
import { REPORT_MAX_BODY_BYTES } from '../operatorReports';

export function createOperatorReportsHandler(deps = workflowServerAccess) {
  return async (request: Request) => {
    const json = (body: unknown,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
    try {
      const url = new URL(request.url), origin = request.headers.get('origin');
      if (origin && origin !== url.origin) throw new WorkflowIssueError('Origine nepermisă.',403);
      const actor = await deps.authenticate(request), admin = await deps.administrator(), service = new OperatorReportsService(admin);
      const path = url.pathname.replace(/^\/api\/operator-reports\/?/,'').replace(/\/$/,'');
      const page = Math.max(1,Math.min(10000,Number(url.searchParams.get('page')) || 1));
      if (!Number.isInteger(page)) throw new WorkflowIssueError('Pagină invalidă.');
      if (request.method === 'GET') {
        if (path === 'summary') return json(await service.summary(actor,url.searchParams.get('orderId') ?? undefined));
        if (path === 'access') return json(await service.access(actor,url.searchParams.get('manage') === '1'));
        if (path === 'works') return json(await service.works(actor,url.searchParams.get('q') || '',page));
        if (path === '') return json(await service.list(actor,url.searchParams.get('status') || 'new',page,url.searchParams.get('orderId') ?? undefined));
        const image = /^([a-z0-9]{15})\/image$/.exec(path);
        if (image) return await service.image(actor,image[1],url.searchParams.get('file') || '');
        if (/^[a-z0-9]{15}$/.test(path)) return json(await service.detail(actor,path));
      }
      if (request.method === 'POST') {
        if (path === 'access') return json(await service.saveAccess(actor,await deps.readBody(request)));
        if (path === 'review') return json(await service.review(actor,await deps.readBody(request)));
        if (path === '') {
          if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) throw new WorkflowIssueError('Fotografiile trebuie trimise prin formular.',415);
          const reader = request.body?.getReader(); if (!reader) throw new WorkflowIssueError('Formular gol.');
          const chunks: Uint8Array[] = []; let size=0;
          for (;;) { const part=await reader.read(); if (part.done) break; size+=part.value.length; if (size>REPORT_MAX_BODY_BYTES) {await reader.cancel(); throw new WorkflowIssueError('Fotografiile depășesc limita formularului.',413);} chunks.push(part.value); }
          const form = await new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type')!}}).formData();
          const photos = form.getAll('images');
          if (photos.some(photo => typeof photo === 'string')) throw new WorkflowIssueError('Fotografii invalide.');
          return json(await service.create(actor,{target:String(form.get('target') || ''),text:String(form.get('text') || ''),requestId:String(form.get('requestId') || '')},photos as File[]));
        }
      }
      return json({error:'Ruta nu există.'},404);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return json({error:e.message},e.status);
      const status = Number((e as {status?:number}).status);
      console.error('Operator reports request failed',{status:status || 500});
      return json({error:status === 404 ? 'Lucrarea sau colecția de semnalări nu există. Verifică instalarea modulului.' : 'Operațiunea nu a reușit. Datele din formular sunt păstrate; verifică legătura la server și reîncearcă.'},503);
    }
  };
}
