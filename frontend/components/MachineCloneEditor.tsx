"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import ServerPathBrowseButton from "@/components/ServerPathBrowseButton";
import type { MachineCloneDraft } from "@/lib/machineClone";

export default function MachineCloneEditor({ initial, busy, readOnly, onSave, onClose }: {
  initial: MachineCloneDraft; busy: boolean; readOnly: boolean; onSave: (draft: MachineCloneDraft) => Promise<void>; onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const standalone = !!draft.source.order._standaloneTaskId;
  const disabled = busy || saving || readOnly;
  const change = (field: "title" | "details" | "serverPath" | "printServerPath" | "operatorDetails" | "start" | "end", value: string) => setDraft((current) => ({ ...current, [field]: value }));
  return createPortal(<div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4">
    <form role="dialog" aria-modal="true" aria-label="Editează copia pe departament" className="calendar-task-form max-h-[90dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onSubmit={async (event) => {
      event.preventDefault(); if (disabled) return;
      setSaving(true); setError("");
      try { await onSave(draft); onClose(); }
      catch (err) { setError(err instanceof Error ? err.message : "Copia nu a putut fi salvată."); }
      finally { setSaving(false); }
    }}>
      <h2 className="font-bold">Clonă · {draft.source.machine.nume} → {draft.machine.nume}</h2>
      <p className="text-xs text-slate-500">Originalul rămâne pe departamentul sursă. Copia se creează la salvare, cu progres 0%.</p>
      {standalone ? <>
        <label className="block text-sm">Titlu<input autoFocus required disabled={disabled} value={draft.title} onChange={(event) => change("title", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Detalii task<textarea rows={3} disabled={disabled} value={draft.details} onChange={(event) => change("details", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Adresă fișiere de producție<span className="mt-1 flex gap-2"><input disabled={disabled} value={draft.serverPath} onChange={(event) => change("serverPath", event.target.value)} className="min-w-0 flex-1 rounded border p-2 font-mono text-xs" /><ServerPathBrowseButton value={draft.serverPath} onSelect={(value) => change("serverPath", value)} disabled={disabled} label="Browse producție pentru clonă" /></span></label>
        <label className="block text-sm">Adresă fișiere de print<span className="mt-1 flex gap-2"><input disabled={disabled} value={draft.printServerPath} onChange={(event) => change("printServerPath", event.target.value)} className="min-w-0 flex-1 rounded border p-2 font-mono text-xs" /><ServerPathBrowseButton purpose="print" value={draft.printServerPath} onSelect={(value) => change("printServerPath", value)} disabled={disabled} label="Browse print pentru clonă" /></span></label>
      </> : <p className="text-sm text-slate-700">#{draft.source.order.ibee_id || draft.source.order.id} · {draft.source.order.client} · {draft.title}</p>}
      <label className="block text-sm">Detalii pentru operator<textarea autoFocus={!standalone} rows={4} maxLength={10000} disabled={disabled} value={draft.operatorDetails} onChange={(event) => change("operatorDetails", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">De la<input type="date" required disabled={disabled} value={draft.start} onChange={(event) => change("start", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
        <label className="block text-sm">Până la<input type="date" required min={draft.start} disabled={disabled} value={draft.end} onChange={(event) => change("end", event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={busy || saving} onClick={onClose}>Anulează</button><button type="submit" disabled={disabled} className="rounded bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-40">{saving || busy ? "Se salvează…" : "Salvează copia"}</button></div>
    </form>
  </div>, document.body);
}
