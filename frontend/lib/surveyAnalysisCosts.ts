import { restoreQuoteUsage, type QuoteUsage } from './quickQuoteUsage';

export type SurveyAnalysisAttempt = {
  id: string;
  at: string | null;
  state: 'pending' | 'completed' | 'failed' | 'recorded';
  usageIndex: number | null;
};
type AnalysisData = { usage?: QuoteUsage[]; analyses?: SurveyAnalysisAttempt[] };

/** Old saved elements remain readable without inventing timestamps or outcomes. */
export function surveyAnalysisHistory(data: AnalysisData): SurveyAnalysisAttempt[] {
  if (Array.isArray(data.analyses)) return data.analyses;
  return (data.usage || []).map((_, index) => ({ id: `legacy-${index}`, at: null, state: 'recorded', usageIndex: index }));
}

export function surveyAnalysisCosts(data: AnalysisData) {
  const rows = surveyAnalysisHistory(data).map(attempt => {
    const usage = attempt.usageIndex === null ? undefined : restoreQuoteUsage(data.usage?.[attempt.usageIndex]);
    return { ...attempt, usage, cost: usage?.estimatedUsd ?? null, partial: usage?.partial === true };
  });
  const known = rows.filter(row => row.cost !== null);
  return {
    rows,
    latest: rows.at(-1),
    knownTotal: known.reduce((sum, row) => sum + row.cost!, 0),
    knownCount: known.length,
    unknownCount: rows.filter(row => row.cost === null || row.partial).length,
  };
}
