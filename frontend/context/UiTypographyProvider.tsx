"use client";
import { createContext, useContext, useCallback, useMemo, type ReactNode } from 'react';
import { useAppFeature, useAppFeatures } from '@/context/AppFeaturesProvider';
import pb from '@/lib/pocketbase';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { normalizeTypography, typographyCss, TYPOGRAPHY_EVENT, type TypographySettings, type TypographySnapshot, type TypographyScope } from '@/lib/uiTypography';
const initial: TypographySnapshot = { settings: normalizeTypography(), revision: 0, canManage: false };
export async function requestTypography(input?: { settings: TypographySettings; revision: number; scope?: 'global' | 'user'; userId?: string; personalEnabled?: boolean }, signal?: AbortSignal, selection?: TypographyScope): Promise<TypographySnapshot> {
  return withRequestTimeout(20000, signal, async requestSignal => {
    const response = await fetch('/api/ui-typography' + (selection ? '?' + new URLSearchParams({ scope: selection.scope, ...(selection.userId ? { userId: selection.userId } : {}) }) : ''), { method: input ? 'POST' : 'GET', signal: requestSignal, cache: 'no-store', headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(input ? { 'Content-Type': 'application/json' } : {}) }, ...(input ? { body: JSON.stringify(input) } : {}) });
    const data = await response.json(); if (!response.ok) throw Error(data.error || 'Aspect indisponibil.');
    return { ...data, settings: normalizeTypography(data.settings) };
  });
}
type Context = { snapshot: TypographySnapshot; loaded: boolean; error: string; accept: () => void };
const TypographyContext = createContext<Context>({ snapshot: initial, loaded: false, error: '', accept: () => {} });
export const useUiTypography = () => useContext(TypographyContext);
export default function UiTypographyProvider({ children }: { children: ReactNode }) {
  const { runtime, loaded } = useAppFeatures(), enabled = useAppFeature('uiTypography');
  const snapshot = runtime?.typography || initial;
  const accept = useCallback(() => {
    window.dispatchEvent(new Event(TYPOGRAPHY_EVENT));
    try { localStorage.setItem(TYPOGRAPHY_EVENT, crypto.randomUUID()); } catch { /* Reconciliation refreshes other tabs. */ }
  }, []);
  const value = useMemo(() => ({ snapshot, loaded: loaded && (!enabled || !!runtime?.typography), error: runtime?.errors.typography || '', accept }), [snapshot, loaded, enabled, runtime?.errors.typography, runtime?.typography, accept]);
  const css = useMemo(() => enabled ? typographyCss(snapshot.settings) : '', [enabled, snapshot.settings]);
  return <TypographyContext.Provider value={value}>
    {enabled && <style data-company-typography>{css}</style>}{children}
  </TypographyContext.Provider>;
}
