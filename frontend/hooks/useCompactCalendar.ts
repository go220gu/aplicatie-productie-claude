"use client";
import { useSyncExternalStore } from 'react';
import useMobileDesktop from './useMobileDesktop';
const query = '(max-width: 767px) and (orientation: portrait)';
const subscribe = (update: () => void) => { const media = matchMedia(query); media.addEventListener('change', update); return () => media.removeEventListener('change', update); };
export default function useCompactCalendar() {
  const desktop = useMobileDesktop();
  const portrait = useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
  return { compact: desktop || portrait, portrait: portrait && !desktop };
}
