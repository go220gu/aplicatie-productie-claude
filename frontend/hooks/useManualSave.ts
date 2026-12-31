"use client";
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { saveFingerprint } from '@/lib/saveFeedback';

type SaveTicket = { scope: string; signature: string; sequence: number };
type State = { scope: string; baseline: string | null; saving: boolean; error: string; message: string; savedAt: string | null };
export default function useManualSave(value: unknown, scope: string, enabled = true) {
  const signature = saveFingerprint(value), latest = useRef({ scope, signature, enabled });
  useLayoutEffect(() => { latest.current = { scope, signature, enabled }; }, [scope, signature, enabled]);
  const [state, setState] = useState<State>({ scope, baseline: enabled ? signature : null, saving: false, error: '', message: '', savedAt: null });
  const baseline = useRef<{ scope: string; signature: string } | null>(null), inFlight = useRef<SaveTicket | null>(null), sequence = useRef(0);
  // Reset when another record finishes loading, before rendering its save indicator.
  if (enabled && (state.scope !== scope || state.baseline === null)) {
    setState({ scope, baseline: signature, saving: false, error: '', message: '', savedAt: null });
  }
  useLayoutEffect(() => {
    if (enabled && state.baseline !== null) baseline.current = { scope: state.scope, signature: state.baseline };
  }, [enabled, state.scope, state.baseline]);
  const dirty = enabled && state.scope === scope && state.baseline !== null && state.baseline !== signature;
  const hasChanges = useCallback(() => latest.current.enabled && baseline.current?.scope === latest.current.scope && baseline.current.signature !== latest.current.signature, []);
  const isSaving = useCallback(() => inFlight.current?.scope === latest.current.scope, []);
  const begin = (override?: unknown): SaveTicket | null => {
    if (inFlight.current?.scope === scope) return null;
    const ticket = { scope, signature: override === undefined ? signature : saveFingerprint(override), sequence: ++sequence.current };
    inFlight.current = ticket;
    setState(current => ({ ...current, scope, saving: true, error: '', message: '' })); return ticket;
  };
  const saved = (ticket: SaveTicket, message = 'Salvat.') => {
    if (inFlight.current?.sequence !== ticket.sequence) return;
    inFlight.current = null;
    if (latest.current.scope !== ticket.scope) return;
    baseline.current = { scope: ticket.scope, signature: ticket.signature };
    setState({ scope: ticket.scope, baseline: ticket.signature, saving: false, error: '', message, savedAt: new Date().toISOString() });
  };
  const failed = (ticket: SaveTicket | null, error: unknown) => {
    if (ticket && inFlight.current?.sequence !== ticket.sequence) return;
    if (ticket) inFlight.current = null;
    if (ticket && latest.current.scope !== ticket.scope) return;
    setState(current => ({ ...current, scope, saving: false, message: '', error: error instanceof Error ? error.message : String(error) }));
  };
  /** Un câmp schimbat de altcineva pe server intră în reperul formularului, ca să nu apară drept modificare nesalvată a acestui utilizator. */
  const preia = useCallback((camp: string, valoare: unknown) => setState(current => { if (current.baseline === null) return current; const x = JSON.parse(current.baseline); return x && typeof x === 'object' && camp in x ? { ...current, baseline: saveFingerprint({ ...x, [camp]: valoare }) } : current; }), []);
  const clearMessage = () => setState(current => ({ ...current, error: '', message: '' }));
  return { dirty, hasChanges, isSaving, saving: state.scope === scope && state.saving, error: state.scope === scope ? state.error : '', message: state.scope === scope ? state.message : '', savedAt: state.scope === scope ? state.savedAt : null, begin, saved, failed, preia, clearMessage };
}
