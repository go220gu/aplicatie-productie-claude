"use client";
import { useMaterialeComanda } from '@/hooks/useMaterialeComanda';
import { formatCantitate, type RandMaterial } from '@/lib/comercial';
import { Avertizare, Card, Eticheta, SeIncarca } from '@/components/ui/Baza';

const STARI: Record<string, { nume: string; ton: string }> = { necomandat: { nume: 'De comandat', ton: 'amber' }, comandat: { nume: 'Comandat', ton: 'blue' }, stoc: { nume: 'În stoc', ton: 'green' } };
function Lista({ titlu, descriere, gol, randuri, stari = false }: { titlu: string; descriere: string; gol: string; randuri: RandMaterial[]; stari?: boolean }) {
  return <Card titlu={titlu} descriere={descriere} fara>{!randuri.length ? <p className="px-5 py-8 text-center text-sm text-slate-500">{gol}</p> : <div className="max-h-[32rem] overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0"><tr className="text-left text-xs"><th className="px-5 py-2.5">Material</th><th className="px-3 py-2.5 text-right">Cantitate</th>{stari && <th className="px-5 py-2.5">Stare</th>}</tr></thead><tbody className="divide-y divide-slate-100">{randuri.map(r => <tr key={r.cheie}><td className="px-5 py-2.5"><span className="block font-medium text-slate-900">{r.nume}</span><span className="text-xs text-slate-500">{[r.format, stari ? r.furnizor : r.articole.join(', ')].filter(Boolean).join(' · ')}</span></td><td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCantitate(r.cantitate)}</td>{stari && <td className="px-5 py-2.5"><Eticheta ton={(STARI[r.status!] || STARI.necomandat).ton}>{(STARI[r.status!] || STARI.necomandat).nume}</Eticheta></td>}</tr>)}</tbody></table></div>}</Card>;
}
/** Stânga: tot ce s-a estimat, pe toate articolele. Dreapta: tot ce este în aprovizionare. */
export default function MaterialeComanda({ comanda, dreapta }: { comanda: string; dreapta?: React.ReactNode }) {
  const { date, eroare } = useMaterialeComanda(comanda); if (!date) return eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>;
  return <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2"><Lista titlu="Materiale din estimare" descriere="Consumurile tuturor articolelor, adunate." gol="Estimarea nu are încă materiale." randuri={date.estimate}/>{dreapta || <Lista titlu="Materiale din aprovizionare" descriere="Necesarul trimis pentru producție." gol="Nu s-a trimis încă necesarul la aprovizionare." randuri={date.necesar} stari/>}</div>;
}
