"use client";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode, type SelectHTMLAttributes } from 'react';
import Link from 'next/link';
import { ChevronLeft, Loader2, X, type LucideIcon } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import GhidPagina from '@/components/GhidPagina';
import type { GhidPaginaId } from '@/lib/pageTours';

const TON: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700', blue: 'bg-blue-50 text-blue-700', amber: 'bg-amber-50 text-amber-800', orange: 'bg-orange-50 text-orange-800', violet: 'bg-violet-50 text-violet-700',
  sky: 'bg-sky-100 text-sky-800', yellow: 'bg-yellow-100 text-yellow-900', cyan: 'bg-cyan-50 text-cyan-800', green: 'bg-emerald-50 text-emerald-700', red: 'bg-red-50 text-red-700',
};
export type Ton = keyof typeof TON;
export function Eticheta({ ton = 'slate', children, punct = false }: { ton?: string; children: ReactNode; punct?: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${TON[ton] || TON.slate}`}>{punct && <span className="h-1.5 w-1.5 rounded-full bg-current"/>}{children}</span>;
}
const BUTON = { principal: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm', secundar: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50', discret: 'text-slate-600 hover:bg-slate-100', pericol: 'border border-red-200 bg-white text-red-700 hover:bg-red-50', succes: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm' };
type Fel = keyof typeof BUTON;
const clasa = (fel: Fel, mic?: boolean) => `inline-flex items-center justify-center gap-2 font-medium disabled:opacity-50 ${mic ? 'min-h-8 px-3 py-1.5 text-xs' : 'min-h-10 px-4 py-2 text-sm'} ${BUTON[fel]}`;
export function Buton({ fel = 'secundar', mic, icon: Icon, ocupat, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { fel?: Fel; mic?: boolean; icon?: LucideIcon; ocupat?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || ocupat} className={`${clasa(fel, mic)} ${className}`}>{ocupat ? <Loader2 size={mic ? 14 : 16} className="animate-spin"/> : Icon && <Icon size={mic ? 14 : 16}/>}{children}</button>;
}
export function ButonLink({ fel = 'secundar', mic, icon: Icon, href, children, ...p }: { fel?: Fel; mic?: boolean; icon?: LucideIcon; href: string; children: ReactNode; target?: string }) {
  return <Link prefetch={false} href={href} {...p} className={`${clasa(fel, mic)} rounded`}>{Icon && <Icon size={mic ? 14 : 16}/>}{children}</Link>;
}
export function Pagina({ titlu, subtitlu, inapoi, actiuni, children, sus, ghid, lat = false }: { titlu: ReactNode; ghid?: GhidPaginaId; subtitlu?: ReactNode; sus?: ReactNode; inapoi?: { href: string; nume: string }; actiuni?: ReactNode; children: ReactNode; lat?: boolean }) {
  return <div className="min-h-dvh bg-slate-50"><Sidebar/><main className="min-w-0 px-4 pb-16 pt-6 sm:px-8">
    <div className={`mx-auto ${lat ? 'max-w-[1600px]' : 'max-w-6xl'}`}>{sus}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-slate-900 pb-3"><div className="min-w-0">
        {inapoi && <Link prefetch={false} href={inapoi.href} className="mb-1 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-indigo-700"><ChevronLeft size={14}/>{inapoi.nume}</Link>}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"><h1 className="min-w-0 text-[26px] font-semibold leading-8 text-slate-900">{titlu}</h1>{subtitlu && <div className="text-sm text-slate-500">{subtitlu}</div>}{ghid && <span className="self-center"><GhidPagina id={ghid}/></span>}</div>
      </div>{actiuni && <div data-tour="pagina-actiuni" className="flex flex-wrap items-center gap-2">{actiuni}</div>}</header>
      {children}
    </div></main></div>;
}
export function Card({ titlu, descriere, actiuni, children, fara = false, ancora, className = '' }: { titlu?: ReactNode; ancora?: string; descriere?: ReactNode; actiuni?: ReactNode; children?: ReactNode; fara?: boolean; className?: string }) {
  return <section data-tour={ancora} className={`rounded-xl border border-slate-200 bg-white ${className}`}>
    {(titlu || actiuni) && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5"><div className="min-w-0"><h2 className="text-sm font-semibold text-slate-900">{titlu}</h2>{descriere && <p className="mt-0.5 text-xs text-slate-500">{descriere}</p>}</div>{actiuni && <div className="flex flex-wrap items-center gap-2">{actiuni}</div>}</div>}
    <div className={fara ? '' : 'p-5'}>{children}</div></section>;
}
export function Gol({ icon: Icon, titlu, text, actiune }: { icon?: LucideIcon; titlu: string; text?: ReactNode; actiune?: ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-10 text-center">{Icon && <span className="mb-3 rounded-xl bg-slate-100 p-3 text-slate-400"><Icon size={22}/></span>}<p className="text-sm font-semibold text-slate-700">{titlu}</p>{text && <p className="mt-1 max-w-md text-sm text-slate-500">{text}</p>}{actiune && <div className="mt-4">{actiune}</div>}</div>;
}
export function Avertizare({ ton = 'amber', children, onInchide }: { ton?: 'amber' | 'red' | 'blue' | 'green'; children: ReactNode; onInchide?: () => void }) {
  if (!children) return null;
  const c = { amber: 'border-amber-200 bg-amber-50 text-amber-900', red: 'border-red-200 bg-red-50 text-red-800', blue: 'border-blue-200 bg-blue-50 text-blue-900', green: 'border-emerald-200 bg-emerald-50 text-emerald-900' }[ton];
  return <div role={ton === 'red' ? 'alert' : 'status'} className={`mb-4 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${c}`}><div className="min-w-0">{children}</div>{onInchide && <button type="button" aria-label="Închide mesajul" onClick={onInchide}><X size={16}/></button>}</div>;
}
export const SeIncarca = ({ text = 'Se încarcă…' }: { text?: string }) => <p role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 size={18} className="animate-spin"/>{text}</p>;

const INTRARE = 'w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500';
export function Camp({ nume, ajutor, obligatoriu, children, className = '' }: { nume: ReactNode; ajutor?: ReactNode; obligatoriu?: boolean; children: ReactNode; className?: string }) {
  return <label className={`block min-w-0 ${className}`}><span className="mb-1.5 block text-xs font-semibold text-slate-700">{nume}{obligatoriu && <span className="text-red-600" aria-hidden="true"> *</span>}</span>{children}{ajutor && <span className="mt-1 block text-xs text-slate-500">{ajutor}</span>}</label>;
}
export const Intrare = ({ className = '', ...p }: ComponentProps<'input'>) => <input {...p} className={`${INTRARE} ${className}`}/>;
export const Text = ({ className = '', ...p }: ComponentProps<'textarea'>) => <textarea rows={3} {...p} className={`${INTRARE} ${className}`}/>;
export const Alegere = ({ className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${INTRARE} ${className}`}/>;
/** Alegere vizibilă, pentru puține opțiuni: se vede dintr-o privire ce este ales. */
export function Optiuni<T extends string>({ valoare, onSchimba, optiuni, eticheta }: { valoare: T; onSchimba: (v: T) => void; optiuni: readonly (readonly [T, string])[]; eticheta: string }) {
  return <div role="radiogroup" aria-label={eticheta} className="flex flex-wrap gap-2">{optiuni.map(([v, n]) => <button key={v} type="button" role="radio" aria-checked={valoare === v} onClick={() => onSchimba(v)} className={`min-h-9 border px-3 py-1.5 text-sm ${valoare === v ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>{n}</button>)}</div>;
}
/** Pornit sau oprit, cu efect imediat. */
export function Comutator({ pornit, onSchimba, eticheta, disabled }: { pornit: boolean; onSchimba: (v: boolean) => void; eticheta: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={pornit} aria-label={eticheta} title={eticheta} disabled={disabled} onClick={() => onSchimba(!pornit)} className={`relative inline-flex h-5 w-9 shrink-0 items-center !rounded-full disabled:opacity-50 ${pornit ? 'bg-indigo-600' : 'bg-slate-300'}`}><span className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${pornit ? 'translate-x-[1.125rem]' : 'translate-x-0.5'}`}/></button>;
}
export function Dialog({ titlu, descriere, onInchide, children, actiuni, lat = false }: { titlu: string; descriere?: ReactNode; onInchide: () => void; children?: ReactNode; actiuni?: ReactNode; lat?: boolean | 'mare' }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), inchide = useRef(onInchide);
  useEffect(() => { inchide.current = onInchide; }, [onInchide]);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} aria-labelledby={id} onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); inchide.current(); }} className={`m-auto max-h-[90dvh] w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-elevated backdrop:bg-slate-900/40 ${lat === 'mare' ? 'max-w-6xl' : lat ? 'max-w-3xl' : 'max-w-lg'}`}>
    <div className="flex max-h-[90dvh] flex-col"><header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 id={id} className="text-base font-semibold">{titlu}</h2>{descriere && <div className="mt-1 text-sm text-slate-500">{descriere}</div>}</div><button type="button" aria-label="Închide" onClick={onInchide} className="p-1 text-slate-400 hover:text-slate-700"><X size={18}/></button></header>
      {children && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>}{actiuni && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">{actiuni}</footer>}</div></dialog>;
}
export function Date2({ nume, children }: { nume: string; children: ReactNode }) { return <div className="min-w-0"><dt className="text-xs text-slate-500">{nume}</dt><dd className="mt-0.5 break-words text-sm font-medium text-slate-800">{children || '—'}</dd></div>; }
export const dataRo = (v?: string) => v ? new Date(v.replace(' ', 'T')).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const oraRo = (v?: string) => v ? new Date(v.replace(' ', 'T')).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
