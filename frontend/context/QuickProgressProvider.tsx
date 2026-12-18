"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature, useAppFeatures } from '@/context/AppFeaturesProvider';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import type { QuickProgressInput } from '@/lib/calendarQuickProgress';
import { workflowDummyLabel } from '@/lib/workflows';

type Context = { allowed: boolean; busy: boolean; cycle: (input: QuickProgressInput) => Promise<void> };
const QuickContext = createContext<Context>({ allowed: false, busy: false, cycle: async () => {} });
export const useQuickProgress = () => useContext(QuickContext);
export default function QuickProgressProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth(), actor = String(user?.id || ''), enabled = useAppFeature('calendarOperationEditing');
  const { runtime } = useAppFeatures();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState({ actor: '', text: '', error: false });
  const lock = useRef(false);
  const allowed = enabled && runtime?.quickAccess?.allowed === true;
  const cycle = useCallback(async (input: QuickProgressInput) => {
    if (!allowed || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const result = await workflowRequest<{ progress?: number; dummyState?: string; restored?: boolean; warning?: string }>({ action: 'quickCycle', ...input, requestId: crypto.randomUUID().replaceAll('-', '').slice(0, 15) });
      signalWorkflow([input.target]);
      setMessage({ actor, error: !!result.warning, text: result.warning || (result.dummyState ? `DUMMY: ${workflowDummyLabel(result.dummyState)}` : `Progres salvat: ${result.progress ?? '—'}%${result.restored ? ' · starea inițială restabilită' : ''}`) });
    } catch (error) { signalWorkflow([input.target]); setMessage({ actor, error: true, text: error instanceof Error ? error.message : 'Progresul nu a putut fi modificat.' }); }
    finally { lock.current = false; setBusy(false); }
  }, [allowed, actor]);
  const contextValue = useMemo(() => ({ allowed, busy, cycle }), [allowed, busy, cycle]);
  return <QuickContext.Provider value={contextValue}>{children}{message.actor === actor && message.text && <div role={message.error ? 'alert' : 'status'} className={`fixed bottom-3 left-3 z-[260] flex max-w-sm items-start gap-3 rounded-lg border bg-white p-3 text-xs shadow-lg ${message.error ? 'border-amber-300 text-amber-900' : 'border-emerald-200 text-emerald-800'}`}><span>{message.text}</span><button type="button" aria-label="Închide mesajul de progres" onClick={() => setMessage({ actor, text: '', error: false })}>×</button></div>}</QuickContext.Provider>;
}
