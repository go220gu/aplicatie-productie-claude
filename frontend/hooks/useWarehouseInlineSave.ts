"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { saveFingerprint } from '@/lib/saveFeedback';

export type WarehouseDraftRegistry = (key: string, check?: () => boolean) => void;
export default function useWarehouseInlineSave<T>(key: string, remote: T, persist: (value: T) => Promise<boolean>, register: WarehouseDraftRegistry, normalize: (value: T) => unknown = value => value) {
  const incoming = saveFingerprint(normalize(remote));
  const [state, setState] = useState({ value: remote, baseline: incoming, remote: incoming, saving: false, error: false });
  const signature = saveFingerprint(normalize(state.value)), dirty = signature !== state.baseline;
  if (!state.saving && incoming !== state.remote && (!dirty || incoming === signature)) {
    setState({ value: remote, baseline: incoming, remote: incoming, saving: false, error: false });
  }
  const current = useRef({ value: state.value, dirty, saving: state.saving });
  useLayoutEffect(() => { current.current = { value: state.value, dirty, saving: state.saving }; }, [state.value, dirty, state.saving]);
  const pending = useRef(false);
  const hasUnsaved = useCallback(() => current.current.dirty || pending.current, []);
  useEffect(() => { register(key, hasUnsaved); return () => register(key); }, [key, hasUnsaved, register]);
  const commit = async () => {
    if (pending.current || !current.current.dirty) return;
    pending.current = true;
    const snapshot = current.current.value;
    setState(previous => ({ ...previous, saving: true, error: false }));
    let success = false;
    try { success = await persist(snapshot); }
    catch { success = false; }
    finally {
      pending.current = false;
      setState(previous => ({ ...previous, baseline: success ? saveFingerprint(normalize(snapshot)) : previous.baseline, saving: false, error: !success }));
    }
  };
  const change = (value: T) => setState(previous => ({ ...previous, value, error: false }));
  return { value: state.value, baseline: state.baseline, dirty, saving: state.saving, error: state.error, change, commit };
}
