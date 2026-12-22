"use client";
import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import ProcurementNotesDialog from './ProcurementNotesDialog';
import { saveAprovizionareExtra, type AprovizionareExtra } from '@/lib/aprovizionareExtras';

export default function ProcurementOrderNotes({ orderId, label, value = '', canEdit, onSaved }: { orderId: string; label: string; value?: string; canEdit: boolean; onSaved: (extra: AprovizionareExtra) => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <button data-tour="procurement-order-notes" type="button" aria-label={`Observații comandă ${label}`} title={value.trim() ? `Observații comandă: ${value}` : 'Observații pentru întreaga comandă'} disabled={!canEdit} onClick={event => { event.stopPropagation(); setOpen(true); }} className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${value.trim() ? 'border-red-300 bg-red-100 text-red-700 hover:bg-red-200' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'} disabled:opacity-60`}><MessageSquareText size={14} /></button>
    {open && <ProcurementNotesDialog immediate title={`Comandă ${label}`} initialValue={value} onClose={() => setOpen(false)} onApply={async text => { const saved = await saveAprovizionareExtra(orderId, { observatii_comanda: text }); onSaved(saved); setOpen(false); }} />}
  </>;
}
