import {createSurveyJobsHandler} from '@/lib/server/surveyJobsHttp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export const GET=createSurveyJobsHandler();
export const POST=GET;
