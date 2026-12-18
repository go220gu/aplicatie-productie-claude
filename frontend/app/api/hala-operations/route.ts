import { createHalaOperationsHandler } from '@/lib/server/halaOperationsHttp';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = createHalaOperationsHandler();
