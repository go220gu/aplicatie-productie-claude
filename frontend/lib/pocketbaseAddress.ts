/**
 * Adresa bazei de date. În kit, aplicația și baza au aceeași adresă (/pb), deci nu există
 * nicio destinație implicită în afara calculatorului pe care rulează aplicația.
 */
export function pocketbaseAddress(): string {
  const configured = (process.env.NEXT_PUBLIC_POCKETBASE_URL || '').trim();
  if (configured) return (/^https?:\/\//.test(configured) ? configured : `https://${configured.replace(/^\/+/, '')}`).replace(/\/$/, '');
  if (typeof window !== 'undefined') return `${window.location.origin}/pb`;
  return (process.env.POCKETBASE_URL || 'http://127.0.0.1:8090').trim().replace(/\/$/, '');
}
