"use client";
import { useSyncExternalStore } from 'react';
import { MOBILE_DESKTOP_EVENT } from '@/lib/mobileDesktop';
const subscribe = (update: () => void) => { window.addEventListener(MOBILE_DESKTOP_EVENT, update); return () => window.removeEventListener(MOBILE_DESKTOP_EVENT, update); };
export default function useMobileDesktop() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.mobileDesktop === 'true', () => false);
}
