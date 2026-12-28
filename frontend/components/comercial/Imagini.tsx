"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileText, ImagePlus, Trash2 } from 'lucide-react';
import { Buton } from '@/components/ui/Baza';

export type Imagine = { cheie: string; nume: string; url: string; mica?: string };
const E_IMAGINE = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;
export const LIMITA_FISIERE = 20;
/** Fișierele din clipboard nu au nume util; primesc unul după dată și oră. */
const cuNume = (f: File, i: number) => /^image\.\w+$/.test(f.name) || !f.name ? new File([f], `captura-${new Date().toLocaleString('sv-SE').replace(/[^\d]/g, '').slice(0, 14)}${i ? `-${i}` : ''}.${f.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'}`, { type: f.type }) : f;
/** Adăugare din calculator, prin tragere sau prin lipire: Ctrl+V oriunde în pagină, dacă în clipboard este o imagine. */
export default function Imagini({ lista, onAdauga, onSterge, ocupat }: { lista: Imagine[]; onAdauga?: (f: File[]) => void; onSterge?: (cheie: string) => void; ocupat?: boolean }) {
  const ref = useRef<HTMLInputElement>(null), adauga = useRef(onAdauga), [peste, setPeste] = useState(false), [mesaj, setMesaj] = useState(''), loc = useRef(0);
  useEffect(() => { adauga.current = onAdauga; loc.current = LIMITA_FISIERE - lista.length; }, [onAdauga, lista.length]);
  const pune = (f: File[]) => { const bune = f.filter(x => x.size > 0 && x.size <= 50 * 1048576).slice(0, loc.current).map(cuNume); setMesaj(bune.length < f.length ? `Unele fișiere nu au fost adăugate: cel mult ${LIMITA_FISIERE} fișiere, de cel mult 50 MB fiecare.` : ''); if (bune.length) adauga.current?.(bune); };
  const activ = !!onAdauga;
  useEffect(() => { if (!activ) return; const f = (e: ClipboardEvent) => { const x = [...e.clipboardData?.files || []]; if (x.length) { e.preventDefault(); pune(x); } }; window.addEventListener('paste', f); return () => window.removeEventListener('paste', f); }, [activ]);
  const lipeste = async () => { setMesaj(''); try { const f: File[] = []; for (const x of await navigator.clipboard.read()) { const tip = x.types.find(t => t.startsWith('image/')); if (tip) f.push(new File([await x.getType(tip)], '', { type: tip })); } if (f.length) pune(f); else setMesaj('În clipboard nu este o imagine.'); } catch { setMesaj('Apasă Ctrl+V ca să lipești imaginea.'); } };
  return <div onDragOver={e => { if (activ) { e.preventDefault(); setPeste(true); } }} onDragLeave={() => setPeste(false)} onDrop={e => { if (!activ) return; e.preventDefault(); setPeste(false); pune([...e.dataTransfer.files]); }} className={`rounded-xl ${activ ? 'border border-dashed p-3' : ''} ${peste ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`}>
    {lista.length > 0 && <ul className="mb-3 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2.5">{lista.map(x => <li key={x.cheie} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white"><a href={x.url} target="_blank" rel="noreferrer" title={x.nume}>{E_IMAGINE.test(x.nume)
      // eslint-disable-next-line @next/next/no-img-element -- fișier local sau din baza firmei, fără optimizare
      ? <img src={x.mica || x.url} alt={x.nume} className="h-24 w-full object-cover"/> : <span className="grid h-24 place-items-center bg-slate-50 text-slate-400"><FileText size={28}/></span>}<span className="block truncate px-2 py-1.5 text-xs text-slate-600">{x.nume}</span></a>{onSterge && <button type="button" disabled={ocupat} aria-label={`Șterge ${x.nume}`} onClick={() => onSterge(x.cheie)} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center bg-white/90 text-slate-600 shadow hover:text-red-600"><Trash2 size={14}/></button>}</li>)}</ul>}
    {activ && <div className="flex flex-wrap items-center gap-2"><Buton mic icon={ImagePlus} ocupat={ocupat} onClick={() => ref.current?.click()}>Adaugă imagini sau fișiere</Buton><Buton mic icon={ClipboardPaste} disabled={ocupat} onClick={() => void lipeste()}>Lipește din clipboard</Buton><span className="text-xs text-slate-500">sau trage-le aici</span><input ref={ref} type="file" multiple className="hidden" onChange={e => { pune([...e.target.files || []]); e.target.value = ''; }}/></div>}
    {mesaj && <p role="status" className="mt-2 text-xs text-amber-800">{mesaj}</p>}</div>;
}
/** Imagini alese, dar încă netrimise. */
export function useImaginiLocale(fisiere: File[]) {
  const lista = useMemo(() => fisiere.map((f, i) => ({ cheie: `${i}`, nume: f.name, url: URL.createObjectURL(f) })), [fisiere]);
  useEffect(() => () => lista.forEach(x => URL.revokeObjectURL(x.url)), [lista]); return lista;
}
