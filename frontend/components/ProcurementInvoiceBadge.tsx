"use client";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { ReceiptText, Trash2 } from 'lucide-react';
import pb from '@/lib/pocketbase';
import type { InvoiceRef } from '@/lib/mobileProcurement';
import { signalInvoices } from '@/hooks/useProcurementInvoices';
export default function ProcurementInvoiceBadge({ invoices }: { invoices: InvoiceRef[] }) {
  const [open, setOpen] = useState(false), [index, setIndex] = useState(0), [image, setImage] = useState(''), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState<string[]>([]), [deleting, setDeleting] = useState(false), [canDelete, setCanDelete] = useState(false), [linkedCount, setLinkedCount] = useState(0);
  const visible = invoices.filter(invoice => !removed.includes(invoice.id));
  const currentIndex = Math.min(index, Math.max(0, visible.length - 1));
  const id = visible[currentIndex]?.id;
  useEffect(() => {
    if (!open || !id) return; let alive = true, objectUrl = ''; const controller = new AbortController(); queueMicrotask(() => { if (alive) { setImage(''); setError(''); setCanDelete(false); setLinkedCount(0); } });
    fetch(`/api/procurement-invoices?id=${id}`, { headers: { Authorization: `Bearer ${pb.authStore.token}` }, cache: 'no-store', signal: controller.signal }).then(async response => { if (!response.ok) { const body = await response.json(); throw Error(body.error || 'Factura nu poate fi încărcată.'); } if(alive){setCanDelete(response.headers.get('X-Invoice-Can-Delete') === '1');setLinkedCount(Number(response.headers.get('X-Invoice-Linked-Materials')) || 1);} return response.blob(); }).then(blob => { if (alive) { objectUrl = URL.createObjectURL(blob); setImage(objectUrl); } }).catch(error => { if (alive) setError(error.message); });
    return () => { alive = false; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [open, id, attempt]);
  const remove = async () => {
    if (!id || deleting || !canDelete) return;
    if (!confirm(`Ștergi această factură? Imaginea va fi eliminată de la ${linkedCount > 1 ? `toate cele ${linkedCount} materiale asociate` : 'materialul asociat'}.`)) return;
    setDeleting(true);setError('');
    try {
      const response = await fetch(`/api/procurement-invoices?id=${id}`, {method:'DELETE',headers:{Authorization:`Bearer ${pb.authStore.token}`},signal:AbortSignal.timeout(30000)});
      const body = await response.json();if(!response.ok)throw Error(body.error || 'Factura nu a putut fi ștearsă.');
      setRemoved(previous=>[...previous,id]);setIndex(0);if(visible.length===1)setOpen(false);signalInvoices();
    }catch(error){setError((error as Error).message);}finally{setDeleting(false);}
  };
  if (!visible.length) return null;
  return <>
    <button type="button" aria-label="Vezi factura materialului" title={`${visible.length} facturi atașate`} onClick={event => {event.stopPropagation();setIndex(0);setOpen(true);}} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-emerald-300 bg-emerald-100 text-emerald-700"><ReceiptText size={15}/></button>
    {open && createPortal(<div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 p-3" onClick={()=>{if(!deleting)setOpen(false);}}>
      <section role="dialog" aria-modal="true" aria-label="Factura materialului" onClick={event=>event.stopPropagation()} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'&&!deleting)setOpen(false);}} className="flex max-h-[94dvh] w-full max-w-4xl flex-col rounded-lg bg-white p-3">
        <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <b>Factură {currentIndex+1}/{visible.length}</b>
          <div className="flex flex-wrap gap-2">
            {canDelete && <button type="button" disabled={deleting} onClick={()=>void remove()} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-sm text-red-700 disabled:opacity-50"><Trash2 size={14}/>{deleting?'Se șterge…':'Șterge factura'}</button>}
            {visible.length>1 && <><button type="button" disabled={deleting||!currentIndex} onClick={()=>setIndex(currentIndex-1)} className="rounded border px-3 py-1">←</button><button type="button" disabled={deleting||currentIndex>=visible.length-1} onClick={()=>setIndex(currentIndex+1)} className="rounded border px-3 py-1">→</button></>}
            <button type="button" autoFocus disabled={deleting} onClick={()=>setOpen(false)} className="rounded border px-3 py-1">Închide</button>
          </div>
        </header>
        {error && <p role="alert" className="p-2 text-sm text-red-700">{error} <button type="button" onClick={()=>setAttempt(value=>value+1)} className="underline">Reîncearcă</button></p>}
        {image?<Image unoptimized width={1600} height={2200} src={image} alt="Factura materialelor selectate" className="min-h-0 max-w-full object-contain"/>:!error&&<p role="status" className="p-4">Se încarcă factura…</p>}
      </section>
    </div>,document.body)}
  </>;
}
