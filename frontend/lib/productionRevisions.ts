import type { ConfirmationSection } from './productionConfirmations';

export type RevisionHead = { id: string; orderId: string; title: string; actorId: string; actorName: string; at: string; sections: ConfirmationSection[]; recipientCount: number; incompleteBefore?: boolean };
export type RevisionDetail = { section: ConfirmationSection; before: string; after: string };
export type RevisionRecipient = { id: string; name: string; acknowledgedAt: string };
export type ProductionRevision = RevisionHead & { changes: RevisionDetail[]; recipients: RevisionRecipient[]; canAcknowledge: boolean };
export const REVISION_UPDATE_EVENT = 'production-revisions-updated';
export const REVISION_OPEN_EVENT = 'production-revision-open';
