"use client";
import { useEffect, useState } from 'react';
import { isStaleApplicationError } from '@/lib/appRecovery';
import AppRecoveryPanel from './AppRecoveryPanel';

export default function AppRecovery() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    (window as { __craftelis?: boolean }).__craftelis = true; try { sessionStorage.removeItem('craftelis-reluari'); } catch { /* fără stocare */ }
    let live = true, lastCheck = 0;
    const show = (event: Event) => setMessage((event as CustomEvent<string>).detail || 'Poți reîncărca aplicația sau repara sesiunea dacă pagina nu mai răspunde.');
    const stale = (event: Event) => { const value = event instanceof ErrorEvent ? event.message : (event as PromiseRejectionEvent).reason; if (isStaleApplicationError(value)) setMessage('O parte a interfeței nu mai corespunde versiunii publicate. Reîncarcă aplicația pentru a continua.'); };
    const check = async () => {
      if (process.env.NODE_ENV !== 'production' || document.visibilityState === 'hidden' || Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      try { const response = await fetch('/api/app-version', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!response.ok) return; const data = await response.json(); if (live && data.version && process.env.NEXT_PUBLIC_APP_BUILD_ID && data.version !== process.env.NEXT_PUBLIC_APP_BUILD_ID) setMessage('A fost publicată o versiune nouă a aplicației. Salvează ce lucrezi și reîncarcă pentru a o folosi.'); } catch { /* A connection failure is not evidence of a new version. */ }
    };
    window.addEventListener('app-recovery-request', show); window.addEventListener('app-recovery-error', show); window.addEventListener('error', stale); window.addEventListener('unhandledrejection', stale); window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 300000); void check();
    // A page which renders null can otherwise leave only navigation buttons visible.
    const blankTimer = window.setInterval(() => {
      if (location.pathname === '/login' || document.visibilityState === 'hidden' || document.querySelector('[data-app-recovery]')) return;
      const shell = document.querySelector('[data-application-content]'); if (!shell) return;
      if (!shell.childElementCount && !(shell.textContent || '').trim()) setMessage('Pagina nu a afișat conținut. Încearcă reîncărcarea sau repararea sesiunii; nu este necesar să ștergi toate cookie-urile browserului.');
    }, 15000);
    return () => { live = false; clearInterval(timer); clearInterval(blankTimer); window.removeEventListener('app-recovery-request', show); window.removeEventListener('app-recovery-error', show); window.removeEventListener('error', stale); window.removeEventListener('unhandledrejection', stale); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  return message ? <AppRecoveryPanel message={message} onClose={() => setMessage('')} onRetry={() => { window.dispatchEvent(new Event('app-permissions-retry')); setMessage(''); }}/> : <button data-app-recovery-launcher aria-label="Repară sau actualizează aplicația" title="Repară / actualizează aplicația" onClick={() => setMessage('Poți reîncărca aplicația sau repara sesiunea dacă pagina nu mai răspunde.')} style={{ position: 'fixed', top: 3, right: 3, zIndex: 20000, width: 24, height: 24, border: '1px solid #cbd5e1', borderRadius: 5, background: '#fffffff0', color: '#64748b', fontSize: 13 }}>↻</button>;
}
