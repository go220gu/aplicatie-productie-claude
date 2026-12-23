import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';

const reply = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(request: Request) {
  const started = Date.now();
  const actor = await workflowServerAccess.authenticate(request).catch(() => null);
  if (!actor) return reply({ error: 'Sesiunea nu a putut fi confirmată.' }, 401);
  const roles = actor.client.authStore.record?.roluri;
  if (!(Array.isArray(roles) ? roles.includes('admin') : roles === 'admin')) {
    return reply({ error: 'Acces rezervat administratorilor.' }, 403);
  }
  const authMs = Date.now() - started;
  const configured = (...names: string[]) => names.every(name => !!process.env[name]?.trim());
  let backup: { state: 'unknown' | 'empty' | 'available'; modified?: number } = {state:'unknown'};
  if (configured('POCKETBASE_ADMIN_EMAIL', 'POCKETBASE_ADMIN_PASSWORD')) {
    try {
      const admin = await workflowServerAccess.administrator();
      const copies = await admin.backups.getFullList({requestKey:null});
      let latest = 0;
      for (const copy of copies) {
        const time = Date.parse(copy.modified);
        if (copy.size > 0 && Number.isFinite(time) && time > latest) latest = time;
      }
      if (!copies.length) backup = {state:'empty'};
      else if (latest) backup = {state:'available', modified:latest};
    } catch { /* Listing backups is optional. No provider errors or names leave the server. */ }
  }
  return reply({
    version: process.env.NEXT_PUBLIC_APP_BUILD_ID || 'development',
    authMs, backup,
    drive: configured('GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN'),
    firebase: configured('FIREBASE_SERVICE_ACCOUNT_JSON') || configured('FIREBASE_SERVICE_ACCOUNT_PATH'),
    notifications: process.env.NOTIFICATIONS_V2_ENABLED === 'true',
  });
}
