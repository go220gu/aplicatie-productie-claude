import { diagnosticRoute, type DiagnosticOrder, type DiagnosticUser } from '@/lib/server/diagnosticRoute';
import { getRecipientIdsForOrder } from '@/lib/notifications';

export const POST = diagnosticRoute('chat-recipients', async (pb, { comandaId }) => {
  // Citește comanda
  const comanda = await pb.collection('comenzi').getOne<DiagnosticOrder>(comandaId);

  // Calculează destinatarii pentru regula chat_mesaj (persoane_comanda_cu_aprovizionare)
  const recipients = await getRecipientIdsForOrder(comandaId, 'persoane_comanda_cu_aprovizionare', pb);

  // Obține detalii useri
  const usersDetails = await Promise.all(
    recipients.map(async (userId) => {
      try {
        const user = await pb.collection('users').getOne<DiagnosticUser>(userId, { fields: 'id,email,nume_complet,name,roluri' });
        return {
          id: user.id,
          email: user.email,
          nume: user.nume_complet || user.name || user.email,
          roluri: user.roluri || []
        };
      } catch {
        return { id: userId, email: '???', nume: '???', roluri: [] };
      }
    })
  );

  return {
    ok: true,
    comandaId,
    comandaTitlu: comanda.titlu,
    comandaClient: comanda.client,
    planificare_resurse: comanda.planificare_resurse || {},
    tags_persoane: comanda.tags_persoane || [],
    totalRecipients: recipients.length,
    recipientIds: recipients,
    recipientDetails: usersDetails
  };
});
