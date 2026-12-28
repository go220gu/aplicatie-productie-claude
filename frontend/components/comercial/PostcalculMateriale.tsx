"use client";
import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { useMaterialeComanda } from '@/hooks/useMaterialeComanda';
import { comercial, mesajEroare } from '@/lib/apel';
import { comparaMateriale, formatCantitate } from '@/lib/comercial';
import { Avertizare, Card, Gol, oraRo, SeIncarca } from '@/components/ui/Baza';

type Cerut = { postcalcul_cerut: boolean; postcalcul_cerut_la: string; expand?: { postcalcul_cerut_de?: { nume_complet?: string; name?: string } } };
/** Bifa prin care agentul sau directorul de producție cere postcalculul. */
export function CerePostcalcul({ comanda, blocat = false }: { comanda: string; blocat?: boolean }) {
  const { user } = useAuth(), roluri = (user?.roluri || []) as string[], poate = !blocat && ['admin', 'vanzari', 'productie'].some(r => roluri.includes(r)), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const { date, reincarca } = useDate(() => pb.collection('comenzi').getOne<Cerut>(comanda, { fields: 'id,postcalcul_cerut,postcalcul_cerut_la,expand', expand: 'postcalcul_cerut_de', requestKey: null }), ['comenzi'], comanda), de = date?.expand?.postcalcul_cerut_de;
  if (!date || (!poate && !date.postcalcul_cerut)) return null;
  return <div><label className={`inline-flex items-center gap-2 text-sm ${poate ? 'cursor-pointer' : ''}`}><input type="checkbox" className="h-4 w-4" disabled={!poate || ocupat} checked={!!date.postcalcul_cerut} onChange={e => { setOcupat(true); setEroare(''); void comercial(`comenzi/${comanda}/postcalcul-cere`, { cere: e.target.checked }).then(reincarca).catch(x => setEroare(mesajEroare(x))).finally(() => setOcupat(false)); }}/><span className="font-medium text-slate-800">Cer postcalcul</span>{date.postcalcul_cerut && <span className="text-xs text-slate-500">{[de?.nume_complet || de?.name, date.postcalcul_cerut_la && oraRo(date.postcalcul_cerut_la)].filter(Boolean).join(' · ')}</span>}</label>{eroare && <Avertizare ton="red">{eroare}</Avertizare>}</div>;
}
export default function PostcalculMateriale({ comanda, blocat = false }: { comanda: string; blocat?: boolean }) {
  const { date, eroare } = useMaterialeComanda(comanda), randuri = date ? comparaMateriale(date.estimate, date.necesar) : [];
  return <Card titlu="Postcalcul materiale" descriere="Ce s-a cerut la estimare față de ce s-a comandat pentru producție." fara actiuni={<CerePostcalcul comanda={comanda} blocat={blocat}/>}>
    {!date ? eroare ? <div className="p-5"><Avertizare ton="red">{eroare}</Avertizare></div> : <SeIncarca/> : !randuri.length ? <Gol icon={ClipboardCheck} titlu="Nu sunt încă materiale" text="Comparația apare după ce completezi estimarea sau necesarul de aprovizionare."/> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="text-right text-xs"><th className="px-5 py-2.5 text-left">Material</th><th className="px-3 py-2.5 text-left">Format</th><th className="px-3 py-2.5">Estimat</th><th className="px-3 py-2.5">Comandat</th><th className="px-5 py-2.5">Diferență</th></tr></thead><tbody className="divide-y divide-slate-100">{randuri.map(r => <tr key={r.cheie} className="text-right tabular-nums"><td className="px-5 py-2.5 text-left font-medium">{r.nume}</td><td className="px-3 py-2.5 text-left text-slate-600">{r.format}</td><td className="px-3 py-2.5">{r.estimat === null ? '—' : formatCantitate(r.estimat)}</td><td className="px-3 py-2.5">{r.comandat === null ? '—' : formatCantitate(r.comandat)}</td><td className={`px-5 py-2.5 font-medium ${r.diferenta === null ? 'text-amber-700' : r.diferenta > 0 ? 'text-red-700' : r.diferenta < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>{r.estimat === null ? 'Neprevăzut' : r.comandat === null ? 'Necomandat' : r.diferenta ? `${r.diferenta! > 0 ? '+' : ''}${formatCantitate(r.diferenta!)}` : 'La fel'}</td></tr>)}</tbody></table></div>}</Card>;
}
