"use client";
import { useCallback, useRef, useState } from 'react';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import type { ProcurementConflictData } from '@/lib/aprovizionareMerge';
import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';

type Change = AprovRow[] | ((rows: AprovRow[]) => AprovRow[]);
const signature = (rows: AprovRow[]) => JSON.stringify(rows);
const copy = (rows: AprovRow[]) => structuredClone(rows);

/** Keep the latest draft synchronous even when React batches several field events. */
export function useAprovizionareDraft(initial: AprovRow[] = [], protectNavigation = true) {
  const [rows, renderRows] = useState<AprovRow[]>(() => copy(initial));
  const rowsRef = useRef(rows);
  const baseline = useRef(signature(initial));
  const baseRows = useRef(copy(initial)), remoteRows = useRef(copy(initial));
  const [conflict, setConflict] = useState<ProcurementConflictData | null>(null);
  const pending = useRef(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [externalChange, setExternalChange] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const hasUnsaved = useCallback(() => pending.current > 0 || signature(rowsRef.current) !== baseline.current, []);
  useUnsavedChanges(() => protectNavigation && hasUnsaved());
  const setRows = useCallback((change: Change) => {
    const next = typeof change === 'function' ? change(rowsRef.current) : change;
    rowsRef.current = next;
    renderRows(next);
    setError('');
    return next;
  }, []);
  const acceptRemote = useCallback((remote: AprovRow[], stored = remote) => {
    const incoming = signature(remote);
    // Parent components may echo the displayed, price-enriched rows after loading.
    // Such an echo is not a new database baseline.
    if (!pending.current && signature(rowsRef.current) === baseline.current && incoming === baseline.current && stored === remote) return true;
    remoteRows.current = copy(stored);
    if (pending.current || signature(rowsRef.current) !== baseline.current) {
      if (incoming !== baseline.current && incoming !== signature(rowsRef.current)) setExternalChange(true);
      return false;
    }
    baseline.current = incoming;
    baseRows.current = copy(stored);
    rowsRef.current = copy(remote);
    renderRows(rowsRef.current);
    setExternalChange(false);
    return true;
  }, []);
  const save = async (persist: (snapshot: AprovRow[], base: AprovRow[]) => Promise<void>, snapshot = rowsRef.current) => {
    if (pending.current) return false;
    const captured = copy(snapshot);
    pending.current++; setSaving(true); setError(''); setMessage('');
    try {
      await persist(captured, copy(baseRows.current));
      baseline.current = signature(captured);
      baseRows.current = copy(captured); remoteRows.current = copy(captured);
      setConflict(null);
      setExternalChange(false);
      setSavedAt(new Date().toISOString());
      setMessage('Lista de materiale a fost salvată.');
      // Editing may have continued during the request. Never replace those edits.
      renderRows(rowsRef.current);
      return true;
    } catch (cause) {
      const concurrent = cause as { code?: string; remoteRows?: AprovRow[] };
      if (concurrent?.code === 'APROV_CONFLICT' && Array.isArray(concurrent.remoteRows)) {
        remoteRows.current = copy(concurrent.remoteRows);
        setExternalChange(true);
        setConflict({ base: copy(baseRows.current), local: copy(rowsRef.current), remote: copy(concurrent.remoteRows) });
      }
      setError(cause instanceof Error ? cause.message : 'Salvarea a eșuat.');
      return false;
    } finally { pending.current--; setSaving(pending.current > 0); }
  };
  const clearMessage = () => { setMessage(''); setError(''); };
  const compareRemote = () => setConflict({ base: copy(baseRows.current), local: copy(rowsRef.current), remote: copy(remoteRows.current) });
  const resolveConflict = (rows: AprovRow[]) => {
    if (!conflict || pending.current) return;
    baseRows.current = copy(conflict.remote); baseline.current = signature(conflict.remote);
    setRows(copy(rows)); setConflict(null); setExternalChange(false); setError('');
    setMessage('Lista combinată este în formular. Verifică și apasă „Salvează modificări”.');
  };
  return { rows, rowsRef, setRows, acceptRemote, save, saving, error, externalChange, savedAt, message, clearMessage, hasUnsaved,
    conflict, compareRemote, resolveConflict, closeConflict: () => setConflict(null),
    dirty: signature(rows) !== baseline.current };
}
