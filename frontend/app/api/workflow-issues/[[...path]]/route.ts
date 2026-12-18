import { createWorkflowIssueHandlers } from '@/lib/server/workflowIssuesHttp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const { GET, POST } = createWorkflowIssueHandlers();
