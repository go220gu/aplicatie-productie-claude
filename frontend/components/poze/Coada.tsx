"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import { idRand, type LocGeo } from '@/lib/montaje';
import { reportPhoto } from '@/lib/operatorReportsClient';
import { pozaCuLoc, pozitiaCuAdresa, type AdresaLa } from '@/lib/pozaGeo';

export const idPoza = () => `${idRand()}${idRand()}`.slice(0, 15);
export type InCoada<F extends string> = { id: string; grup: string; faza: F; fisier: File; url: string; eroare: string; cuLoc: boolean; loc: LocGeo | null; la: number };
/** O poză cu geolocație făcută demult nu mai poate primi poziția de acum: omul a plecat poate de acolo. */
const PROASPATA = 3 * 60e3;
/** Pozele pleacă una câte una și rămân la rând și când omul schimbă pagina locației; ce nu s-a trimis așteaptă „Reîncearcă”. */
export function useCoada<F extends string>(urca: (x: InCoada<F>) => Promise<unknown>, dupa: () => Promise<unknown>, adresaLa: AdresaLa) {
  const [coada, setCoada] = useState<InCoada<F>[]>([]), [eroare, setEroare] = useState(''), lant = useRef<Promise<unknown>>(Promise.resolve()), urls = useRef(new Set<string>()), rest = coada.length;
  useEffect(() => { const u = urls.current; return () => { u.forEach(x => URL.revokeObjectURL(x)); }; }, []);
  useEffect(() => { if (!rest) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [rest]);
  const schimba = (id: string, x: Partial<InCoada<F>>) => setCoada(c => c.map(y => y.id === id ? { ...y, ...x } : y)), adresa = (f: File) => { const u = URL.createObjectURL(f); urls.current.add(u); return u; };
  const trimite = (l: InCoada<F>[]) => { for (const x of l) { schimba(x.id, { eroare: '' }); lant.current = lant.current.then(async () => { let y = x; try {
    if (y.cuLoc && !y.loc) { if (Date.now() - y.la > PROASPATA) throw Error('Poza a fost făcută de mai mult de 3 minute, iar poziția de acum poate fi alta. Renunță la ea și fă una nouă.'); const loc = await pozitiaCuAdresa(adresaLa), fisier = await pozaCuLoc(y.fisier, loc, new Date(y.la)); y = { ...y, loc, fisier, url: adresa(fisier) }; schimba(x.id, y); }
    await urca(y); await dupa(); setCoada(c => c.filter(z => z.id !== x.id)); } catch (e) { schimba(x.id, { eroare: mesajEroare(e) }); } }); } };
  /** `cuLoc`: poziția se ia imediat ce s-a făcut poza, înainte de trimitere. */
  const adauga = async (grup: string, faza: F, f: File[], cuLoc = false) => { if (!f.length) return; setEroare(''); const l: InCoada<F>[] = [], la = Date.now(); for (const x of f.slice(0, 30)) try { const fisier = cuLoc ? x : await reportPhoto(x); l.push({ id: idPoza(), grup, faza, fisier, url: adresa(fisier), eroare: '', cuLoc, loc: null, la }); } catch (e) { setEroare(mesajEroare(e)); } setCoada(c => [...c, ...l]); trimite(l); };
  return { coada, eroare, setEroare, adauga, trimite, renunta: (id: string) => setCoada(q => q.filter(y => y.id !== id)) };
}
export const dateLoc = (x: InCoada<string>) => x.loc ? { loc: x.loc, facuta_la: new Date(x.la).toISOString() } : {};
/** Un grup de poze cu butoanele lui; `children` sunt pozele deja trimise, fiecare un `li`. */
export function GrupPoze<F extends string>({ titlu, ajutor, butoane, numar, children, asteapta, trimite, renunta, tur }: { titlu: string; ajutor?: ReactNode; butoane?: ReactNode; numar: number; children: ReactNode; asteapta: InCoada<F>[]; trimite: (l: InCoada<F>[]) => void; renunta: (id: string) => void; tur?: string }) {
  return <section aria-label={titlu} data-tour={tur}><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">{titlu}{numar > 0 && <span className="ml-1.5 font-normal text-slate-500">{numar}</span>}</h3>{butoane}</div>{ajutor && <p className="-mt-1 mb-2 text-xs text-slate-500">{ajutor}</p>}
    {!numar && !asteapta.length ? <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">Nicio poză.</p> : <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{children}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {asteapta.map(x => <li key={x.id} className="relative overflow-hidden rounded-lg border border-slate-200"><img src={x.url} alt="Se trimite" className="aspect-square w-full object-cover opacity-50"/>{x.eroare ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/80 p-1 text-center"><span className="text-[12px] font-medium leading-tight text-red-700">Netrimisă</span><button type="button" title={x.eroare} onClick={() => trimite([x])} className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1.5 text-xs font-semibold text-white"><RotateCcw size={12}/>Reîncearcă</button><button type="button" aria-label="Renunță la poză" onClick={() => renunta(x.id)} className="absolute right-1 top-1 rounded bg-white p-1 text-slate-600"><X size={13}/></button></div> : <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-center text-[12px] text-white">{x.cuLoc && !x.loc ? 'Caută poziția…' : 'Se trimite…'}</span>}</li>)}</ul>}
    {[...new Set(asteapta.map(x => x.eroare).filter(Boolean))].map(e => <p key={e} role="alert" className="mt-2 text-xs text-red-700">{e}</p>)}</section>;
}
