export function explorerPath(value: string) {
  const path = value.trim().replace(/^"(.*)"$/, '$1').replace(/\//g, '\\');
  if (!path || /[\x00-\x1f<>"|?*]/.test(path) || /^\\\\[?.]\\/.test(path)) return '';
  if (!/^(?:[A-Za-z]:\\|\\\\[^\\]+\\[^\\]+(?:\\|$))/.test(path)) return '';
  if (path.slice(2).includes(':')) return '';
  return path;
}
export function explorerUri(value: string) {
  const path = explorerPath(value);
  try { return path ? `vertex-explorer:open?path=${encodeURIComponent(path)}` : ''; }
  catch { return ''; }
}
export function openInExplorer(value: string) {
  const uri = explorerUri(value);
  if (!uri) return false;
  window.location.assign(uri);
  return true;
}
