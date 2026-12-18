"use client";
import { useState } from 'react';
import pb from '@/lib/pocketbase';
export default function QuickQuoteBnrRate({ onRate }: { onRate: (value: number) => void }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  return <div className="flex flex-wrap items-center gap-2 text-[11px]"><button type="button" disabled={busy} className="rounded border border-indigo-200 px-2 py-1 font-semibold text-indigo-700 disabled:opacity-40" onClick={async () => { setBusy(true); try { const response = await fetch('/api/quick-quotes/bnr', { headers: { Authorization: `Bearer ${pb.authStore.token}` } }); const value = await response.json(); if (!response.ok) throw new Error(value.error); if (!Number.isFinite(value.rate) || value.rate <= 0) throw new Error('Curs BNR invalid.'); onRate(value.rate); setMessage(`Preluat BNR: ${value.date} · ${value.rate} RON/EUR`); } catch (error) { setMessage(error instanceof Error ? error.message : 'Preluarea BNR a eșuat.'); } finally { setBusy(false); } }}>{busy ? 'Se preia…' : 'Sincronizează BNR'}</button>{message && <span role="status" className="text-slate-500">{message}</span>}</div>;
}
