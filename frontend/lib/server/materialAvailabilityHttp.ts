import { workflowServerAccess } from './workflowIssuesHttp';
import { enforceAppFeature } from './appFeaturesService';
import { WorkflowIssueError } from './workflowIssuesService';
import { MaterialAvailabilityService } from './materialAvailabilityService';
export function createMaterialAvailabilityHandlers(dependencies = workflowServerAccess) {
  return { POST: async (request: Request) => {
    const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await dependencies.authenticate(request), admin = await dependencies.administrator();
      await enforceAppFeature(admin, 'materialAvailability');
      return json(await new MaterialAvailabilityService(admin).read(actor, await dependencies.readBody(request)));
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      console.error('Material availability failed', { status: Number((error as {status?: number}).status) || 500 });
      return json({ error: 'Situația materialelor nu a putut fi verificată. Reîncearcă.' }, 503);
    }
  } };
}
