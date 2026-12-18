"use client";
import { useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { INVOICES_EVENT, type InvoiceRef } from '@/lib/mobileProcurement';
export async function mobileProcurementRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: signal || AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await response.json(); if (!response.ok) throw Object.assign(Error(value.error || 'Operațiunea nu a reușit.'), { status: response.status }); return value;
}
export function signalInvoices() { window.dispatchEvent(new Event(INVOICES_EVENT)); try { localStorage.setItem(INVOICES_EVENT, crypto.randomUUID()); } catch { /* Polling remains available. */ } }
export function useProcurementInvoices(orderId?: string) {
  const enabled = useAppFeature('procurementReceipts'), [invoices, setInvoices] = useState<Record<string, InvoiceRef[]>>({}), [error, setError] = useState('');
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    setInvoices({}); setError(''); if (!enabled || !orderId || !/^[a-z0-9]{15}$/.test(orderId)) return;
    let alive = true, generation = 0; const controller = new AbortController();
    const load = async () => { const token = ++generation; try { const result = await mobileProcurementRequest<Record<string, InvoiceRef[]>>(`/api/procurement-invoices?orderId=${orderId}`, undefined, controller.signal); if (alive && token === generation) { setInvoices(result); setError(''); } } catch (error) { if (alive && token === generation) setError((error as Error).message); } };
    const changed = () => { if (document.visibilityState === 'visible') void load(); }; refresh.current = changed; changed();
    const storage = (event: StorageEvent) => { if (event.key === INVOICES_EVENT) changed(); };
    window.addEventListener(INVOICES_EVENT, changed); window.addEventListener('focus', changed); window.addEventListener('storage', storage);
    return () => { alive = false; controller.abort(); refresh.current = () => {}; window.removeEventListener(INVOICES_EVENT, changed); window.removeEventListener('focus', changed); window.removeEventListener('storage', storage); };
  }, [orderId, enabled]);
  return { invoices, error, refresh: () => refresh.current() };
}
