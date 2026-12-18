"use client";
import { CheckCircle2, CircleAlert, LoaderCircle, X } from 'lucide-react';
export default function SaveFeedback({ dirty, saving, error, message, savedAt, cleanLabel = 'Fără modificări nesalvate', onDismiss }: {
  dirty: boolean; saving: boolean; error: string; message: string; savedAt: string | null; cleanLabel?: string; onDismiss?: () => void;
}) {
  const label = saving ? 'Se salvează…' : error ? 'Salvarea a eșuat' : dirty ? 'Modificări nesalvate' : savedAt ? `Salvat la ${new Date(savedAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}` : cleanLabel;
  return <div className="min-w-0 text-xs" data-save-feedback>
    <p role="status" className={`flex items-center gap-1.5 ${error ? 'text-rose-700' : dirty ? 'text-amber-700' : saving ? 'text-indigo-700' : 'text-slate-500'}`}>
      {saving ? <LoaderCircle size={13} className="animate-spin" /> : error || dirty ? <CircleAlert size={13} /> : <CheckCircle2 size={13} />}<span>{label}</span>
    </p>
    {(error || message) && <div role={error ? 'alert' : 'status'} className={`mt-1 flex items-start justify-between gap-2 rounded border px-2.5 py-2 ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-100 bg-emerald-50 text-emerald-800'}`}><span className="whitespace-pre-line break-words">{error || message}{!error && dirty ? ' Mai există modificări nesalvate.' : ''}</span>{onDismiss && <button type="button" aria-label="Închide mesajul de salvare" onClick={onDismiss} className="shrink-0 p-0.5"><X size={13} /></button>}</div>}
  </div>;
}
