import { notificationCenterHandlers } from '@/lib/server/notificationCenterHttp';
export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
const handlers=notificationCenterHandlers();
export const GET=handlers.GET;
export const POST=handlers.POST;
