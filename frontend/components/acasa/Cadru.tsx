"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Settings2, type LucideIcon } from 'lucide-react';
import type { Culoare } from '@/lib/acasa';

const PLACA: Record<Culoare, string> = { indigo: 'bg-indigo-100 text-indigo-700', emerald: 'bg-emerald-100 text-emerald-700', orange: 'bg-orange-100 text-orange-700', teal: 'bg-teal-100 text-teal-700', violet: 'bg-violet-100 text-violet-700', sky: 'bg-sky-100 text-sky-700', amber: 'bg-amber-100 text-amber-800', rose: 'bg-rose-100 text-rose-700', slate: 'bg-slate-100 text-slate-600' };
const LINIE: Record<Culoare, string> = { indigo: 'bg-indigo-500', emerald: 'bg-emerald-500', orange: 'bg-orange-500', teal: 'bg-teal-500', violet: 'bg-violet-500', sky: 'bg-sky-500', amber: 'bg-amber-500', rose: 'bg-rose-500', slate: 'bg-slate-400' };
/** Același cadru pentru toate widgeturile: culoarea spune domeniul (verde bani, portocaliu producție, violet grafică, turcoaz livrări, albastru cereri). */
export default function Cadru({ nume, icon: Icon, culoare, valoare, actiuni, optiuni, children, indice = 0, subsol }: { optiuni?: () => void; nume: string; icon: LucideIcon; culoare: Culoare; valoare?: ReactNode; actiuni?: ReactNode; children: ReactNode; indice?: number; subsol?: ReactNode }) {
  return <section aria-label={nume} style={{ animationDelay: `${Math.min(indice, 10) * 45}ms` }} className="widget-intra group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition-shadow hover:shadow-card-hover">
    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${LINIE[culoare]}`}/>
    <header className="flex items-center gap-3 px-4 pb-2 pt-4"><span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none ${PLACA[culoare]}`}><Icon size={18}/></span><h2 className="min-w-0 flex-1 text-sm font-semibold leading-tight text-slate-800">{nume}</h2>{valoare !== undefined && <span className="text-xl font-bold tabular-nums text-slate-900">{valoare}</span>}{actiuni}{optiuni && <button type="button" aria-label={`Opțiuni: ${nume}`} title="Opțiuni" onClick={optiuni} className="-mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-800"><Settings2 size={15}/></button>}</header>
    <div className="min-w-0 flex-1 px-4 pb-4 pt-1">{children}</div>{subsol && <footer className="border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-xs text-slate-500">{subsol}</footer>}</section>;
}
/** Numărul crește o singură dată, la apariție; cine a cerut mai puțină mișcare îl vede direct. */
export function Cifra({ valoare, scrie = n => Math.round(n).toLocaleString('ro-RO') }: { valoare: number; scrie?: (n: number) => string }) {
  const [v, setV] = useState(valoare), pornit = useRef(false);
  useEffect(() => {
    if (pornit.current || !valoare || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(valoare); pornit.current = true; return; }
    pornit.current = true; let f = 0; const t0 = performance.now(), pas = (t: number) => { const x = Math.min(1, (t - t0) / 650); setV(valoare * (1 - (1 - x) ** 3)); if (x < 1) f = requestAnimationFrame(pas); }; f = requestAnimationFrame(pas); return () => { cancelAnimationFrame(f); setV(valoare); };
  }, [valoare]);
  return <>{scrie(v)}</>;
}
export const LipsaDate = ({ children }: { children: ReactNode }) => <p className="flex min-h-24 items-center justify-center px-2 text-center text-sm text-slate-500">{children}</p>;
