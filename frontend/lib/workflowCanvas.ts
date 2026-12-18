export const WORKFLOW_GRID_SIZE = 20;
export const WORKFLOW_MIN_ZOOM = 0.4;
export const WORKFLOW_MAX_ZOOM = 2;
export const workflowZoom = (value: number) => Math.max(WORKFLOW_MIN_ZOOM, Math.min(WORKFLOW_MAX_ZOOM, value));
export function workflowCoordinate(value: number, snap: boolean) {
  const limited = Math.max(0, Math.min(5500, value));
  return snap ? Math.round(limited / WORKFLOW_GRID_SIZE) * WORKFLOW_GRID_SIZE : limited;
}
export function workflowZoomScroll(scroll: number, local: number, previous: number, next: number) {
  return (scroll + local) / previous * next - local;
}
