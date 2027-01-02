"use client";
import { withRequestTimeout } from '@/lib/requestTimeout';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { APP_FEATURES_EVENT, appFeatureEnabled, normalizeAppFeatures, type AppFeatureId, type AppFeatureSnapshot } from '@/lib/appFeatures';
import { setRuntimeAppFeatures } from '@/lib/appFeatureRuntime';
import { createSettingsRefresh, SETTINGS_RETRY_MS } from '@/lib/settingsRefresh';
import { QUICK_ACCESS_EVENT, type RuntimeUiSettings } from '@/lib/runtimeUiSettings';
import { TYPOGRAPHY_EVENT } from '@/lib/uiTypography';
const initial: AppFeatureSnapshot = { flags: normalizeAppFeatures(), revision: 0, canManage: false };
type Context = { snapshot: AppFeatureSnapshot; runtime: RuntimeUiSettings | null; loaded: boolean; error: string; refresh: () => Promise<void>; accept: (snapshot: AppFeatureSnapshot) => void };
const FeaturesContext = createContext<Context>({ snapshot: initial, runtime: null, loaded: true, error: '', refresh: async () => {}, accept: () => {} });
export function useAppFeatures() { return useContext(FeaturesContext); }
export function useAppFeature(id: AppFeatureId) { const context = useAppFeatures(); return context.loaded && appFeatureEnabled(context.snapshot.flags, id); }
export function FeatureGate({ id, children, fallback = null }: { id: AppFeatureId; children: ReactNode; fallback?: ReactNode }) {
  return useAppFeature(id) ? children : fallback;
}
export async function requestAppFeatures(input?: { flags: AppFeatureSnapshot['flags']; revision: number }, signal?: AbortSignal, includeRuntime = false): Promise<AppFeatureSnapshot & {runtime?: RuntimeUiSettings}> {
  return withRequestTimeout(includeRuntime ? 20000 : 15000, signal, async requestSignal => {
    const response = await fetch('/api/app-features' + (includeRuntime && !input ? '?runtime=1' : ''), { method: input ? 'POST' : 'GET', cache: 'no-store', signal: requestSignal, headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(input ? { 'Content-Type': 'application/json' } : {}) }, ...(input ? { body: JSON.stringify(input) } : {}) });
    const data = await response.json().catch(() => { throw new Error(`Răspuns invalid de la server (HTTP ${response.status}).`); });
    if (!response.ok) throw Error(`HTTP ${response.status}: ${data.error || 'Setările funcțiilor nu sunt disponibile.'}`);
    return { ...data, flags: normalizeAppFeatures(data.flags) };
  });
}
export default function AppFeaturesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth(), userId = String(user?.id || '');
  const [state, setState] = useState({ owner: userId, snapshot: initial, runtime: null as RuntimeUiSettings | null, loaded: false, error: '' });
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const applied = useRef({ owner: '', flags: '' });
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const publishFlags = useCallback((snapshot: AppFeatureSnapshot) => {
    setRuntimeAppFeatures(snapshot.flags);
    const flags = JSON.stringify(snapshot.flags);
    if (applied.current.owner !== userId || applied.current.flags !== flags) {
      applied.current = { owner: userId, flags };
      window.dispatchEvent(new Event(APP_FEATURES_EVENT));
    }
  }, [userId]);
  const accept = useCallback((snapshot: AppFeatureSnapshot) => {
    if (pb.authStore.record?.id !== userId) return;
    generation.current++;
    publishFlags(snapshot);
    setState(previous => ({ owner: userId, snapshot, runtime: previous.owner === userId ? previous.runtime : null, loaded: true, error: '' }));
    try { localStorage.setItem(APP_FEATURES_EVENT, crypto.randomUUID()); } catch { /* Reconciliation refreshes other tabs. */ }
    void refreshRef.current();
  }, [userId, publishFlags]);
  useEffect(() => {
    setRuntimeAppFeatures();
    applied.current = { owner: '', flags: '' };
    if (!userId) return;
    const controller = new AbortController();
    const work = createSettingsRefresh({
      isVisible: () => document.visibilityState === 'visible' && navigator.onLine,
      read: async isCurrent => {
        const issued = ++generation.current;
        const current = () => isCurrent() && issued === generation.current && pb.authStore.record?.id === userId;
        try {
          const {runtime: received, ...snapshot} = await requestAppFeatures(undefined, controller.signal, true);
          if (!current()) return false;
          publishFlags(snapshot);
          setState(previous => {
            const runtime = received || { errors: {} };
            const next = { owner: userId, snapshot, runtime: {
              ...runtime,
              ...(runtime.errors.typography && previous.owner === userId && previous.runtime?.typography ? { typography: previous.runtime.typography } : {}),
            }, loaded: true, error: '' };
            return JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
          });
          return true;
        } catch (error) {
          if (current()) setState(previous => ({ ...(previous.owner === userId ? previous : { owner: userId, snapshot: initial, runtime: null, loaded: false }),
            runtime: previous.owner === userId && previous.runtime ? { ...previous.runtime, quickAccess: undefined } : null,
            error: error instanceof Error ? error.message : 'Settings unavailable.' }));
          return false;
        }
      },
    });
    refreshRef.current = work.refresh;
    const check = () => { void work.check(); };
    const invalidated = () => { void work.invalidate(); };
    const storage = (event: StorageEvent) => { if ([APP_FEATURES_EVENT, TYPOGRAPHY_EVENT, QUICK_ACCESS_EVENT].includes(event.key || '')) invalidated(); };
    void work.refresh();
    const interval = window.setInterval(check, SETTINGS_RETRY_MS);
    window.addEventListener('focus', check); window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check); window.addEventListener('storage', storage);
    window.addEventListener(TYPOGRAPHY_EVENT, invalidated); window.addEventListener(QUICK_ACCESS_EVENT, invalidated);
    return () => {
      invalidate(); work.stop(); controller.abort(); clearInterval(interval); refreshRef.current = async () => {};
      window.removeEventListener('focus', check); window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check); window.removeEventListener('storage', storage);
      window.removeEventListener(TYPOGRAPHY_EVENT, invalidated); window.removeEventListener(QUICK_ACCESS_EVENT, invalidated);
    };
  }, [userId, publishFlags, invalidate]);
  const refresh = useCallback(() => refreshRef.current(), []);
  const current = useMemo(() => state.owner === userId ? state : { snapshot: initial, runtime: null, loaded: false, error: '' }, [state, userId]);
  const contextValue = useMemo(() => ({ ...current, accept, refresh }), [current, accept, refresh]);
  return <FeaturesContext.Provider value={contextValue}>
    {children}
    {current.error && <div role="status" data-ascuns-verificare className="fixed bottom-3 left-3 z-[90] max-w-sm rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 shadow-sm">{current.loaded ? 'Setările funcțiilor nu au putut fi actualizate. Se păstrează ultima configurare încărcată.' : 'Funcțiile opționale așteaptă încărcarea configurării firmei.'} <button type="button" onClick={() => void refresh()} className="font-semibold underline">Reîncearcă</button><details className="mt-1"><summary className="cursor-pointer text-[12px] underline">Detalii eroare</summary><p className="mt-1 break-words text-[12px]">{current.error.slice(0, 500)}</p></details></div>}
  </FeaturesContext.Provider>;
}
