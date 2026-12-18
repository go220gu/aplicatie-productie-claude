import { createProductionConfirmationHandlers } from '@/lib/server/productionConfirmationsHttp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const { GET, POST } = createProductionConfirmationHandlers();
