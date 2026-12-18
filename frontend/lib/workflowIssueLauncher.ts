import { runtimeAppFeatureEnabled } from './appFeatureRuntime';
import { allowAppNavigation } from './saveFeedback';

export const WORKFLOW_ISSUE_CREATE_EVENT = 'workflow-issue-create';
export function openWorkflowIssueForm(orderId?: string | null) {
  if (!runtimeAppFeatureEnabled('workflowIssues') || typeof window === 'undefined' || !allowAppNavigation()) return false;
  window.dispatchEvent(new CustomEvent(WORKFLOW_ISSUE_CREATE_EVENT, { detail: { orderId: orderId || '' } }));
  return true;
}
