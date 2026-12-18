"use client";

import { useRef, useState } from 'react';
import { quickQuoteText } from '@/lib/quickQuoteExports';
import type { QuickDraft, QuoteCatalog } from '@/lib/quickQuotes';

export default function QuickQuoteTextExport({ draft, catalog, onClose }: { draft: QuickDraft; catalog: QuoteCatalog; onClose: () => void }) {
  const [costs, setCosts] = useState(false), [status, setStatus] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(quickQuoteText(draft, catalog, costs)); setStatus('Text copiat. Îl poți lipi în email.'); }
    catch { area.current?.focus(); area.current?.select(); setStatus('Text selectat. Apasă Ctrl+C pentru copiere.'); }
  };
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-3 backdrop-blur-sm" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-labelledby="email-export-title" className="flex max-h-[90dvh] w-full max-w-3xl flex-col gap-4 rounded-xl bg-white p-5 shadow-xl" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <div className="flex items-center justify-between"><h2 id="email-export-title" className="font-bold">Text pentru email</h2><button type="button" onClick={onClose} aria-label="Închide textul pentru email" className="rounded-lg border px-3 py-1">Închide</button></div>
      <p className="text-xs text-slate-500">Descrierea și lista completă de materiale, procese și ambalare. Verifică propunerile înainte de trimitere.</p>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={costs} onChange={event => { setCosts(event.target.checked); setStatus(''); }} />Include costurile interne (doar pentru uz intern)</label>
      <textarea autoFocus ref={area} readOnly aria-label="Conținut pentru email" value={quickQuoteText(draft, catalog, costs)} className="min-h-[240px] flex-1 resize-y rounded-lg border p-3 text-sm leading-relaxed" rows={18} />
      <div className="flex items-center justify-between gap-3"><p role="status" className="text-xs text-indigo-700">{status}</p><button type="button" onClick={() => void copy()} className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Copiază textul</button></div>
    </section>
  </div>;
}
