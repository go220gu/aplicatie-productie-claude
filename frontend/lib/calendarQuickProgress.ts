export type QuickProgressAccess = { allowed: boolean; canManage: boolean; revision: number; userIds?: string[]; users?: { id: string; name: string; admin: boolean }[] };
export type QuickProgressInput = { target: string; key?: string; nodeId?: string; expected: { progress?: number; status?: string; dummyState?: string } };
export type ProgressSnapshot = { progress: number; status: string; completedAt?: string };
export function nextQuickProgress(original: ProgressSnapshot, stage: number) {
  const nextStage = (stage + 1) % 4;
  const next: ProgressSnapshot = nextStage === 0 ? original : nextStage === 1 ? { progress: 0, status: 'idle' } : nextStage === 2 ? { progress: 50, status: 'paused' } : { progress: 100, status: 'finished' };
  return { stage: nextStage, next };
}
