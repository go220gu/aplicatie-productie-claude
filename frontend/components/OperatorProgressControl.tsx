"use client";

import { useEffect, useRef, useState } from "react";
import OperationMilestoneSlider from '@/components/OperationMilestoneSlider';
import { anunta } from '@/components/ui/Anulare';

/** Bara din Mod Operator și din editarea lucrării: un click o mută și salvează, apoi se poate anula. */
export default function OperatorProgressControl({ progress, problem, status, disabled = false, onCommit, target, operationKey, nume = 'Progres', culoare, typographyRole = 'operatorProgress' }: {
  progress: number; problem: boolean; status: string; disabled?: boolean; compact?: boolean; onCommit: (value: number) => Promise<boolean | void>; target?: string; operationKey?: string; nume?: string; culoare?: string; typographyRole?: 'operatorProgress' | 'calendarProgress';
}) {
  const value = Math.max(0, Math.min(100, Number(progress) || 0));
  const [draft, setDraft] = useState<number | null>(null), [saving, setSaving] = useState(false), [error, setError] = useState("");
  const lucreaza = useRef(false), scrie = useRef(onCommit);
  useEffect(() => { scrie.current = onCommit; });
  const save = async (next: number, inapoi = false) => {
    if (lucreaza.current) { setDraft(null); return; }
    const inainte = value; lucreaza.current = true; setSaving(true); setError(""); setDraft(next);
    try {
      if (await scrie.current(next) === false) throw new Error("save failed");
      if (!inapoi) anunta(`Progres: ${inainte}% → ${next}%`, async () => { if (await scrie.current(inainte) === false) throw new Error('Anularea nu a reușit. Verifică și schimbă din nou.'); });
    } catch { setError("Progresul nu a putut fi salvat. Încearcă din nou."); }
    finally { lucreaza.current = false; setSaving(false); setDraft(null); }
  };
  return <div data-tour={typographyRole === "operatorProgress" ? "operator-progress" : undefined} aria-busy={saving} className="mb-2">
    <OperationMilestoneSlider tip={typographyRole} target={target} operationKey={operationKey} nume={nume} value={draft ?? value} disabled={disabled || status === "finished"} aria-label="Progresul operației"
      culoare={problem ? '#c2352b' : culoare || (status === 'paused' ? '#b7860b' : status === 'running' ? '#1f8a4c' : '#0d5f66')} onChange={setDraft} onCommit={v => void save(v)} onCancel={() => setDraft(null)}/>
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
  </div>;
}
