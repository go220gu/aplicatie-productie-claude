"use client";
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { linkNavigare } from '../lib/hartaText';
import { MapPin, Navigation, Map } from 'lucide-react';
const MapAddress = dynamic(() => import('./Harta').then(module => module.MapAddress), { ssr: false, loading: () => <p className="p-4 text-sm text-slate-500">Se încarcă harta…</p> });
export const surveyDirectionsUrl = (address: string) => linkNavigare(address, true);

export default function SurveyAddress({ address, onChange, disabled }: { address: string; onChange?: (address: string) => void; disabled?: boolean }) {
  const [preview, setPreview] = useState('');
  if (!onChange && !address.trim()) return null;
  return <section data-tour="address" aria-label="Locația releveului" className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
    {onChange ? <label className="block text-xs font-medium"><span className="mb-1 flex items-center gap-1"><MapPin size={14} />Adresă completă · opțional</span><input aria-label="Adresa completă a releveului" disabled={disabled} maxLength={1000} value={address} onChange={event => onChange(event.target.value)} placeholder="Stradă, număr, localitate, județ · detalii de acces" className="w-full rounded-md border bg-white px-3 py-2 text-sm" /></label> : <a className="flex items-start gap-2 text-sm font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-4" href={surveyDirectionsUrl(address)} target="_blank" rel="noopener noreferrer"><MapPin size={17} className="mt-0.5 shrink-0" /><span className="whitespace-pre-wrap break-words">{address}</span></a>}
    <div className="flex flex-wrap gap-2 text-xs"><button type="button" disabled={disabled || !address.trim()} onClick={() => setPreview(preview === address.trim() ? '' : address.trim())} className="inline-flex items-center gap-1 rounded border bg-white px-2 py-2 disabled:opacity-40"><Map size={14} />{preview === address.trim() && preview ? 'Ascunde harta' : preview ? 'Actualizează harta' : 'Arată pe hartă'}</button>{address.trim() && <a href={surveyDirectionsUrl(address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-2 font-semibold text-indigo-700"><Navigation size={14} />Indicații de orientare</a>}</div>
    {preview && <MapAddress address={preview} onPunct={onChange && !disabled ? a => { onChange(a); setPreview(a); } : undefined} className="h-64 w-full overflow-hidden rounded-lg border" />}
  </section>;
}
