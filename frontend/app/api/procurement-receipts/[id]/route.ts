import { createProcurementReceiptsHandlers } from '@/lib/server/procurementReceiptsHttp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const {GET,POST}=createProcurementReceiptsHandlers();
