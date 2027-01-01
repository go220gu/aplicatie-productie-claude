"use client";
import { ordoneaza, seGaseste } from '@/lib/cautare';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Building2, Crosshair, MapPin, Route, Star } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { apelHarta, normalizeaza, stareaHartii, type Rezultat } from '@/lib/harta';
import type { LibraryAddress } from '@/lib/transportProgram';

const ICON = { strada: Route, localitate: MapPin, firma: Building2, punct: Crosshair };
type Optiune = { cheie: string; titlu: string; detaliu: string; adresa: string; tip: 'proprie' | Rezultat['tip'] };
/** Adresă cu sugestii din librăria firmei și din harta instalată. Orice text scris de mână rămâne valabil. */
export function AddressAutocomplete({ value, onChange, placeholder = 'Stradă, număr, localitate', className = '', id, onBlur }: { value: string; onChange: (address: string) => void; placeholder?: string; className?: string; id?: string; onBlur?: () => void }) {
  const [query, setQuery] = useState(value), [ultima, setUltima] = useState(value), [open, setOpen] = useState(false), [library, setLibrary] = useState<LibraryAddress[]>([]), [gasite, setGasite] = useState<{ q: string; r: Rezultat[] }>({ q: '', r: [] }), [activ, setActiv] = useState(-1), wrapperRef = useRef<HTMLDivElement>(null), lista = useId();
  if (value !== ultima) { setUltima(value); setQuery(value); }
  const q = query.trim(), n = normalizeaza(q);
  useEffect(() => { if (!open) return; pb.collection('transport_address_library').getFullList<LibraryAddress>({ sort: 'alias', requestKey: null }).then(setLibrary).catch(() => setLibrary([])); }, [open]);
  useEffect(() => { if (!open || !q) return; const c = new AbortController(), t = setTimeout(() => { void stareaHartii().then(s => s.disponibila ? apelHarta<{ rezultate: Rezultat[] }>(`cauta?q=${encodeURIComponent(q)}`, undefined, c.signal).then(x => setGasite({ q, r: x.rezultate })) : undefined).catch(() => { /* sugestiile sunt opționale */ }); }, 180); return () => { clearTimeout(t); c.abort(); }; }, [q, open]);
  useEffect(() => { const f = (e: MouseEvent) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('click', f); return () => document.removeEventListener('click', f); }, []);
  const proprii: Optiune[] = n ? ordoneaza(library.filter(a => seGaseste(`${a.alias} ${a.adresa}`, q)), q, a => a.alias || a.adresa).slice(0, 5).map(a => ({ cheie: a.id, titlu: a.alias || a.adresa, detaliu: a.alias ? a.adresa : '', adresa: a.adresa, tip: 'proprie' })) : [], harta: Optiune[] = q ? gasite.r.map((r, i) => ({ cheie: `h${i}`, titlu: r.titlu, detaliu: r.tip === 'firma' ? r.adresa.replace(`${r.titlu}, `, '') : '', adresa: r.adresa, tip: r.tip })) : [], optiuni = [...proprii, ...harta], arata = open && optiuni.length > 0;
  const alege = (o: Optiune) => { onChange(o.adresa); setQuery(o.adresa); setOpen(false); setActiv(-1); };
  const taste = (e: React.KeyboardEvent) => { if (!arata) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActiv(a => (a + (e.key === 'ArrowDown' ? 1 : -1) + optiuni.length + (a < 0 && e.key === 'ArrowUp' ? 1 : 0)) % optiuni.length); } else if (e.key === 'Enter' && activ >= 0) { e.preventDefault(); alege(optiuni[activ]); } else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
  return <div ref={wrapperRef} className="relative">
    <input id={id} type="text" role="combobox" aria-expanded={arata} aria-controls={lista} aria-autocomplete="list" aria-activedescendant={activ >= 0 && arata ? `${lista}-${activ}` : undefined} value={query} onChange={e => { setQuery(e.target.value); setOpen(true); setActiv(-1); }} onFocus={() => setOpen(true)} onKeyDown={taste} onBlur={() => { if (q !== value) onChange(q); onBlur?.(); }} placeholder={placeholder} className={className} autoComplete="off"/>
    {arata && <ul id={lista} role="listbox" className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">{optiuni.map((o, i) => { const Icon = o.tip === 'proprie' ? Star : ICON[o.tip]; return <li key={o.cheie} id={`${lista}-${i}`} role="option" aria-selected={i === activ} onMouseDown={e => e.preventDefault()} onClick={() => alege(o)} onMouseEnter={() => setActiv(i)} className={`flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm ${i === activ ? 'bg-indigo-50' : ''} ${i === proprii.length && i ? 'border-t border-slate-100' : ''}`}><Icon size={15} className={`mt-0.5 shrink-0 ${o.tip === 'proprie' ? 'text-amber-500' : 'text-slate-400'}`} aria-hidden/><span className="min-w-0"><span className="block text-slate-800">{o.titlu}</span>{o.detaliu && <span className="block truncate text-xs text-slate-500">{o.detaliu}</span>}</span></li>; })}</ul>}
  </div>;
}
