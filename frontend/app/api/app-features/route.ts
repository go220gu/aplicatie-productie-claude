import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { WorkflowIssueError } from '@/lib/server/workflowIssuesService';
import { AppFeaturesService } from '@/lib/server/appFeaturesService';
import { readRuntimeUiSettings } from '@/lib/server/runtimeUiSettings';
export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
    const actor = await workflowServerAccess.authenticate(request);
    const admin = await workflowServerAccess.administrator(), service = new AppFeaturesService(admin);
    if (request.method === 'GET') {
      const snapshot = await service.read(actor);
      return json(new URL(request.url).searchParams.get('runtime') === '1' ? { ...snapshot, runtime: await readRuntimeUiSettings(admin, actor, snapshot.flags) } : snapshot);
    }
    return json(await service.save(actor, await workflowServerAccess.readBody(request)));
  } catch (error) {
    if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
    console.error('App features request failed', { status: Number((error as {status?: number}).status) || 500 });
    return json({ error: 'Setările funcțiilor nu au putut fi încărcate sau salvate. Verifică legătura cu PocketBase și Batch API.' }, 503);
  }
}
export const GET = handle;
export const POST = handle;
