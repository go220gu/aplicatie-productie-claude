import { workflowServerAccess } from './workflowIssuesHttp';
import { enforceAppFeature } from './appFeaturesService';
import { WorkflowIssueError } from './workflowIssuesService';
import { WorkflowsService } from './workflowsService';
import { ProgressMilestonesService } from './progressMilestonesService';
import { quickProgressAccess, saveQuickProgressAccess } from './quickProgressAccess';
export function createWorkflowsHandlers(dependencies = workflowServerAccess) {
  return { POST: async (request: Request) => {
    const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const origin = request.headers.get('origin'); if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
      const actor = await dependencies.authenticate(request), admin = await dependencies.administrator();
      const service = new WorkflowsService(admin), body = await dependencies.readBody(request);
      if (['milestonesCatalog', 'milestonesSave', 'milestonesRead', 'milestonesSkip', 'milestonesView', 'milestonesRefresh'].includes(String(body.action))) {
        await enforceAppFeature(admin, 'progressMilestones');
        const milestones = new ProgressMilestonesService(admin);
        if (body.action === 'milestonesView') return json(await service.read(actor, String(body.target)));
        if (body.action === 'milestonesCatalog') return json(await milestones.catalog(actor));
        if (body.action === 'milestonesSave') return json(await milestones.saveProfile(actor, body));
        if (body.action === 'milestonesRefresh') return json(await milestones.refresh(actor, body));
        if (body.action === 'milestonesRead') return json(await milestones.read(actor, String(body.target)));
        return json(await milestones.skip(actor, body));
      }
      if (body.action === 'quickAccess') return json(await quickProgressAccess(admin, actor.id, body.includeUsers === true));
      if (body.action === 'saveQuickAccess') return json(await saveQuickProgressAccess(admin, actor.id, body));
      if (body.action === 'progressRead') {
        await enforceAppFeature(admin, 'calendarOperationEditing');
        if (!(await quickProgressAccess(admin, actor.id)).allowed) throw new WorkflowIssueError('Nu ai drept pentru ajustarea progresului.', 403);
        return json(await service.read(actor, String(body.target)));
      }
      if (body.action === 'quickCycle') { await enforceAppFeature(admin, 'calendarOperationEditing'); return json(await service.quickCycle(actor, body)); }
      if (body.action === 'setProgress') { await enforceAppFeature(admin, 'calendarOperationEditing'); return json(await service.setProgress(actor, body)); }
      await enforceAppFeature(admin, 'operationDependencies');
      if (body.action === 'readImage') return json(await service.readImage(actor, body));
      if (body.action === 'read') {
        if (!Array.isArray(body.targets) || !body.targets.length || body.targets.length > 50) throw new WorkflowIssueError('Selectează maximum 50 de lucrări.');
        if (body.targets.some(target => typeof target !== 'string')) throw new WorkflowIssueError('Identificator de lucrare invalid.');
        return json(await service.readBatch(actor, [...new Set(body.targets)] as string[]));
      }
      if (body.action === 'syncMachines') return json(await service.syncMachines(actor, body));
      if (body.action === 'save') return json(await service.save(actor, body));
      if (body.action === 'plan') return json(await service.plan(actor, body));
      if (body.action === 'link') return json(await service.link(actor, body));
      if (body.action === 'templates') return json(await service.templates(actor));
      if (body.action === 'saveTemplate') return json(await service.saveTemplate(actor, body));
      if (body.action === 'deleteTemplate') return json(await service.deleteTemplate(actor, body));
      throw new WorkflowIssueError('Acțiune workflow invalidă.');
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      console.error('Visual workflow failed', { status: Number((error as {status?: number}).status) || 500 });
      return json({ error: 'Workflow-ul nu a putut fi încărcat sau salvat. Reîncearcă.' }, 503);
    }
  } };
}
