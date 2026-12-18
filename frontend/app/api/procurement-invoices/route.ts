import { mobileProcurementHandlers } from '@/lib/server/mobileProcurementHttp';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const { GET, POST, DELETE } = mobileProcurementHandlers('invoices');
