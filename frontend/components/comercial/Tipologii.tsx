"use client";
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { TIPOLOGII } from '@/lib/comercial';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import { Buton, Intrare } from '@/components/ui/Baza';

const simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const tipologiiFirma = (v: unknown): string[] => Array.isArray(v) && v.length ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : TIPOLOGII;
/** Listă derulantă cu alegere multiplă; cine are dreptul adaugă și scoate tipologii chiar de aici, pentru toată firma. */
export default function Tipologii({ alese, onSchimba }: { alese: string[]; onSchimba: (v: string[]) => void }) {
  const { setari, poate, reincarca } = useSetariFirma(), lista = tipologiiFirma(setari?.tipologii), [deschis, setDeschis] = useState(false), [cauta, setCauta] = useState(''), [editare, setEditare] = useState(false), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!deschis) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) { setDeschis(false); setEditare(false); setCauta(''); } }; document.addEventListener('pointerdown', f); document.addEventListener('keydown', f); return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', f); }; }, [deschis]);
  const nou = cauta.trim().slice(0, 60), exista = lista.some(t => simplu(t) === simplu(nou)), vizibile = [...lista, ...alese.filter(t => !lista.includes(t))].filter(t => simplu(t).includes(simplu(cauta)));
  const salveaza = async (v: string[]) => { if (!setari) return false; setOcupat(true); setEroare(''); try { await pb.collection('app_settings').update(setari.id, { tipologii: v }, { requestKey: null }); await reincarca(); return true; } catch { setEroare('Lista nu a putut fi salvată.'); return false; } finally { setOcupat(false); } };
  const adauga = async () => { if (nou && !exista && await salveaza([...lista, nou])) { onSchimba([...alese, nou]); setCauta(''); } };
  const comuta = (t: string) => onSchimba(alese.includes(t) ? alese.filter(x => x !== t) : [...alese, t]);
  return <div ref={ref} className="relative">
    <div className="flex gap-2"><button type="button" aria-haspopup="listbox" aria-expanded={deschis} aria-label="Tipologie" onClick={() => setDeschis(!deschis)} className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 border border-slate-300 bg-white px-3 py-2 text-left text-sm"><span className={`truncate ${alese.length ? 'text-slate-900' : 'text-slate-500'}`}>{alese.length ? alese.join(', ') : 'Alege una sau mai multe'}</span><ChevronDown size={16} className="shrink-0 text-slate-500"/></button>
      {poate('tipologii') && <Buton icon={Pencil} onClick={() => { setDeschis(true); setEditare(!editare || !deschis); }}>{editare && deschis ? 'Gata' : 'Editează'}</Buton>}</div>
    {deschis && <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
      <div className="flex gap-2"><Intrare autoFocus aria-label={editare ? 'Tipologie nouă' : 'Caută tipologie'} placeholder={editare ? 'Scrie o tipologie nouă' : 'Caută'} value={cauta} maxLength={60} onChange={e => setCauta(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (editare) void adauga(); else if (vizibile.length === 1) { comuta(vizibile[0]); setCauta(''); } } }}/>{editare && <Buton icon={Plus} fel="principal" ocupat={ocupat} disabled={!nou || exista} onClick={() => void adauga()}>Adaugă</Buton>}</div>
      {eroare && <p role="alert" className="mt-2 px-1 text-xs text-red-700">{eroare}</p>}
      <ul role="listbox" aria-multiselectable="true" aria-label="Tipologii" className="mt-2 max-h-64 overflow-y-auto">{vizibile.map(t => { const ales = alese.includes(t); return <li key={t} role="option" aria-selected={ales} className="flex items-center"><button type="button" onClick={() => comuta(t)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left text-sm hover:bg-slate-50"><span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${ales ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`}>{ales && <Check size={13}/>}</span><span className="truncate">{t}</span></button>{editare && lista.includes(t) && <button type="button" disabled={ocupat || lista.length < 2} aria-label={`Scoate ${t} din listă`} onClick={() => void salveaza(lista.filter(x => x !== t))} className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"><Trash2 size={15}/></button>}</li>; })}{!vizibile.length && <li className="px-2 py-4 text-center text-sm text-slate-500">Nicio tipologie cu acest nume.</li>}</ul>
      {editare && <p className="px-1 pt-2 text-xs text-slate-500">Modificările se văd la toată firma. Cererile vechi își păstrează tipologia.</p>}</div>}
    {alese.length > 1 && <div className="mt-2 flex flex-wrap gap-1.5">{alese.map(t => <button key={t} type="button" onClick={() => comuta(t)} aria-label={`Scoate ${t}`} className="inline-flex items-center gap-1 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">{t}<X size={12}/></button>)}</div>}
  </div>;
}
