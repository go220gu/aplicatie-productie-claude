"use client";
import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import type { PozaMontaj } from '@/lib/montaje';
import { mesajEroare } from '@/lib/apel';
import { Buton } from '@/components/ui/Baza';
import { Poza, pozaProtejata } from './Poze';

export type Atasat = { id: string; fisier: File; url: string };
export const ePoza = (f: File) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type);
/** Fișierele primite de la client sau simulările: se aleg, se trag aici sau se lipesc din clipboard. */
export function AtaseazaReferinte({ montaj, existente, noi, onAdauga, onScoate, onSterge }: { montaj?: string; existente: PozaMontaj[]; noi: Atasat[]; onAdauga: (f: File[]) => void; onScoate: (id: string) => void; onSterge: (id: string) => void }) {
  const ales = useRef<HTMLInputElement>(null), [peste, setPeste] = useState(false), pune = useRef(onAdauga); useEffect(() => { pune.current = onAdauga; });
  useEffect(() => { const f = (e: ClipboardEvent) => { const l = [...e.clipboardData?.files || []]; if (!l.length || e.defaultPrevented) return; const t = e.target as HTMLElement | null; if (t?.closest?.('[role="dialog"]') || t?.closest?.('input,textarea') && e.clipboardData?.getData('text')) return; e.preventDefault(); pune.current(l); }; window.addEventListener('paste', f); return () => window.removeEventListener('paste', f); }, []);
  const X1 = ({ nume, onClick }: { nume: string; onClick: () => void }) => <button type="button" aria-label={`Scoate ${nume}`} onClick={onClick} className="absolute right-1 top-1 rounded bg-white/90 p-1 text-slate-600 shadow-sm hover:text-red-600"><X size={14}/></button>;
  const cutie = (nume: string) => <span className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 bg-slate-50 p-2 text-center text-xs text-slate-600"><FileText size={22} className="text-slate-400"/><span translate="no" className="line-clamp-3 break-all">{nume}</span></span>;
  return <div onDragOver={e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setPeste(true); } }} onDragLeave={() => setPeste(false)} onDrop={e => { const l = [...e.dataTransfer.files]; setPeste(false); if (l.length) { e.preventDefault(); onAdauga(l); } }} className={`rounded-lg border border-dashed p-3 ${peste ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`}>
    {(existente.length > 0 || noi.length > 0) && <ul className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">{existente.map(p => <li key={p.id} className="relative overflow-hidden rounded-lg border border-slate-200">{p.foto ? <Poza cale={`${montaj}/${p.id}`} alt={p.nume || 'Poză de referință'} className="aspect-square w-full object-cover"/> : cutie(p.nume)}<X1 nume={p.nume} onClick={() => onSterge(p.id)}/></li>)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {noi.map(a => <li key={a.id} className="relative overflow-hidden rounded-lg border border-slate-200">{a.url ? <img src={a.url} alt={a.fisier.name} className="aspect-square w-full object-cover"/> : cutie(a.fisier.name)}<X1 nume={a.fisier.name} onClick={() => onScoate(a.id)}/></li>)}</ul>}
    <input ref={ales} type="file" multiple hidden onChange={e => { const l = [...e.target.files || []]; e.target.value = ''; if (l.length) onAdauga(l); }}/><div className="flex flex-wrap items-center gap-3"><Buton mic icon={Paperclip} onClick={() => ales.current?.click()}>Atașează fișiere</Buton><p className="min-w-0 flex-1 text-xs text-slate-500">Trage fișierele aici sau lipește o imagine copiată, cu Ctrl+V.</p></div></div>;
}
/** În fișa montajului: pozele se măresc, celelalte fișiere se descarcă. */
export function Referinte({ montaj, l, onMareste }: { montaj: string; l: PozaMontaj[]; onMareste: (p: PozaMontaj) => void }) {
  const [eroare, setEroare] = useState(''), descarca = async (p: PozaMontaj) => { setEroare(''); try { const u = URL.createObjectURL(await pozaProtejata(`${montaj}/${p.id}`)), a = document.createElement('a'); a.href = u; a.download = p.nume || 'fisier'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3); } catch (e) { setEroare(mesajEroare(e)); } }, poze = l.filter(p => p.foto), fisiere = l.filter(p => !p.foto);
  return <div className="space-y-3">{eroare && <p role="alert" className="text-sm text-red-700">{eroare}</p>}{poze.length > 0 && <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{poze.map(p => <li key={p.id}><button type="button" onClick={() => onMareste(p)} aria-label="Mărește poza de referință" className="block w-full overflow-hidden rounded-lg border border-slate-200"><Poza cale={`${montaj}/${p.id}`} alt={p.nume || 'Poză de referință'} className="aspect-square w-full object-cover"/></button></li>)}</ul>}
    {fisiere.length > 0 && <ul className="space-y-1.5">{fisiere.map(p => <li key={p.id}><button type="button" onClick={() => void descarca(p)} className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-slate-200 px-3 text-left text-sm font-medium text-indigo-700 hover:bg-slate-50"><FileText size={16} className="shrink-0 text-slate-400"/><span translate="no" className="min-w-0 truncate">{p.nume}</span></button></li>)}</ul>}</div>;
}
