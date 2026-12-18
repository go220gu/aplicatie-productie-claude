import { createQuickQuoteHandlers } from '@/lib/server/quickQuotesService';

export const runtime = 'nodejs';
export const maxDuration = 180;
export const dynamic = 'force-dynamic';
export const { GET, POST } = createQuickQuoteHandlers();
