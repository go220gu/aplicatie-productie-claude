import { enforceAppFeature } from './appFeaturesService';
import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { ProductionConfirmationsService } from './productionConfirmationsService';

export function createProductionConfirmationHandlers(dependencies = workflowServerAccess) {
  const handle = async (request: Request) => {
    const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      if (process.env.WORKFLOW_ISSUES_ENABLED !== 'true') throw new WorkflowIssueError('Activează modulul Probleme și blocaje pentru confirmările de producție.', 503);
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Originea cererii nu este permisă.', 403);
      const orderId = /^\/api\/production-readiness\/((?:machine-task:)?[a-z0-9]{15})\/?$/.exec(decodeURIComponent(new URL(request.url).pathname))?.[1];
      if (!orderId) throw new WorkflowIssueError('Comandă invalidă.');
      if (!['GET', 'POST'].includes(request.method)) return json({ error: 'Metodă neacceptată.' }, 405);
      const actor = await dependencies.authenticate(request);
      const admin = await dependencies.administrator();
      await enforceAppFeature(admin, 'productionReadiness');
      const service = new ProductionConfirmationsService(admin);
      return json(request.method === 'GET' ? await service.read(actor, orderId) : await service.change(actor, orderId, await dependencies.readBody(request)));
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      console.error('Production confirmation request failed', { status: Number((error as { status?: number })?.status) || 500 });
      return json({ error: 'Confirmările nu au putut fi încărcate sau salvate. Verifică legătura cu PocketBase și configurarea Batch API, apoi reîncearcă.' }, 503);
    }
  };
  return { GET: handle, POST: handle };
}
