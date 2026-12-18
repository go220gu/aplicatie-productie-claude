import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { UiTypographyService } from './uiTypographyService';
export function createUiTypographyHandlers(dependencies = workflowServerAccess) {
  const handle = async (request: Request) => {
    const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await dependencies.authenticate(request), service = new UiTypographyService(await dependencies.administrator());
      const query = new URL(request.url).searchParams, scope = query.get('scope');
      if (scope && scope !== 'global' && scope !== 'user') throw new WorkflowIssueError('Configurație de aspect invalidă.');
      return json(request.method === 'GET' ? scope ? await service.read(actor, { scope: scope as 'global' | 'user', userId: query.get('userId') || undefined }, true) : await service.effective(actor) : await service.save(actor, await dependencies.readBody(request)));
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      console.error('UI typography request failed', { status: Number((error as { status?: number }).status) || 500 });
      return json({ error: 'Aspectul nu a putut fi încărcat sau salvat. Reîncearcă.' }, 503);
    }
  };
  return { GET: handle, POST: handle };
}
