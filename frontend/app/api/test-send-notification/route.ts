import { diagnosticRoute, type DiagnosticUser } from '@/lib/server/diagnosticRoute';
import { getRecipientIdsForOrder } from '@/lib/notifications';

export const POST = diagnosticRoute('test-send-notification', async (pb, { comandaId, body }) => {
  const recipientsType = String(body.recipientsType || '');
  const ids = await getRecipientIdsForOrder(comandaId, recipientsType, pb);
  const recipients = await Promise.all(ids.map(async id => {
    const user = await pb.collection('users').getOne<DiagnosticUser>(id, { fields: 'id,email,nume_complet,name' });
    return { id, email: user.email, nume: user.nume_complet || user.name || user.email };
  }));
  return { ok: true, comandaId, recipientsType, totalRecipients: recipients.length, recipients };
});
