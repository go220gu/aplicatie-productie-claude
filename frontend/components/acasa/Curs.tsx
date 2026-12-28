"use client";
import { useCallback, useEffect, useState } from 'react';
import { Euro, RefreshCw, WifiOff } from 'lucide-react';
import { apel, mesajEroare } from '@/lib/apel';
import { valoareCurs, ziBucuresti, type RaspunsCurs } from '@/lib/cursZi';
import { Buton, dataRo, Intrare } from '@/components/ui/Baza';
import Cadru from './Cadru';

export default function Curs({ indice, onCurs, salvat = 0 }: { indice: number; salvat?: number; onCurs?: (n: number) => void }) {
  const [r, setR] = useState<RaspunsCurs | null>(null), [ocupat, setOcupat] = useState(false), [scris, setScris] = useState(''), [eroare, setEroare] = useState('');
  const ia = useCallback(async (reia = false) => { setOcupat(true); setEroare(''); try { const x = await apel<RaspunsCurs>(`/api/curs${reia ? '?reia=1' : ''}`); setR(x); if (x.rate) onCurs?.(x.rate); } catch (e) { setR({ azi: false, offline: true, ultim: null }); if (reia) setEroare(mesajEroare(e)); } finally { setOcupat(false); } }, [onCurs]);
  useEffect(() => { void Promise.resolve().then(() => ia()); }, [ia, salvat]);
  const salveaza = async () => { if (!valoareCurs(scris)) { setEroare('Scrie un curs de forma 5,0912.'); return; } setOcupat(true); try { const x = await apel<RaspunsCurs>('/api/curs', { curs: scris }); setR(x); setScris(''); setEroare(''); if (x.rate) onCurs?.(x.rate); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  const ro = (n: number) => n.toLocaleString('ro-RO', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return <Cadru nume="Curs euro" icon={Euro} culoare="amber" indice={indice} actiuni={<button type="button" onClick={() => void ia(true)} disabled={ocupat} aria-label="Actualizează cursul de la BNR" title="Actualizează cursul de la BNR" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"><RefreshCw size={16} className={ocupat ? 'animate-spin' : ''}/></button>}>
    {!r ? <p className="py-6 text-sm text-slate-500">Se citește cursul…</p> : r.azi && r.rate ? <><p className="text-3xl font-bold tabular-nums text-slate-900">{ro(r.rate)}<span className="ml-1.5 text-base font-medium text-slate-500">lei</span></p><p className="mt-1 text-xs text-slate-500">{r.source === 'BNR' ? `BNR, ${dataRo(r.date)}` : `Scris manual${r.date === ziBucuresti() ? ' azi' : `, ${dataRo(r.date)}`}`}{r.offline ? ' · fără internet' : ''}</p></>
      : <form onSubmit={e => { e.preventDefault(); void salveaza(); }}><p className="mb-2 flex items-center gap-1.5 text-xs text-slate-600"><WifiOff size={14}/>BNR nu răspunde. Scrie cursul de azi.</p><div className="flex gap-2"><Intrare inputMode="decimal" aria-label="Cursul de azi, lei pentru un euro" value={scris} onChange={e => setScris(e.target.value)} className="tabular-nums"/><Buton fel="principal" type="submit" ocupat={ocupat} disabled={!scris.trim()}>Salvează</Buton></div>{r.ultim && <p className="mt-2 text-xs text-slate-500">Ultimul cunoscut: {ro(r.ultim.rate)} lei{r.ultim.date ? `, ${dataRo(r.ultim.date)}` : ''}</p>}</form>}
    {eroare && <p role="alert" className="mt-2 text-xs font-medium text-red-700">{eroare}</p>}
  </Cadru>;
}
