import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { HalaOperationsService } from './halaOperationsService';

export function createHalaOperationsHandler(deps = workflowServerAccess) {
  return async (request: Request) => {
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await deps.authenticate(request), input = await deps.readBody(request), admin = await deps.administrator();
      const service = new HalaOperationsService(admin);
      return json(input.action === 'read' ? await service.read(actor, input) : await service.change(actor, input));
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message, ...('code' in error ? { code: error.code } : {}) }, error.status);
      console.error('Hall operation failed', { status: Number((error as { status?: number }).status) || 500 });
      return json({ error: 'Operația nu a putut fi salvată. Verifică legătura la server și reîncarcă lista înainte de a reîncerca.' }, 503);
    }
  };
}
