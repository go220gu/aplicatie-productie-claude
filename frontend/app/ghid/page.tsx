"use client";
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, ChevronLeft, ChevronRight, Printer, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { CAPITOLE, cautaGhid, FLUX, ROLURI_GHID } from '@/lib/ghid';
import { Buton, ButonLink, Card, Gol, Intrare, Pagina, SeIncarca } from '@/components/ui/Baza';

const GRUPURI = [...new Set(CAPITOLE.map(c => c.grup))];
export default function PaginaGhid() { return <Suspense fallback={<Pagina titlu="Ghidul aplicației"><SeIncarca/></Pagina>}><Ghid/></Suspense>; }

function Ghid() {
  const { user } = useAuth(), { can } = usePermissions(), router = useRouter(), params = useSearchParams(), roluri = (user?.roluri || []) as string[];
  const [text, setText] = useState(''), [etapa, setEtapa] = useState(0), [rolAles, setRol] = useState(''), capitolRef = useRef<HTMLElement>(null);
  const cerut = params.get('capitol') || '', capitol = CAPITOLE.find(c => c.id === cerut) || CAPITOLE[0], gasite = cautaGhid(text), indice = CAPITOLE.indexOf(capitol);
  const rol = ROLURI_GHID.find(r => r.id === (rolAles || ROLURI_GHID.find(x => roluri.includes(x.id))?.id)) || ROLURI_GHID[0], e = FLUX[etapa];
  const deschide = (id: string) => { router.replace(`/ghid?capitol=${id}`, { scroll: false }); capitolRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  // Venit dintr-un ghid pas cu pas: arată direct capitolul cerut.
  useEffect(() => { if (cerut) capitolRef.current?.scrollIntoView({ block: 'start' }); /* numai la deschidere */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const vede = (zona?: string) => !zona || can(zona) !== 'none';
  return <Pagina lat titlu="Ghidul aplicației" subtitlu="Cum circulă o lucrare, ce face fiecare rol și tot ce poți face în fiecare pagină." actiuni={<Buton icon={Printer} onClick={() => window.print()}>Tipărește capitolul</Buton>}>
    <div className="space-y-6">
      <Card className="print:hidden" titlu="Drumul unei lucrări" descriere="Apasă o etapă. Unele lucrări sar peste etape: o comandă introdusă direct începe de la „Comandă fermă”.">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">{FLUX.map((f, i) => <li key={f.id}><button type="button" aria-pressed={i === etapa} onClick={() => setEtapa(i)} className={`flex h-full w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${i === etapa ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i === etapa ? 'bg-indigo-600 text-white' : i < etapa ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</span><span className="min-w-0"><span className="block text-sm font-semibold text-slate-900">{f.nume}</span><span className="block text-xs text-slate-500">{f.cine}</span></span></button></li>)}</ol>
        <div className="mt-4 rounded-lg bg-slate-50 p-4" aria-live="polite"><h3 className="text-base font-semibold text-slate-900">{etapa + 1}. {e.nume}</h3><p className="mt-1.5 max-w-3xl text-sm text-slate-700">{e.text}</p><p className="mt-2 max-w-3xl text-sm text-slate-700"><strong className="font-semibold">Ce urmează:</strong> {e.rezultat}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Buton mic icon={ChevronLeft} disabled={!etapa} onClick={() => setEtapa(etapa - 1)}>Înapoi</Buton><Buton mic icon={ChevronRight} disabled={etapa === FLUX.length - 1} onClick={() => setEtapa(etapa + 1)}>Etapa următoare</Buton><Buton mic fel="discret" onClick={() => deschide(e.capitol)}>Citește capitolul „{CAPITOLE.find(c => c.id === e.capitol)?.nume}”</Buton></div></div>
      </Card>
      <Card className="print:hidden" titlu="O zi de lucru, pe rolul tău" descriere="Poți citi și ce fac ceilalți, ca să știi ce așteaptă de la tine.">
        <div role="tablist" aria-label="Roluri" className="flex flex-wrap gap-1.5">{ROLURI_GHID.map(r => <button key={r.id} type="button" role="tab" aria-selected={r === rol} onClick={() => setRol(r.id)} className={`rounded-lg px-3 py-1.5 text-sm ${r === rol ? 'bg-indigo-600 font-semibold text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{r.nume}</button>)}</div>
        <p className="mt-4 max-w-3xl text-sm text-slate-700">{rol.zi}</p>
        <ol className="mt-3 max-w-3xl space-y-2">{rol.pasi.map((p, i) => <li key={p} className="flex gap-3 text-sm text-slate-700"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">{i + 1}</span><span className="pt-0.5">{p}</span></li>)}</ol>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"><span className="text-xs text-slate-500">De citit:</span>{rol.capitole.map(id => { const c = CAPITOLE.find(x => x.id === id); return c && <button key={id} type="button" onClick={() => deschide(id)} className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50">{c.nume}</button>; })}</div>
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label="Capitole" className="rounded-xl border border-slate-200 bg-white p-3 print:hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          <label className="relative mb-2 block"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><Intrare type="search" aria-label="Caută în ghid" placeholder="Caută în ghid" className="!pl-9" value={text} onChange={x => setText(x.target.value)} onKeyDown={x => { if (x.key === 'Enter' && gasite[0]) { x.preventDefault(); deschide(gasite[0].id); } }}/></label>
          {text && !gasite.length && <p role="status" className="px-2 py-3 text-sm text-slate-500">Niciun capitol găsit.</p>}
          {(text ? [''] : GRUPURI).map(g => <div key={g} className="mb-2">{g && <p className="px-2 pb-1 pt-2 text-xs font-semibold text-slate-500">{g}</p>}<ul>{(text ? gasite : CAPITOLE.filter(c => c.grup === g)).map(c => <li key={c.id}><button type="button" aria-current={c === capitol ? 'page' : undefined} onClick={() => deschide(c.id)} className={`w-full rounded-lg px-2 py-1.5 text-left text-sm ${c === capitol ? 'bg-indigo-50 font-semibold text-indigo-700' : 'text-slate-700 hover:bg-slate-50'}`}>{c.nume}</button></li>)}</ul></div>)}
        </nav>
        {!capitol ? <Gol titlu="Alege un capitol"/> : <article ref={capitolRef} className="min-w-0 scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-8 print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 max-w-3xl"><p className="text-xs font-semibold text-indigo-700">{capitol.grup}</p><h2 className="mt-1 text-xl font-bold text-slate-900">{capitol.nume}</h2><p className="mt-2 text-sm text-slate-600">{capitol.rezumat}</p></div>{capitol.href && vede(capitol.zona) && <span className="print:hidden"><ButonLink href={capitol.href} icon={ArrowRight}>Deschide pagina</ButonLink></span>}</header>
          <ol className="mt-6 max-w-3xl space-y-5">{capitol.pasi.map(([t, d], i) => <li key={t} className="flex gap-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-600 text-xs font-bold text-white">{i + 1}</span><div><h3 className="pt-0.5 text-sm font-semibold text-slate-900">{t}</h3><p className="mt-1 text-sm leading-relaxed text-slate-700">{d}</p></div></li>)}</ol>
          {capitol.detalii.length > 0 && <section className="mt-8 max-w-3xl rounded-lg bg-slate-50 p-5 print:bg-white print:px-0"><h3 className="text-sm font-semibold text-slate-900">Bine de știut</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">{capitol.detalii.map(d => <li key={d}>{d}</li>)}</ul></section>}
          <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-5 print:hidden"><Buton mic icon={ChevronLeft} disabled={!indice} onClick={() => deschide(CAPITOLE[indice - 1].id)}>{CAPITOLE[indice - 1]?.nume || 'Primul capitol'}</Buton><Buton mic icon={ChevronRight} disabled={indice === CAPITOLE.length - 1} onClick={() => deschide(CAPITOLE[indice + 1].id)}>{CAPITOLE[indice + 1]?.nume || 'Ultimul capitol'}</Buton></footer>
        </article>}
      </div>
    </div>
  </Pagina>;
}
