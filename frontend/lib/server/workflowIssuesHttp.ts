import { enforceAppFeature } from './appFeaturesService';
import PocketBase, { BaseAuthStore, type RecordModel } from 'pocketbase';
import { createPocketBaseAdministrator } from './pocketbaseAdministrator';
import { timingSafeEqual } from 'node:crypto';
import { WorkflowIssuesService, WorkflowIssueError } from './workflowIssuesService';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const url = () => {
  const value = (process.env.POCKETBASE_URL || process.env.NEXT_PUBLIC_POCKETBASE_URL || '').trim();
  if (!value) throw new WorkflowIssueError('URL-ul PocketBase nu este configurat pe server.', 503);
  return value.startsWith('http') ? value : `https://${value}`;
};
function client(baseURL = url()) {
  const pb = new PocketBase(baseURL, new BaseAuthStore()); pb.autoCancellation(false);
  pb.beforeSend = (url, options) => ({ url, options: { ...options, signal: AbortSignal.timeout(12000), cache: 'no-store' } });
  return pb;
}
async function authenticate(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) throw new WorkflowIssueError('Autentificarea este necesară.', 401);
  const pb = client(); pb.authStore.save(token, null);
  let user: RecordModel;
  try { user = (await pb.collection('users').authRefresh({ headers: { 'X-Craftelis-Server': '1' } })).record; }
  catch (e) { if ((e as { status?: number })?.status === 403) throw new WorkflowIssueError('Verifică întâi contul, din pagina Contul meu.', 403); throw new WorkflowIssueError('Sesiunea a expirat. Autentifică-te din nou.', 401); }
  return { id: user.id, client: pb };
}
const technicalAdministrator = createPocketBaseAdministrator({
  configuration: () => {
    if (!process.env.POCKETBASE_ADMIN_EMAIL || !process.env.POCKETBASE_ADMIN_PASSWORD) throw new WorkflowIssueError('Configurează accesul server la PocketBase pentru modulul de probleme.', 503);
    return { url: url(), email: process.env.POCKETBASE_ADMIN_EMAIL, password: process.env.POCKETBASE_ADMIN_PASSWORD };
  },
  createClient: client,
});
async function administrator() {
  try { return await technicalAdministrator(); }
  catch (error) { if (error instanceof WorkflowIssueError) throw error; throw new WorkflowIssueError('Autentificarea serverului în PocketBase nu a reușit. Reîncearcă.', 503); }
}
async function body(request: Request,limit=65536): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new WorkflowIssueError('Cerere JSON necesară.', 415);
  const reader = request.body?.getReader(); if (!reader) throw new WorkflowIssueError('Cerere goală.');
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const item = await reader.read(); if (item.done) break; size += item.value.length; if (size > limit) { await reader.cancel(); throw new WorkflowIssueError('Cererea este prea mare.', 413); } chunks.push(item.value); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(); return value; }
  catch { throw new WorkflowIssueError('Cerere JSON invalidă.'); }
}
function isCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const received = Buffer.from(request.headers.get('authorization') || ''), expected = Buffer.from(`Bearer ${secret}`);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export const workflowServerAccess = { authenticate, administrator, readBody: body };

export function createWorkflowIssueHandlers(dependencies = { authenticate, administrator }) {
  const handle = async (request: Request) => {
    try {
      if (process.env.WORKFLOW_ISSUES_ENABLED !== 'true') throw new WorkflowIssueError('Modulul Probleme și blocaje nu este încă activat pe server.', 503);
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new WorkflowIssueError('Originea cererii nu este permisă.', 403);
      const path = new URL(request.url).pathname.replace(/^\/api\/workflow-issues\/?/, '').replace(/\/$/, '');
      if (path === 'cron') {
        if (!isCron(request)) throw new WorkflowIssueError('Autorizarea programatorului nu este validă.', 401);
        const admin = await dependencies.administrator();
        await enforceAppFeature(admin, 'workflowIssues');
        const service = new WorkflowIssuesService(admin);
        await service.health(); return json(await service.maintenance());
      }
      const actor = await dependencies.authenticate(request);
      const admin = await dependencies.administrator();
      await enforceAppFeature(admin, 'workflowIssues');
      const service = new WorkflowIssuesService(admin);
      if (request.method === 'GET' && path === 'health') return json(await service.health());
      if (request.method === 'GET' && path === 'recipient-groups') return json(await service.recipientGroups(actor));
      if (request.method === 'GET' && path === 'pending-reviews') return json(await service.pendingReviews(actor));
      const receipt = /^([a-z0-9]{15})\/receipts$/.exec(path);
      if (request.method === 'GET' && receipt) return json(await service.receipts(receipt[1]));
      if (request.method !== 'POST') return json({ error: 'Metodă neacceptată.' }, 405);
      if (!path) return json(await service.create(actor, await body(request)));
      if (path === 'recipient-groups') return json(await service.saveRecipientGroup(actor, await body(request)));
      if (path === 'review') return json(await service.review(actor, await body(request)));
      const action = /^([a-z0-9]{15})\/action$/.exec(path);
      if (action) return json(await service.action(actor, action[1], await body(request)));
      const deletion = /^([a-z0-9]{15})\/delete$/.exec(path);
      if (deletion) return json(await service.remove(actor, deletion[1], await body(request)));
      if (path === 'maintenance' || path === 'sync') return json(await service.maintenance(path === 'sync'));
      if (path === 'sync-source') {
        const input = await body(request), collection = String(input.collection), id = String(input.id);
        if (!['comenzi', 'calendar_entries'].includes(collection) || !/^[a-z0-9]{15}$/.test(id)) throw new WorkflowIssueError('Sursă invalidă.');
        await actor.client.collection(collection).getOne(id, { fields: 'id' });
        await service.syncSource(collection, id); return json({ ok: true });
      }
      return json({ error: 'Ruta nu există.' }, 404);
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      const status = Number((error as { status?: number })?.status);
      if (status === 404) return json({ error: 'Înregistrarea sau colecțiile necesare nu sunt disponibile. Verifică instalarea modulului.' }, 404);
      // Avoid returning PocketBase validation payloads, tokens, stack traces or credentials.
      console.error('Workflow issues request failed', { status: status || 500 });
      return json({ error: 'Operațiunea nu a fost salvată. Verifică legătura cu PocketBase și configurarea Batch API, apoi reîncearcă.' }, 503);
    }
  };
  return { GET: handle, POST: handle };
}
