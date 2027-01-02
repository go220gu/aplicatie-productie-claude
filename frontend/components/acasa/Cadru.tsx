"use client";
import { createContext, useContext, useEffect, useRef, useState, type HTMLAttributes, type KeyboardEventHandler, type ReactNode } from 'react';
import { GripVertical, Settings2 } from 'lucide-react';

/** În rândul de cifre de sus, widgeturile „Ținta” și „Cursul” se arată restrâns. */
export const InCifre = createContext(false);
/** Pe Acasă, widgetul se mută tras de antet; mânerul servește tastaturii. */
export const Tragere = createContext<{ nume: string; legaManer: (e: HTMLElement | null) => void; attributes: object; listeners?: Record<string, unknown> } | null>(null);
function Maner({ lega, nume, atribute, laTasta }: { lega: (e: HTMLElement | null) => void; nume: string; atribute: object; laTasta?: KeyboardEventHandler<HTMLElement> }) {
  return <button type="button" ref={lega} {...atribute} onKeyDown={laTasta} aria-label={`Mută: ${nume}`} title="Trage pentru a muta widgetul" className="doar-hover -mr-1.5 grid h-7 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-slate-500 hover:bg-white hover:text-slate-900"><GripVertical size={15}/></button>;
}
/** Același cadru pentru toate widgeturile: titlu, linie, conținut. Butoanele apar la mouse. */
export default function Cadru({ nume, valoare, actiuni, optiuni, children, indice = 0, subsol }: { optiuni?: () => void; nume: string; valoare?: ReactNode; actiuni?: ReactNode; children: ReactNode; indice?: number; subsol?: ReactNode }) {
  const t = useContext(Tragere), cifra = useContext(InCifre), asculta = t?.listeners as HTMLAttributes<HTMLElement> | undefined;
  const butoane = <>{optiuni && <button type="button" aria-label={`Opțiuni: ${nume}`} title="Opțiuni" onClick={optiuni} className="doar-hover grid h-7 w-7 shrink-0 place-items-center rounded text-slate-500 hover:bg-white hover:text-slate-900"><Settings2 size={15}/></button>}</>;
  if (cifra) return <section aria-label={nume} className="widget cifra"><header className="flex h-6 items-center gap-1"><h2 className="min-w-0 flex-1 truncate text-sm font-normal text-slate-500">{nume}</h2>{actiuni}{butoane}</header>{children}</section>;
  return <section aria-label={nume} style={{ animationDelay: `${Math.min(indice, 10) * 45}ms` }} className="widget widget-intra flex min-w-0 flex-col">
    <header onMouseDown={asculta?.onMouseDown} onTouchStart={asculta?.onTouchStart} className={`flex min-h-10 items-center gap-1.5 border-b border-slate-300 ${t ? 'cursor-grab select-none' : ''}`}><h2 className="min-w-0 truncate text-[15px] font-semibold text-slate-900">{nume}</h2>{valoare !== undefined && <span className="text-[15px] tabular-nums text-slate-500">{valoare}</span>}<span className="flex-1"/>{butoane}{t && <Maner lega={t.legaManer} nume={t.nume} atribute={t.attributes} laTasta={asculta?.onKeyDown}/>}{actiuni && <span className="shrink-0 whitespace-nowrap">{actiuni}</span>}</header>
    <div className="min-w-0 flex-1 pt-3">{children}</div>{subsol && <footer className="pt-2.5 text-[13px] text-slate-500">{subsol}</footer>}</section>;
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
