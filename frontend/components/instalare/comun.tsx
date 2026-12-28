"use client";
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Copy, CornerLeftUp, Folder } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import { Avertizare, Buton, Dialog, Intrare, SeIncarca } from '@/components/ui/Baza';

export type Rasfoire = { cale: string; parinte: string | null; dosare: string[] };
export const uneste = (cale: string, nume: string) => !cale ? nume : /[\\/]$/.test(cale) ? cale + nume : cale + (cale.includes('\\') ? '\\' : '/') + nume;
/** Alegerea unui dosar de pe server, NAS sau cloud, cu posibilitatea de a scrie unul nou. */
export function AlegeDosar({ titlu, inceput = '', citeste, onAlege, onInchide, minim = '' }: { titlu: string; inceput?: string; citeste: (cale: string) => Promise<Rasfoire>; onAlege: (cale: string) => void; onInchide: () => void; minim?: string }) {
  const [r, setR] = useState<Rasfoire | null>(null), [eroare, setEroare] = useState(''), [nou, setNou] = useState(''), [ocupat, setOcupat] = useState(false);
  const mergi = useCallback(async (cale: string) => { setOcupat(true); setEroare(''); try { setR(await citeste(cale)); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } }, [citeste]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(() => mergi(inceput)); }, []);
  const ales = r ? nou.trim() ? uneste(r.cale, nou.trim()) : r.cale : '';
  return <Dialog titlu={titlu} descriere={<span className="break-all font-mono">{r?.cale || (r ? 'Alege de unde începi' : '')}</span>} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" disabled={!ales || (!!minim && !r?.cale)} onClick={() => onAlege(ales)}>{nou.trim() ? 'Folosește dosarul nou' : 'Alege acest dosar'}</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    {!r ? !eroare && <SeIncarca/> : <><div className={`max-h-72 overflow-y-auto rounded-lg border border-slate-200 ${ocupat ? 'opacity-50' : ''}`}>
      {r.parinte !== null && <button type="button" className="flex w-full items-center gap-2 border-b border-slate-100 px-3 py-2.5 text-left text-sm text-slate-500 hover:bg-slate-50" onClick={() => void mergi(r.parinte!)}><CornerLeftUp size={16}/>Înapoi</button>}
      {r.dosare.map(d => <button key={d} type="button" className="flex w-full items-center gap-2 border-b border-slate-100 px-3 py-2.5 text-left text-sm last:border-0 hover:bg-indigo-50" onClick={() => void mergi(uneste(r.cale, d))}><Folder size={16} className="shrink-0 text-amber-500"/><span className="min-w-0 flex-1 truncate">{d}</span><ChevronRight size={15} className="text-slate-300"/></button>)}
      {!r.dosare.length && <p className="px-3 py-6 text-center text-sm text-slate-500">Nu există alte dosare aici.</p>}</div>
      {(r.cale || !minim) && <Intrare aria-label="Dosar nou" placeholder="Dosar nou aici (opțional)" value={nou} onChange={e => setNou(e.target.value.replace(/[\\/:*?"<>|]/g, ''))}/>}{minim && !r.cale && <p className="text-xs text-slate-500">{minim}</p>}</>}
  </Dialog>;
}
/** Site-ul la care trimite un pas; se deschide separat, ca instrucțiunile să rămână pe ecran. */
export const Site = ({ la, children }: { la: string; children?: React.ReactNode }) => <a href={`https://${la}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900">{children || la}</a>;
export function DeCopiat({ text }: { text: string }) {
  const [copiat, setCopiat] = useState(false);
  return <span className="flex items-start justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2"><code className="min-w-0 select-all break-all text-xs text-slate-800">{text}</code><button type="button" aria-label="Copiază" className="shrink-0 text-xs font-medium text-indigo-700" onClick={() => { void navigator.clipboard?.writeText(text).then(() => setCopiat(true)); }}>{copiat ? 'Copiat' : <Copy size={14}/>}</button></span>;
}
export function Pasi({ children }: { children: React.ReactNode[] }) {
  return <ol className="space-y-3 text-sm text-slate-700">{children.map((c, i) => <li key={i} className="flex gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">{i + 1}</span><div className="min-w-0 flex-1 space-y-1.5">{c}</div></li>)}</ol>;
}
export function CardAlegere({ ales, onAlege, icon, titlu, text, eticheta, blocat }: { ales: boolean; onAlege: () => void; icon: React.ReactNode; titlu: string; text: React.ReactNode; eticheta?: React.ReactNode; blocat?: boolean }) {
  return <button type="button" role="radio" aria-checked={ales} aria-disabled={blocat} onClick={() => { if (!blocat) onAlege(); }} className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left ${ales ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500' : blocat ? 'cursor-default border-dashed border-slate-300 bg-slate-50' : 'border-slate-200 bg-white hover:border-indigo-300'}`}><span className={`rounded-lg p-2 ${ales ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{icon}</span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">{titlu}{eticheta}</span><span className="mt-1 block text-sm font-normal text-slate-500">{text}</span></span></button>;
}
