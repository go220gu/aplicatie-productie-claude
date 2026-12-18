import { createSurveysHandler } from '@/lib/server/surveysHttp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
export const GET=createSurveysHandler();
export const POST=GET;
