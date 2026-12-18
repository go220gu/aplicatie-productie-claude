import { WorkflowsService } from './workflowsService';
import { workflowServerAccess } from './workflowIssuesHttp';
import { enforceAppFeature } from './appFeaturesService';
import { WorkflowIssueError } from './workflowIssuesService';
import { OperationDependenciesService } from './operationDependenciesService';
export function createOperationDependenciesHandlers(dependencies = workflowServerAccess) {
  return { POST: async (request: Request) => {
    const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await dependencies.authenticate(request), admin = await dependencies.administrator();
      await enforceAppFeature(admin, 'operationDependencies');
      const service = new OperationDependenciesService(admin), body = await dependencies.readBody(request);
      if (body.action === 'read') return json(await service.read(actor, body));
      if (body.action === 'check') return json(await new WorkflowsService(admin).check(actor, String(body.orderId), String(body.key)));
      if (body.action === 'save') return json(await service.save(actor, body));
      throw new WorkflowIssueError('Operație neacceptată.');
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message, ...(error.status === 403 && error.message === 'Această funcție este dezactivată de administrator.' ? { code: 'FEATURE_DISABLED' } : {}) }, error.status);
      console.error('Operation dependencies failed', { status: Number((error as {status?: number}).status) || 500 });
      return json({ error: 'Etapele nu au putut fi verificate sau salvate. Reîncearcă.' }, 503);
    }
  } };
}
