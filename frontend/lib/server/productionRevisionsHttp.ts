import { enforceAppFeature } from './appFeaturesService';
import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { ProductionRevisionsService } from './productionRevisionsService';

export function createProductionRevisionHandlers(dependencies = workflowServerAccess) {
  const handle = async (request: Request) => {
    const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      if (process.env.WORKFLOW_ISSUES_ENABLED !== 'true') throw new WorkflowIssueError('Modulul de notificări producție nu este activat.', 503);
      const origin = request.headers.get('origin'); if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const path = decodeURIComponent(new URL(request.url).pathname).replace(/^\/api\/production-revisions\/?/, '').replace(/\/$/, '');
      const actor = await dependencies.authenticate(request), admin = await dependencies.administrator();
      await enforceAppFeature(admin, path === 'calendar-status' || path.startsWith('target/') ? 'productionReadiness' : 'productionRevisions');
      const service = new ProductionRevisionsService(admin);
      if (request.method === 'GET' && path === 'pending') return json(await service.pending(actor));
      const target = /^target\/((?:machine-task:)?[a-z0-9]{15})$/.exec(path);
      if (request.method === 'GET' && target) return json(await service.describe(actor,target[1]));
      const history = /^order\/((?:machine-task:)?[a-z0-9]{15})$/.exec(path), event = /^event\/([a-z0-9]{15})(\/ack)?$/.exec(path);
      if (request.method === 'GET' && history) return json(await service.history(actor, history[1]));
      if (request.method === 'GET' && event && !event[2]) return json(await service.detail(actor, event[1]));
      if (request.method === 'POST' && event?.[2]) return json(await service.acknowledge(actor, event[1]));
      if (request.method === 'POST') {
        const body = await dependencies.readBody(request);
        if (path === 'calendar-status') return json(await service.calendarStatus(actor, body));
        if (path === 'prepare') return json(await service.prepare(actor, body));
        if (path === 'finish' && /^[a-z0-9]{15}$/.test(String(body.token))) return json(await service.finish(actor, String(body.token)));
        if (path === 'fallback') return json(await service.fallback(actor, body));
      }
      return json({ error: 'Rută neacceptată.' }, 404);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return json({ error: e.message }, e.status);
      console.error('Production revision request failed', { status: Number((e as { status?: number }).status) || 500 });
      return json({ error: 'Notificarea modificărilor nu a fost finalizată. Reîncearcă trimiterea.' }, 503);
    }
  };
  return { GET: handle, POST: handle };
}
