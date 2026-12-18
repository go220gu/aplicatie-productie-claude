export const DESKTOP_WIDTH = 1920;
export const DESKTOP_WIDTHS = [1280, 1440, 1920, 2560] as const;
export const MOBILE_DESKTOP_EVENT = 'mobile-desktop-changed';
export const MOBILE_VIEWPORT_COOKIE = 'mobile_desktop_view';
export function parseDesktopViewportCookie(raw?: string) {
  try { const value = JSON.parse(decodeURIComponent(raw || '')); return DESKTOP_WIDTHS.includes(value.width) && Number.isFinite(value.screen) && value.screen >= 240 && value.screen <= 3000 ? { width: Number(value.width), screen: Number(value.screen) } : null; } catch { return null; }
}
export function desktopViewportContent(deviceWidth: number, width = DESKTOP_WIDTH, fit = false) {
  const desktopWidth = DESKTOP_WIDTHS.includes(width as typeof DESKTOP_WIDTHS[number]) ? width : DESKTOP_WIDTH;
  const scale = Math.min(1, Math.max(240, deviceWidth) / desktopWidth);
  return `width=${desktopWidth}, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${fit ? scale : 5}, user-scalable=yes, viewport-fit=cover`;
}
export type FloatingEdge='left'|'right'|'top'|'bottom'|null;
export function fitFloatingPosition(preferred: { x: number; y: number }, viewport: { width: number; height: number }, panel: { width: number; height: number },edge:FloatingEdge=null) {
  const maxX=Math.max(0,viewport.width-panel.width),maxY=Math.max(0,viewport.height-panel.height);
  return { x: edge==='left'?0:edge==='right'?maxX:Math.max(0,Math.min(preferred.x,maxX)), y:edge==='top'?0:edge==='bottom'?maxY:Math.max(0,Math.min(preferred.y,maxY)) };
}
export function nearestFloatingEdge(position:{x:number;y:number},viewport:{width:number;height:number},panel:{width:number;height:number}):FloatingEdge {
  const candidates:[Exclude<FloatingEdge,null>,number][]=[['left',position.x],['right',Math.max(0,viewport.width-panel.width-position.x)],['top',position.y],['bottom',Math.max(0,viewport.height-panel.height-position.y)]];
  candidates.sort((a,b)=>a[1]-b[1]);return candidates[0][1]<=32?candidates[0][0]:null;
}
export function clampCursor(x: number, y: number, width: number, height: number) {
  return { x: Math.max(0, Math.min(width - 1, x)), y: Math.max(0, Math.min(height - 1, y)) };
}
