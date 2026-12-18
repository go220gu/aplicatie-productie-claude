export type ReportWork = { target: string; title: string; client: string; number: string; departments: string[] };
export type OperatorReport = { id: string; reporter: string; target: string; status: 'new' | 'resolved' | 'not_needed'; submitted: string; revision: number; images: string[]; data: { work: ReportWork; author: string; text: string; reviewedBy?: string; reviewedAt?: string; reviewerName?: string; signature?: string } };
export type ReportAccess = { allowed: boolean; canManage: boolean; revision: number; userIds?: string[]; users?: { id: string; name: string }[] };
export const REPORT_EVENT = 'operator-reports-changed';
export const REPORT_MAX_PHOTOS = 6;
export const REPORT_MAX_PHOTO_BYTES = 550000;
export const REPORT_MAX_BODY_BYTES = 3800000;
export function reportText(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 6000) throw new Error('Scrie sau dictează mențiunea (maximum 6000 de caractere).');
  return value.trim();
}
