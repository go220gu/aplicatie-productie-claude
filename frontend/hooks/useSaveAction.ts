"use client";
import { useCallback, useRef, useState } from 'react';

type Action = { key: string; label: string; persist: () => Promise<void> };
type FailedAction = Action & { error: string };

/** Feedback for independent immediate saves. Failed actions stay available for retry. */
export default function useSaveAction() {
  const running = useRef(new Set<number>()), failures = useRef(new Map<string, FailedAction>());
  const sequence = useRef(0), latest = useRef(new Map<string, number>());
  const [feedback, setFeedback] = useState({ saving: false, dirty: false, error: '', message: '', savedAt: null as string | null });
  const hasUnsaved = useCallback(() => running.current.size > 0 || failures.current.size > 0, []);
  const run = async (key: string, label: string, persist: () => Promise<void>) => {
    const ticket = ++sequence.current;
    latest.current.set(key, ticket);
    running.current.add(ticket); failures.current.delete(key);
    setFeedback(current => ({ ...current, saving: true, error: '', message: '' }));
    let success = false;
    try {
      await persist(); success = true;
    } catch (cause) {
      if (latest.current.get(key) === ticket) failures.current.set(key, { key, label, persist, error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      running.current.delete(ticket);
      const errors = Array.from(failures.current.values()).map(action => `${action.label}: ${action.error}`).join('\n');
      setFeedback(current => ({ saving: running.current.size > 0, dirty: failures.current.size > 0, error: errors, message: success && !errors ? `${label}: salvat.` : '', savedAt: success ? new Date().toISOString() : current.savedAt }));
    }
    return success;
  };
  const retry = async () => {
    for (const action of Array.from(failures.current.values())) await run(action.key, action.label, action.persist);
  };
  const clearMessage = () => setFeedback(current => ({ ...current, message: '' }));
  const clearFailure = (key: string) => {
    if (!failures.current.delete(key)) return;
    const error = Array.from(failures.current.values()).map(action => `${action.label}: ${action.error}`).join('\n');
    setFeedback(current => ({ ...current, dirty: failures.current.size > 0, error, message: '' }));
  };
  return { ...feedback, run, retry, hasUnsaved, clearMessage, clearFailure };
}
