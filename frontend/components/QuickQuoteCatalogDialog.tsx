"use client";

import { useState } from 'react';
import { parseSheetSize, type QuickRow, type QuoteCatalog } from '@/lib/quickQuotes';

export type QuoteCatalogCreation = { kind: 'process' | 'format'; itemId: string; row: QuickRow };
export type QuoteCatalogCreationValues = { name: string; unit: string; factor: number | null; price: number | null; currency: 'EUR' | 'RON' };
function formatFactor(name: string, unit: string): number | null {
  const size = parseSheetSize(name);
  if (size && /^(mp|m²|m2)$/i.test(unit)) return size.sheetWidth * size.sheetHeight / 1e6;
  return /^buc$/i.test(unit) ? 1 : null;
}
export default function QuickQuoteCatalogDialog({ creation, catalog, onSave, onClose }: { creation: QuoteCatalogCreation; catalog: QuoteCatalog; onSave: (values: QuoteCatalogCreationValues) => Promise<void>; onClose: () => void }) {
  const process = creation.kind === 'process', row = creation.row, material = catalog.materials.find(material => material.id === row.catalogId), baseUnit = material?.unitate_masura || '';
  const processCurrency = catalog.processCurrency || catalog.processes[0]?.moneda || 'RON';
  const [name, setName] = useState(process ? row.name : row.formatProposal?.name || ''), [unit, setUnit] = useState(row.unit || 'op');
  const [factor, setFactor] = useState<number | null>(formatFactor(row.formatProposal?.name || '', baseUnit) ?? row.formatProposal?.factor ?? null), [factorManual, setFactorManual] = useState(false);
  const [price, setPrice] = useState<number | null>(process && row.priceSource === 'manual' && row.currency === processCurrency ? row.price : null), [currency, setCurrency] = useState<'EUR' | 'RON'>('EUR');
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const close = () => { if (!saving) onClose(); };
  const input = 'mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400';
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-3 backdrop-blur-sm" onClick={close}><form role="dialog" aria-modal="true" aria-labelledby="quote-create-catalog" className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }} onSubmit={async event => {
    event.preventDefault(); setSaving(true); setError('');
    try { await onSave({ name, unit, factor, price, currency: process ? processCurrency : currency }); onClose(); }
    catch (error) { setError(error instanceof Error ? error.message : 'Înregistrarea nu a putut fi creată.'); }
    finally { setSaving(false); }
  }}><h2 id="quote-create-catalog" className="font-bold">{process ? 'Proces nou · Configurare servicii' : `Format nou · ${material?.nume || 'Material'}`}</h2><p className="text-xs leading-relaxed text-slate-500">Verifică propunerea înainte de creare. Nomenclatorul va fi verificat pentru duplicate. Un preț lăsat gol rămâne necunoscut.</p>
    <fieldset disabled={saving} className="space-y-3"><label className="block text-xs font-semibold">Denumire<input autoFocus required maxLength={200} aria-label={process ? 'Denumire proces nou' : 'Denumire format nou'} value={name} onChange={event => { setName(event.target.value); if (!factorManual) setFactor(formatFactor(event.target.value, baseUnit)); }} className={input} placeholder={process ? 'De exemplu: Laminare la rece' : 'De exemplu: 2000 x 1000 mm'} /></label>
      {process ? <label className="block text-xs font-semibold">UM proces<input required maxLength={30} aria-label="UM proces nou" value={unit} onChange={event => setUnit(event.target.value)} className={input} /></label> : <label className="block text-xs font-semibold">Factor conversie · {baseUnit} / format<input required type="number" min="0.000001" step="any" aria-label="Factor format nou" value={factor ?? ''} onChange={event => { setFactorManual(true); setFactor(event.target.value ? event.target.valueAsNumber : null); }} className={input} /><span className="mt-1 block text-[11px] font-normal text-slate-500">Un format conține acest număr de {baseUnit}. Pentru mp, dimensiunile în mm permit calculul automat al suprafeței.</span></label>}
      <div className="flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold">{process ? `Tarif ${processCurrency} / UM (opțional)` : 'Preț / format (opțional)'}<input type="number" min="0.000001" step="any" aria-label="Preț înregistrare nouă" value={price ?? ''} onChange={event => setPrice(event.target.value ? event.target.valueAsNumber : null)} className={input} /></label>{!process && <select aria-label="Monedă format nou" className="rounded-lg border px-2 py-2 text-sm" value={currency} onChange={event => setCurrency(event.target.value as 'EUR' | 'RON')}><option>EUR</option><option>RON</option></select>}</div>
      <p className="text-[11px] text-slate-500">Introdu un tarif verificat, fără TVA. {process ? `Tarifele proceselor sunt în ${processCurrency}, conform configurării existente.` : 'Fără preț propriu, formatul va folosi prețul materialului × factor, dacă sunt cunoscute.'}</p>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg border px-3 py-2 text-xs">Anulează</button><button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white">{saving ? 'Se creează…' : process ? 'Creează procesul' : 'Creează formatul'}</button></div>
    </fieldset></form></div>;
}
