export type ProgressMilestone = { id: string; percent: number; label: string };
export type MilestoneOperation = {
  nodeId: string; machineId: string; operationKey?: string; taskId?: string;
  points: ProgressMilestone[]; skipped: string[]; revision: number; canEdit: boolean; canRefresh?: boolean;
};
export type MilestoneProfile = { machineId: string; name: string; points: ProgressMilestone[]; revision: number };
export type MilestoneCatalog = { canManage: boolean; profiles: MilestoneProfile[] };
export const MILESTONES_EVENT = 'progress-milestones-updated';
export function defaultMilestones(name = ''): ProgressMilestone[] {
  const dtp = name.trim().toLowerCase() === 'dtp';
  return (dtp ? [10, 25, 50, 75, 100] : [0, 25, 50, 75, 100]).map((percent, index) => ({
    id: `default${percent}`, percent,
    label: dtp ? ['Comandă preluată', 'Trimis martor', 'Primit BT', 'Aprovizionat', 'Pregătit fișiere de producție'][index] : `${percent}%`,
  }));
}
export function milestoneStops(points: ProgressMilestone[], skipped: string[]) {
  const active = [...new Set(points.filter(point => !skipped.includes(point.id)).map(point => point.percent))].sort((a, b) => a - b);
  if (!active.length) return [];
  return [...new Set([0, 100, ...active, ...active.slice(1).map((value, index) => Math.floor((active[index] + value) / 2))])].sort((a, b) => a - b);
}
export function snapMilestone(value: number, points: ProgressMilestone[], skipped: string[]) {
  const bounded = Math.max(0, Math.min(100, Math.round(value))), stops = milestoneStops(points, skipped);
  return stops.reduce((nearest, candidate) => Math.abs(candidate - bounded) < Math.abs(nearest - bounded) ? candidate : nearest, stops[0] ?? bounded);
}
export function currentMilestoneStep(value: number, points: ProgressMilestone[], skipped: string[]): { text: string; tone: 'neutral' | 'current' | 'working' | 'complete' } {
  const active = points.filter(point => !skipped.includes(point.id)).sort((a, b) => a.percent - b.percent);
  if (!active.length) return { text: points.length ? 'Pașii sunt marcați „Nu se aplică”' : 'Fără repere definite', tone: 'neutral' };
  const exact = active.find(point => point.percent === value);
  if (exact) return { text: exact.label, tone: value === 100 ? 'complete' : 'current' };
  const previous = [...active].reverse().find(point => point.percent < value);
  if (previous) return { text: value >= 100 ? previous.label : `În curs: ${previous.label}`, tone: value >= 100 ? 'complete' : 'working' };
  return { text: `Neînceput · Urmează: ${active[0].label}`, tone: 'neutral' };
}
