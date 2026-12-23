import { diagnosticRoute } from '@/lib/server/diagnosticRoute';

export const GET = diagnosticRoute('test-pb', async pb => {
  const health = await pb.health.check({ requestKey: null });
  return { success: health.code === 200, responseStatus: health.code };
});
