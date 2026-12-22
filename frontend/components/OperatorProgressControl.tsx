"use client";

import { useEffect, useRef, useState } from "react";
import OperationMilestoneSlider from '@/components/OperationMilestoneSlider';

export default function OperatorProgressControl({ progress, problem, status, disabled = false, compact = false, onCommit, target, operationKey, typographyRole = 'operatorProgress' }: {
  progress: number; problem: boolean; status: string; disabled?: boolean; compact?: boolean; onCommit: (value: number) => Promise<boolean | void>; target?: string; operationKey?: string; typographyRole?: 'operatorProgress' | 'calendarProgress';
}) {
  const value = Math.max(0, Math.min(100, Number(progress) || 0));
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const editing = useRef(false), savingRef = useRef(false), latest = useRef(value), serverValue = useRef(value);
  serverValue.current = value;
  useEffect(() => { if (!editing.current && !savingRef.current) { setDraft(value); latest.current = value; } }, [value]);
  const save = async (next: number) => {
    if (disabled || status === "finished" || savingRef.current) return;
    editing.current = false;
    if (next === serverValue.current) return;
    savingRef.current = true; setSaving(true); setError("");
    latest.current = next; setDraft(next);
    try {
      if (await onCommit(next) === false) throw new Error("save failed");
    } catch { latest.current = serverValue.current; setDraft(serverValue.current); setError("Progresul nu a putut fi salvat. Încearcă din nou."); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const inactive = disabled || saving || status === "finished";
  return <div data-tour={typographyRole === "operatorProgress" ? "operator-progress" : undefined} className={compact ? "mb-1 rounded border bg-slate-50 px-2 py-1" : "mb-2 rounded border bg-slate-50 p-2"}>
    <div className={`flex justify-between ${compact ? 'text-[10px] font-semibold leading-3' : 'mb-1 text-xs font-bold'} ${problem ? "text-red-600" : ""}`}><span data-ui-type={typographyRole}>Progres</span><span data-ui-type={typographyRole} aria-live="polite">{draft}%{saving ? " · Se salvează…" : ""}</span></div>
    <OperationMilestoneSlider typographyRole={typographyRole} target={target} operationKey={operationKey} value={draft} disabled={inactive} aria-label="Progresul operației" aria-valuetext={`${draft}%`} style={{ accentColor: problem ? '#dc2626' : status === 'finished' ? '#2563eb' : status === 'paused' ? '#ca8a04' : '#16a34a' }}
      onPointerDown={() => { editing.current = true; }}
      onChange={(value) => { editing.current = true; latest.current = value; setDraft(latest.current); }}
      onPointerUp={() => { void save(latest.current); }}
      onPointerCancel={() => { editing.current = false; latest.current = serverValue.current; setDraft(serverValue.current); }}
      onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) void save(latest.current); }}
      onBlur={() => { if (editing.current) void save(latest.current); }} />
    {!compact && status !== "finished" && <div className="mt-1 flex justify-between"><button type="button" disabled={inactive || draft === 0} onClick={() => { void save(Math.max(0, latest.current - 10)); }} className="min-h-9 rounded border bg-white px-3 text-xs disabled:opacity-40">-10%</button><button type="button" disabled={inactive || draft === 100} onClick={() => { void save(Math.min(100, latest.current + 10)); }} className="min-h-9 rounded border bg-white px-3 text-xs disabled:opacity-40">+10%</button></div>}
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
  </div>;
}
