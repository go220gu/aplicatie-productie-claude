import { copyWorkflowTemplate, type WorkflowNode, type WorkflowRegion } from './workflows';

export type WorkspaceRect = { x: number; y: number; width: number; height: number };
export const workspaceNodeRect = (node: WorkflowNode): WorkspaceRect => ({ x: node.x, y: node.y, width: 220, height: node.instructions.trim() ? 195 : 170 });
export function workspaceBounds(rects: WorkspaceRect[]): WorkspaceRect {
  if (!rects.length) return { x: 40, y: 40, width: 240, height: 160 };
  const x = Math.min(...rects.map(rect => rect.x)), y = Math.min(...rects.map(rect => rect.y));
  return { x, y, width: Math.max(...rects.map(rect => rect.x + rect.width)) - x, height: Math.max(...rects.map(rect => rect.y + rect.height)) - y };
}
export const workspaceIntersects = (a: WorkspaceRect, b: WorkspaceRect, gap = 0) => a.x < b.x + b.width + gap && a.x + a.width + gap > b.x && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
export const workspaceContains = (a: WorkspaceRect, b: WorkspaceRect) => a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;
export function expandWorkspaceSelection(ids: string[], nodes: WorkflowNode[], regions: WorkflowRegion[]) {
  const elements = [...nodes, ...regions], groups = new Set(elements.filter(item => ids.includes(item.id) && item.groupId).map(item => item.groupId));
  return [...new Set([...ids, ...elements.filter(item => item.groupId && groups.has(item.groupId)).map(item => item.id)])];
}
export function workspaceDelta(rects: WorkspaceRect[], dx: number, dy: number, snap: boolean, anchor: { x: number; y: number }) {
  if (snap) { dx = Math.round((anchor.x + dx) / 20) * 20 - anchor.x; dy = Math.round((anchor.y + dy) / 20) * 20 - anchor.y; }
  const bounds = workspaceBounds(rects);
  return { x: Math.max(-bounds.x, Math.min(6000 - bounds.x - bounds.width, dx)), y: Math.max(-bounds.y, Math.min(6000 - bounds.y - bounds.height, dy)) };
}
export function freeWorkspacePosition(bounds: WorkspaceRect, obstacles: WorkspaceRect[], preferred = { x: 40, y: 40 }) {
  const fits = (x: number, y: number) => x >= 0 && y >= 0 && x + bounds.width <= 6000 && y + bounds.height <= 6000 && !obstacles.some(rect => workspaceIntersects({ ...bounds, x, y }, rect, 24));
  const occupied = workspaceBounds(obstacles);
  const candidates = [preferred, { x: occupied.x + occupied.width + 60, y: occupied.y }, { x: occupied.x, y: occupied.y + occupied.height + 60 }];
  for (const point of candidates) if (fits(point.x, point.y)) return point;
  for (let y = 40; y + bounds.height <= 6000; y += 80) for (let x = 40; x + bounds.width <= 6000; x += 80) if (fits(x, y)) return { x, y };
  throw new Error('Nu există suficient spațiu liber în workspace pentru aceste elemente.');
}
export function selectedWorkspaceTemplate(nodes: WorkflowNode[], regions: WorkflowRegion[], ids: string[]) {
  const selectedNodes = ids.length ? nodes.filter(node => ids.includes(node.id)) : nodes;
  const selectedRegions = ids.length ? regions.filter(region => ids.includes(region.id)) : regions;
  const kept = new Set(selectedNodes.map(node => node.id));
  return { nodes: selectedNodes.map(node => ({ ...node, incoming: node.incoming.filter(id => kept.has(id)) })), regions: selectedRegions };
}
export function appendWorkspaceTemplate(nodes: WorkflowNode[], regions: WorkflowRegion[], template: { nodes: WorkflowNode[]; regions?: WorkflowRegion[] }, random: () => string) {
  if (!template.nodes.length && !template.regions?.length) throw new Error('Sablonul nu contine elemente.');
  if (nodes.length + template.nodes.length > 40 || regions.length + (template.regions?.length || 0) > 20) throw new Error('Workspace-ul poate conține maximum 40 de cartonașe și 20 de zone.');
  if ([...regions, ...(template.regions || [])].filter(region => region.imageId).length > 8) throw new Error('Workspace-ul poate contine maximum 8 imagini.');
  const copies = copyWorkflowTemplate(template.nodes, random), groups = new Map<string, string>();
  const group = (id?: string) => { if (!id) return undefined; if (!groups.has(id)) groups.set(id, random()); return groups.get(id); };
  const newNodes = copies.map(node => ({ ...node, groupId: group(node.groupId) }));
  const newRegions = (template.regions || []).map(region => ({ ...region, id: random(), groupId: group(region.groupId) }));
  const bounds = workspaceBounds([...newNodes.map(workspaceNodeRect), ...newRegions]);
  const point = freeWorkspacePosition(bounds, [...nodes.map(workspaceNodeRect), ...regions]);
  const dx = point.x - bounds.x, dy = point.y - bounds.y;
  return { nodes: [...nodes, ...newNodes.map(node => ({ ...node, x: node.x + dx, y: node.y + dy }))], regions: [...regions, ...newRegions.map(region => ({ ...region, x: region.x + dx, y: region.y + dy }))], ids: [...newNodes, ...newRegions].map(item => item.id) };
}
export function arrangeWorkspace(nodes: WorkflowNode[], regions: WorkflowRegion[]) {
  const elements = [...nodes.map(node => ({ ...workspaceNodeRect(node), id: node.id, groupId: node.groupId, locked: node.locked, region: false })), ...regions.map(region => ({ ...region, region: true }))];
  const units = new Map<string, typeof elements>();
  for (const element of elements) { const key = element.groupId || element.id; units.set(key, [...(units.get(key) || []), element]); }
  const fixed: WorkspaceRect[] = [], offsets = new Map<string, { x: number; y: number }>(), levels = new Map<string, number>();
  const keyFor = (id: string) => elements.find(item => item.id === id)?.groupId || id;
  const level = (key: string, seen = new Set<string>()): number => { if (levels.has(key)) return levels.get(key)!; if (seen.has(key)) return 0; const next = new Set(seen); next.add(key); const parents = nodes.filter(node => keyFor(node.id) === key).flatMap(node => node.incoming.map(keyFor)).filter(parent => parent !== key && units.has(parent)); const result = parents.length ? 1 + Math.max(...parents.map(parent => level(parent, next))) : 0; levels.set(key, result); return result; };
  for (const members of units.values()) if (members.some(item => item.locked) || members.every(item => item.region) && !members[0].groupId) fixed.push(workspaceBounds(members));
  const columns = new Map<number, number>(), rows = new Map<number, number>();
  for (const [key, members] of units) columns.set(level(key), Math.max(columns.get(level(key)) || 0, workspaceBounds(members).width));
  const columnX = (column: number) => 40 + [...columns].filter(([index]) => index < column).reduce((sum, [, width]) => sum + width + 80, 0);
  for (const [key, members] of [...units].sort(([a], [b]) => level(a) - level(b))) {
    if (members.some(item => item.locked) || members.every(item => item.region) && !members[0].groupId) continue;
    const bounds = workspaceBounds(members), column = level(key);
    try { const point = freeWorkspacePosition(bounds, fixed, { x: columnX(column), y: rows.get(column) || 40 }); offsets.set(key, { x: point.x - bounds.x, y: point.y - bounds.y }); fixed.push({ ...bounds, ...point }); rows.set(column, point.y + bounds.height + 60); } catch { throw new Error('Nu exista suficient spatiu pentru aranjare. Micsoreaza zonele sau grupeaza-le cu lucrarile lor.'); }
  }
  const move = <T extends { id: string; x: number; y: number; groupId?: string }>(item: T): T => { const delta = offsets.get(item.groupId || item.id); return delta ? { ...item, x: item.x + delta.x, y: item.y + delta.y } : item; };
  return { nodes: nodes.map(move), regions: regions.map(move) };
}
