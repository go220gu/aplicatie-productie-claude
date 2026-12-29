"use client";
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import { Avertizare, Buton, Card, Intrare, SeIncarca } from '@/components/ui/Baza';

export type ListaAcces = { users: { id: string; name: string }[]; ids: string[]; revision?: number };
/** Aceeași listă de colegi cu bife, oriunde se alege cine vede sau cine primește ceva. */
export default function AccesColegi({ titlu, descriere, gol, citeste, salveaza }: { titlu: string; descriere: ReactNode; gol?: string; citeste: () => Promise<ListaAcces>; salveaza: (ids: string[], l: ListaAcces) => Promise<ListaAcces> }) {
  const [l, setL] = useState<ListaAcces | null>(null), [alese, setAlese] = useState<string[]>([]), [cauta, setCauta] = useState(''), [eroare, setEroare] = useState(''), [gata, setGata] = useState(false), [ocupat, setOcupat] = useState(false);
  const pune = (x: ListaAcces) => { setL(x); setAlese(x.ids.filter(id => x.users.some(u => u.id === id))); };
  const incarca = useCallback(async () => { try { pune(await citeste()); setEroare(''); } catch (e) { setEroare(mesajEroare(e)); } }, [citeste]);
  useEffect(() => { void Promise.resolve().then(incarca); }, [incarca]);
  const schimbat = !!l && [...alese].sort().join() !== l.ids.filter(id => l.users.some(u => u.id === id)).sort().join(), k = cauta.trim().toLocaleLowerCase('ro');
  const trimite = async () => { if (!l) return; setOcupat(true); setEroare(''); setGata(false); try { pune(await salveaza(alese, l)); setGata(true); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Card titlu={titlu} descriere={descriere} actiuni={<Buton mic fel="principal" ocupat={ocupat} disabled={!schimbat} onClick={() => void trimite()}>Salvează</Buton>}>
    <Avertizare ton="red">{eroare && <>{eroare} <button type="button" className="font-semibold underline" onClick={() => void incarca()}>Reîncarcă</button></>}</Avertizare><Avertizare ton="green" onInchide={() => setGata(false)}>{gata && 'Lista a fost salvată.'}</Avertizare>
    {!l ? !eroare && <SeIncarca/> : <>{gol && !alese.length && <Avertizare>{gol}</Avertizare>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><label className="relative w-full sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><Intrare aria-label={`Caută un coleg, ${titlu}`} placeholder="Caută un coleg" className="!pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></label><span className="text-xs text-slate-500">{alese.length === 1 ? 'Un coleg ales' : `${alese.length} colegi aleși`}</span></div>
      <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">{l.users.filter(u => u.name.toLocaleLowerCase('ro').includes(k)).map(u => <label key={u.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${alese.includes(u.id) ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'}`}><input type="checkbox" disabled={ocupat} checked={alese.includes(u.id)} onChange={() => { setGata(false); setAlese(a => a.includes(u.id) ? a.filter(x => x !== u.id) : [...a, u.id]); }}/>{u.name}</label>)}</div></>}
  </Card>;
}
