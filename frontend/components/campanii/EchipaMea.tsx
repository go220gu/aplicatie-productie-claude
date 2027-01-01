"use client";
import { useMemo } from 'react';
import Link from 'next/link';
import { ChevronRight, Route } from 'lucide-react';
import { apel } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import type { VedereEchipa } from '@/lib/campanii/teren';
import { scurta } from '@/lib/montaje';
import { Avertizare, Card, Gol, Pagina, SeIncarca } from '@/components/ui/Baza';
import { canalCont } from './PozeTeren';
import Teren, { Bara } from './Teren';

type Rand = { id: string; echipa: string; titlu: string; client: string; semn: string; culoare: string; locatii: number; gata: number; prima: string };
const Semn = ({ x }: { x: { semn: string; culoare: string } }) => <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-base font-bold text-white" style={{ background: x.culoare }}>{x.semn}</span>;
/** Campaniile în care lucrează colegul autentificat și, pentru una, ecranul echipei. */
export default function EchipaMea({ id, echipa }: { id: string; echipa: string }) { return id ? <Una id={id} echipa={echipa}/> : <Lista/>; }
function Lista() {
  const { date, eroare } = useDate(() => apel<{ randuri: Rand[] }>('/api/campanii/mele'), [], '', 60000);
  return <Pagina titlu="Campaniile mele"><Avertizare ton="red">{eroare}</Avertizare>{!date ? !eroare && <SeIncarca/> : !date.randuri.length ? <Card><Gol icon={Route} titlu="Nicio campanie" text="Aici apar campaniile cu trasee acceptate în care ești pus într-o echipă."/></Card> : <ul className="grid gap-3 md:grid-cols-2">{date.randuri.map(x => <li key={x.id + x.echipa}><Link prefetch={false} href={`/campanii/teren?id=${x.id}&echipa=${x.echipa}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300"><Semn x={x}/><span className="min-w-0 flex-1"><span translate="no" className="block truncate text-sm font-semibold text-slate-900">{x.titlu}</span><span translate="no" className="block truncate text-sm text-slate-600">{x.client}</span><span className="mb-2 mt-1 block text-xs text-slate-500">{`${x.gata} din ${x.locatii}`} {x.locatii === 1 ? 'locație gata' : 'locații gata'}{x.prima && !x.gata && <> · plecare {scurta(x.prima)}</>}</span><Bara gata={x.gata} total={x.locatii}/></span><ChevronRight size={18} className="shrink-0 text-slate-400"/></Link></li>)}</ul>}</Pagina>;
}
function Una({ id, echipa }: { id: string; echipa: string }) {
  const canal = useMemo(() => canalCont(id), [id]), { date: v, eroare, incarcat, reincarca } = useDate(() => apel<VedereEchipa & { poate: boolean }>(`/api/campanii/${id}/echipa/${echipa}`), [], id + echipa, 45000), inapoi = { href: '/campanii/teren', nume: 'Campaniile mele' };
  if (!v) return <Pagina titlu="Campanie" inapoi={inapoi}>{incarcat ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>}</Pagina>;
  return <Pagina titlu={<span translate="no">{v.campanie}</span>} inapoi={inapoi} subtitlu={<span className="inline-flex items-center gap-2"><Semn x={v}/><span translate="no">{v.nume} · {v.client}</span></span>}><div className="mx-auto max-w-2xl">{eroare && <Avertizare>{eroare} Vezi ultimele date primite.</Avertizare>}{v.incheiata && <Avertizare ton="green">Campania este încheiată.</Avertizare>}<Teren v={v} canal={canal} lucreaza={v.poate && !v.incheiata} reincarca={reincarca}/></div></Pagina>;
}
