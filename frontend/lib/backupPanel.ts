export function backupPanel(value: string | undefined) {
  const raw = value?.trim();
  if (!raw || /[\\\s?#@]/.test(raw)) return null;
  try {
    const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    if (url.username || url.password || url.pathname !== '/') return null;
    return { local, host: url.host, href: url.origin + '/_/' };
  } catch {
    return null;
  }
}
