import { diagnosticRoute } from '@/lib/server/diagnosticRoute';

export const POST = diagnosticRoute('test-pocketbase', async pb => {
  const subscriptions = await pb.collection('push_subscriptions').getList(1, 1, { fields: 'id' });
  return {
    success: true,
    message: 'Autentificarea și citirea abonamentelor au reușit.',
    details: { auth: 'OK', read: 'OK', total: subscriptions.totalItems, readOnly: true },
  };
});
