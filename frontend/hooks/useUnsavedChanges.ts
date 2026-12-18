"use client";
import { useEffect, useLayoutEffect, useRef } from 'react';

export default function useUnsavedChanges(unsaved: boolean | (() => boolean), message = 'Ai modificări nesalvate. Părăsești pagina fără să le salvezi?') {
  const current = useRef({ unsaved, message });
  useLayoutEffect(() => { current.current = { unsaved, message }; }, [unsaved, message]);
  const approvedUntil = useRef(0);
  useEffect(() => {
    const hasUnsaved = () => typeof current.current.unsaved === 'function' ? current.current.unsaved() : current.current.unsaved;
    const approve = () => {
      if (!hasUnsaved() || approvedUntil.current > Date.now()) return true;
      const result = window.confirm(current.current.message);
      if (result) approvedUntil.current = Date.now() + 1000;
      return result;
    };
    const navigation = (event: Event) => { if (!approve()) event.preventDefault(); };
    const unload = (event: BeforeUnloadEvent) => { if (hasUnsaved() && approvedUntil.current <= Date.now()) { event.preventDefault(); event.returnValue = ''; } };
    const link = (event: MouseEvent) => {
      if (!hasUnsaved() || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.hasAttribute('download') || anchor.target && anchor.target !== '_self') return;
      const next = new URL(anchor.href, location.href), here = new URL(location.href);
      if (!['http:', 'https:'].includes(next.protocol) || next.origin === here.origin && next.pathname === here.pathname && next.search === here.search) return;
      if (!approve()) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    window.addEventListener('app-before-navigation', navigation); window.addEventListener('beforeunload', unload); document.addEventListener('click', link, true);
    return () => { window.removeEventListener('app-before-navigation', navigation); window.removeEventListener('beforeunload', unload); document.removeEventListener('click', link, true); };
  }, []);
}
