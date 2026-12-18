import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { WorkflowsService } from '@/lib/server/workflowsService';
import { WorkflowIssueError } from '@/lib/server/workflowIssuesService';
import { enforceAppFeature } from '@/lib/server/appFeaturesService';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
  try {
    const origin = request.headers.get('origin'); if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Origine nepermisă.', 403);
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) throw new WorkflowIssueError('Fișier imagine necesar.', 415);
    const actor = await workflowServerAccess.authenticate(request), admin = await workflowServerAccess.administrator(); await enforceAppFeature(admin, 'operationDependencies');
    const reader = request.body?.getReader(); if (!reader) throw new WorkflowIssueError('Cerere goală.');
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 1100000) { await reader.cancel(); throw new WorkflowIssueError('Imaginea este prea mare.', 413); } chunks.push(part.value); }
    const form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers.get('content-type')! } }).formData(), file = form.get('image');
    if (!(file instanceof Blob)) throw new WorkflowIssueError('Imagine lipsă.');
    return json(await new WorkflowsService(admin).uploadImage(actor, String(form.get('target') || ''), file));
  } catch (error) { if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status); return json({ error: 'Imaginea nu a putut fi încărcată. Verifică instalarea colecției workflow_images.' }, 503); }
}
