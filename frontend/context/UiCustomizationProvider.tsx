"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { ganttUserIds } from '@/lib/appNavigation';
import { normalizeCustomization, userCustomization, type UiCustomization } from '@/lib/uiCustomization';

const UiContext = createContext({ preferences: normalizeCustomization(), ganttAllowed: false, loading: false, reload: async () => {} });
export function useUiCustomization() { return useContext(UiContext); }
export default function UiCustomizationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id as string | undefined;
  const activeUser = useRef(userId);
  const version = useRef(0);
  useEffect(() => { activeUser.current = userId; return () => { activeUser.current = undefined; }; }, [userId]);
  const [state, setState] = useState<{ userId?: string; preferences: UiCustomization; ganttAllowed: boolean }>({ preferences: normalizeCustomization(), ganttAllowed: false });
  const [loading, setLoading] = useState(false);
  const reload = useCallback(async () => {
    if (!userId) return;
    const requestVersion = ++version.current;
    const result = await pb.collection('app_settings').getList(1, 1, { fields: 'id,comenzi_defaults', requestKey: null });
    if (activeUser.current !== userId || requestVersion !== version.current) return;
    const next = { userId, preferences: userCustomization(result.items[0]?.comenzi_defaults, userId), ganttAllowed: ganttUserIds(result.items[0]?.comenzi_defaults).includes(userId) };
    setState(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    const refresh = () => { void reload().catch(() => {}).finally(() => { if (!disposed) setLoading(false); }); };
    void Promise.resolve().then(() => { if (!disposed) { setLoading(true); refresh(); } });
    pb.collection('app_settings').subscribe('*', refresh).then((off) => { if (disposed) off(); else unsubscribe = off; }).catch(() => {});
    window.addEventListener('ui-customization-updated', refresh);
    window.addEventListener('focus', refresh);
    return () => { disposed = true; unsubscribe?.(); window.removeEventListener('ui-customization-updated', refresh); window.removeEventListener('focus', refresh); };
  }, [userId, reload]);
  const value = useMemo(() => ({ ...(state.userId === userId ? state : { preferences: normalizeCustomization(), ganttAllowed: false }), loading, reload }), [state, userId, loading, reload]);
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}
