"use client";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { CalendarClock, Gauge, Layers } from 'lucide-react';
import type { ComandaTermen, OptiuniWidget } from '@/lib/acasa';
import { Dialog } from '@/components/ui/Baza';
import Cadru, { LipsaDate } from './Cadru';

type Reglabil = { nume: string; o: OptiuniWidget; optiuni: () => void };
export function Statusuri({ comenzi, definitii, indice, nume, optiuni }: Reglabil & { comenzi: { status: string }[]; definitii: { slug: string; nume: string; culoare: string }[]; indice: number }) {
  const l = definitii.map(s => ({ ...s, n: comenzi.filter(c => c.status === s.slug).length })).filter(s => s.n > 0), tot = l.reduce((s, x) => s + x.n, 0);
  return <Cadru nume={nume} icon={Layers} culoare="indigo" indice={indice} optiuni={optiuni} valoare={tot || undefined}>{!tot ? <LipsaDate>Nicio comandă deschisă.</LipsaDate> : <>
    <div className="widget-creste flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{l.map(s => <span key={s.slug} title={`${s.nume}: ${s.n}`} style={{ flexGrow: s.n, background: s.culoare }} className="min-w-1"/>)}</div>
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">{l.map(s => <li key={s.slug} className="flex items-center gap-2 text-sm"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.culoare }}/><span className="min-w-0 flex-1 truncate text-slate-700">{s.nume}</span><strong className="tabular-nums text-slate-900">{s.n}</strong></li>)}</ul></>}</Cadru>;
}
const zileRo = (z: string, scurt = false) => new Date(`${z}T12:00:00`).toLocaleDateString('ro-RO', scurt ? { weekday: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' }).replace('.', '');
const cod = (c: ComandaTermen) => c.ibee_id || c.numar || '';
/** Când mouse-ul stă pe o zi se vede ce se livrează atunci; un clic deschide lista, cu legături spre comenzi. */
export function Termene7({ zile, indice, nume, optiuni }: Reglabil & { zile: { zi: string; comenzi: ComandaTermen[] }[]; indice: number }) {
  const max = Math.max(1, ...zile.map(z => z.comenzi.length)), tot = zile.reduce((s, z) => s + z.comenzi.length, 0), des = zile.length > 7, foarte = zile.length > 14, [sus, setSus] = useState<{ i: number; x: number; y: number } | null>(null), [ales, setAles] = useState<string | null>(null), z = sus && zile[sus.i], deschisa = zile.find(x => x.zi === ales);
  const arata = (i: number) => (e: { currentTarget: HTMLElement }) => { const r = e.currentTarget.getBoundingClientRect(); setSus({ i, x: Math.min(window.innerWidth - 150, Math.max(150, r.left + r.width / 2)), y: r.top }); };
  useEffect(() => { if (!sus) return; const f = () => setSus(null); window.addEventListener('scroll', f, true); return () => window.removeEventListener('scroll', f, true); }, [sus]);
  return <Cadru nume={nume} icon={CalendarClock} culoare="orange" indice={indice} optiuni={optiuni} valoare={tot || undefined}>
    <ol className={`flex h-28 items-end ${foarte ? 'gap-px' : des ? 'gap-0.5' : 'gap-1.5'}`} onMouseLeave={() => setSus(null)}>{zile.map((z, i) => { const n = z.comenzi.length; return <li key={z.zi} className="h-full min-w-0 flex-1"><button type="button" disabled={!n} aria-label={`${zileRo(z.zi)}: ${n === 1 ? 'o comandă' : `${n} comenzi`}`} onMouseEnter={n ? arata(i) : () => setSus(null)} onFocus={arata(i)} onBlur={() => setSus(null)} onClick={() => { setSus(null); setAles(z.zi); }} className="flex h-full w-full flex-col items-center justify-end gap-1 !rounded-md disabled:cursor-default"><span className="text-xs font-semibold tabular-nums text-slate-800">{n || ''}</span><span className={`widget-urca block w-full max-w-9 rounded-t ${n ? sus?.i === i ? 'bg-orange-700' : i === 0 ? 'bg-orange-600' : 'bg-orange-400' : 'bg-slate-100'}`} style={{ height: n ? `${n / max * 60}%` : '3px', animationDelay: `${Math.min(i, 12) * 40}ms` }}/><span className={`h-4 whitespace-nowrap ${des ? 'text-[10px]' : 'text-[11px]'} ${i === 0 ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>{i === 0 ? 'azi' : foarte ? i % 5 ? '' : Number(z.zi.slice(8)) : des ? Number(z.zi.slice(8)) : zileRo(z.zi, true)}</span></button></li>; })}</ol>
    {!tot && <p className="mt-2 text-xs text-slate-500">Niciun termen în această perioadă.</p>}
    {z && z.comenzi.length > 0 && createPortal(<div role="tooltip" style={{ left: sus!.x, top: sus!.y - 6 }} className="pointer-events-none fixed z-[120] w-72 -translate-x-1/2 -translate-y-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xl"><p className="text-xs font-semibold capitalize text-slate-900">{zileRo(z.zi)}</p><ul className="mt-1.5 space-y-1.5">{z.comenzi.slice(0, 6).map(c => <li key={c.id} className="text-xs leading-snug text-slate-600"><strong className="font-semibold text-slate-800">{c.client}</strong> · {c.titlu}</li>)}</ul>{z.comenzi.length > 6 && <p className="mt-1.5 text-xs text-slate-500">și încă {z.comenzi.length - 6}</p>}</div>, document.body)}
    {deschisa && <Dialog titlu={`Termene ${zileRo(deschisa.zi)}`} onInchide={() => setAles(null)}><ul className="-mx-2">{deschisa.comenzi.map(c => <li key={c.id}><Link prefetch={false} href={`/comenzi/${c.id}`} className="block rounded-lg px-2 py-2 hover:bg-slate-50"><span className="block text-sm font-medium text-slate-900">{c.titlu}</span><span className="block text-xs text-slate-500">{[c.client, cod(c)].filter(Boolean).join(' · ')}</span></Link></li>)}</ul></Dialog>}</Cadru>;
}
export function Incarcare({ departamente, indice, calendar, nume, o, optiuni }: Reglabil & { departamente: { nume: string; lucrari: number }[]; indice: number; calendar: boolean }) {
  const max = departamente[0]?.lucrari || 1;
  return <Cadru nume={nume} icon={Gauge} culoare="orange" indice={indice} optiuni={optiuni} subsol={calendar ? <Link prefetch={false} href="/calendar" className="font-medium text-indigo-700 hover:underline">Deschide calendarul</Link> : undefined}>
    {!departamente.length ? <LipsaDate>Nimic planificat în următoarele {o.zile === '30' ? '30 de' : o.zile} zile.</LipsaDate> : <ul className="space-y-2.5">{departamente.slice(0, 7).map(x => <li key={x.nume}><div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate text-slate-800">{x.nume}</span><span className="shrink-0 tabular-nums text-slate-600">{x.lucrari} {x.lucrari === 1 ? 'lucrare' : 'lucrări'}</span></div><div className="mt-1 h-2 rounded-full bg-orange-100"><span className="widget-creste block h-full rounded-full bg-orange-500" style={{ width: `${x.lucrari / max * 100}%` }}/></div></li>)}</ul>}</Cadru>;
}
