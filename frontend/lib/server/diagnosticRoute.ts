import type PocketBase from 'pocketbase';
import type { MachineOrder } from '../machineCalendar';
import { workflowServerAccess } from './workflowIssuesHttp';

export type DiagnosticOrder = MachineOrder & {
  tags_persoane?: string[];
  agent_vanzari_ref?: string | { user_account?: string | { id: string } };
};
export type DiagnosticUser = {
  id: string; email: string; nume_complet?: string; name?: string; roluri?: string[];
  assigned_machines?: string[];
};
export type DiagnosticTag = {
  id: string; nume: string; tip?: string; user_associated?: string;
  linked_operators?: string[] | string;
};

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const failure = (status: number, error: string) => reply({ ok: false, error }, status);

type Diagnostic = 'rules' | 'operator-link' | 'planificare' | 'notification-flow' | 'chat-recipients'
  | 'test-pb' | 'test-pocketbase' | 'test-mention' | 'test-fcm-tokens' | 'test-chat-notification' | 'test-send-notification';
type ReadReport = (pb: PocketBase, input: {
  comandaId: string; operatorEmail: string; body: Record<string, unknown>;
}) => Promise<unknown>;

export function diagnosticRoute(kind: Diagnostic, read: ReadReport) {
  return async (request: Request) => {
    if (['notification-flow', 'test-chat-notification', 'test-send-notification'].includes(kind) && process.env.NOTIFICATIONS_V2_ENABLED === 'true') {
      return failure(410, 'Endpoint retras. Folosește centrul nou de notificări.');
    }
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return failure(403, 'Origine nepermisă.');
    try {
      const actor = await workflowServerAccess.authenticate(request);
      const user = actor.client.authStore.record;
      const roles: unknown = user?.roluri;
      if (!user || user.id !== actor.id || !(Array.isArray(roles) ? roles.includes('admin') : roles === 'admin')) {
        return failure(403, 'Acces rezervat administratorilor.');
      }

      let comandaId = '', operatorEmail = '';
      const body: Record<string, unknown> = ['rules', 'test-pb', 'test-pocketbase'].includes(kind)
        ? {} : await workflowServerAccess.readBody(request);
      if (kind === 'test-mention') {
        if (typeof body.mesaj !== 'string' || !body.mesaj.trim()) return failure(400, 'Mesaj invalid.');
      } else if (kind === 'test-fcm-tokens') {
        if (typeof body.userId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.userId)) return failure(400, 'Utilizator invalid.');
      } else if (!['rules', 'test-pb', 'test-pocketbase'].includes(kind)) {
        if (typeof body.comandaId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.comandaId)) {
          return failure(400, 'Identificator de comandă invalid.');
        }
        comandaId = body.comandaId;
        if (kind === 'operator-link') {
          operatorEmail = typeof body.operatorEmail === 'string' ? body.operatorEmail.trim() : '';
          if (operatorEmail.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(operatorEmail)) {
            return failure(400, 'Adresa operatorului este invalidă.');
          }
        }
      }
      const pb = kind === 'test-pb' || kind === 'test-fcm-tokens' ? actor.client : await workflowServerAccess.administrator();
      return reply(await read(pb, { comandaId, operatorEmail, body }));
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error ? error.status : null;
      if (status === 401) return failure(401, 'Autentificare necesară.');
      if (status === 403) return failure(403, 'Acces refuzat.');
      if (status === 404) return failure(404, 'Înregistrarea nu a fost găsită.');
      if (status === 400 || status === 413 || status === 415) return failure(status, 'Cerere invalidă.');
      return failure(status === 503 ? 503 : 500, 'Diagnosticul nu a putut fi efectuat.');
    }
  };
}

export function findTag(tags: DiagnosticTag[], ref: string) {
  return tags.find(tag => tag.id === ref) ?? tags.find(tag => tag.nume === ref);
}

export function linkedTags(tag?: DiagnosticTag): string[] {
  const refs = tag?.linked_operators;
  return Array.isArray(refs) ? refs : refs ? [refs] : [];
}

export function plannedMachine(key: string, tags: DiagnosticTag[]) {
  // A machine name may contain underscores. Use the longest matching name.
  const names = tags.filter(tag => !tag.tip || tag.tip === 'utilaj').map(tag => tag.nume);
  return names.filter(name => key === name || key.startsWith(name + '_'))
    .sort((a, b) => b.length - a.length)[0] ?? key.split('__')[0];
}
