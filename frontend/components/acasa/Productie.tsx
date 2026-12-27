"use client";
import Link from 'next/link';
import { CalendarClock, Gauge, Layers } from 'lucide-react';
import Cadru, { LipsaDate } from './Cadru';

export function Statusuri({ comenzi, definitii, indice }: { comenzi: { status: string }[]; definitii: { slug: string; nume: string; culoare: string }[]; indice: number }) {
  const l = definitii.map(s => ({ ...s, n: comenzi.filter(c => c.status === s.slug).length })).filter(s => s.n > 0), tot = l.reduce((s, x) => s + x.n, 0);
  return <Cadru nume="Comenzi pe statusuri" icon={Layers} culoare="indigo" indice={indice} valoare={tot || undefined}>{!tot ? <LipsaDate>Nicio comandă deschisă.</LipsaDate> : <>
    <div className="widget-creste flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">{l.map(s => <span key={s.slug} title={`${s.nume}: ${s.n}`} style={{ flexGrow: s.n, background: s.culoare }} className="min-w-1"/>)}</div>
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">{l.map(s => <li key={s.slug} className="flex items-center gap-2 text-sm"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.culoare }}/><span className="min-w-0 flex-1 truncate text-slate-700">{s.nume}</span><strong className="tabular-nums text-slate-900">{s.n}</strong></li>)}</ul></>}</Cadru>;
}
export function Termene7({ zile, indice }: { zile: { zi: string; comenzi: number }[]; indice: number }) {
  const max = Math.max(1, ...zile.map(z => z.comenzi)), tot = zile.reduce((s, z) => s + z.comenzi, 0), d = (z: string) => new Date(`${z}T12:00:00`);
  return <Cadru nume="Termene în următoarele 7 zile" icon={CalendarClock} culoare="orange" indice={indice} valoare={tot || undefined}>
    <ol className="flex h-28 items-end gap-1.5">{zile.map((z, i) => <li key={z.zi} title={`${d(z.zi).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })}: ${z.comenzi}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"><span className="text-xs font-semibold tabular-nums text-slate-800">{z.comenzi || ''}</span><span className={`widget-urca block w-full max-w-9 rounded-t ${z.comenzi ? i === 0 ? 'bg-orange-600' : 'bg-orange-400' : 'bg-slate-100'}`} style={{ height: z.comenzi ? `${z.comenzi / max * 60}%` : '3px', animationDelay: `${i * 40}ms` }}/><span className={`text-[11px] ${i === 0 ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>{i === 0 ? 'azi' : d(z.zi).toLocaleDateString('ro-RO', { weekday: 'short' }).replace('.', '')}</span></li>)}</ol>
    {!tot && <p className="mt-2 text-xs text-slate-500">Niciun termen în această perioadă.</p>}</Cadru>;
}
export function Incarcare({ departamente, indice, calendar }: { departamente: { nume: string; lucrari: number }[]; indice: number; calendar: boolean }) {
  const max = departamente[0]?.lucrari || 1;
  return <Cadru nume="Încărcarea departamentelor" icon={Gauge} culoare="orange" indice={indice} subsol={calendar ? <Link prefetch={false} href="/calendar" className="font-medium text-indigo-700 hover:underline">Deschide calendarul</Link> : undefined}>
    {!departamente.length ? <LipsaDate>Nimic planificat în următoarele 7 zile.</LipsaDate> : <ul className="space-y-2.5">{departamente.slice(0, 7).map(x => <li key={x.nume}><div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate text-slate-800">{x.nume}</span><span className="shrink-0 tabular-nums text-slate-600">{x.lucrari} {x.lucrari === 1 ? 'lucrare' : 'lucrări'}</span></div><div className="mt-1 h-2 rounded-full bg-orange-100"><span className="widget-creste block h-full rounded-full bg-orange-500" style={{ width: `${x.lucrari / max * 100}%` }}/></div></li>)}</ul>}</Cadru>;
}
