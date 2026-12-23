import { workflowServerAccess } from './workflowIssuesHttp';

type Actor = Awaited<ReturnType<typeof workflowServerAccess.authenticate>>;
type Action = (actor: Actor, body: Record<string, unknown>) => Promise<Response>;
export const invalid = (status = 400) => Response.json({ ok: false, error: 'Cerere neacceptată.' }, { status });

export function legacyPost(action: Action) {
  return async (request: Request) => {
    if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return invalid(410);
    const origin = request.headers.get('origin');
    if (origin && new URL(request.url).origin !== origin) return invalid(403);
    try {
      const actor = await workflowServerAccess.authenticate(request);
      return await action(actor, await workflowServerAccess.readBody(request, 262144));
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error ? error.status : null;
      return invalid(typeof status === 'number' && [400, 401, 403, 404, 413, 415, 503].includes(status) ? status : 500);
    }
  };
}

export function localLink(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return false;
  try { return new URL(value, 'https://local.invalid').origin === 'https://local.invalid'; }
  catch { return false; }
}
