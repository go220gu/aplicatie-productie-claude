import { createOperatorReportsHandler } from '@/lib/server/operatorReportsHttp';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = createOperatorReportsHandler();
export const POST = GET;
