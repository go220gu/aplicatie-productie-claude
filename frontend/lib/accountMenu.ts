/** Position a compact menu beside its trigger, inside the visible viewport. */
export function accountMenuPosition(anchor: { left: number; right: number; bottom: number }, viewport: { left: number; top: number; width: number; height: number }, contentHeight: number) {
  const width = Math.max(0, Math.min(288, viewport.width - 16));
  const maxHeight = Math.max(0, Math.min(520, viewport.height - 16));
  const height = Math.min(contentHeight, maxHeight);
  const left = Math.max(viewport.left + 8, Math.min(anchor.right + 8, viewport.left + viewport.width - width - 8));
  const top = Math.max(viewport.top + 8, Math.min(anchor.bottom - height, viewport.top + viewport.height - height - 8));
  return { left, top, width, maxHeight };
}
