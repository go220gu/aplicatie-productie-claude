"use client";
import { useState } from 'react';
import { Hash } from 'lucide-react';
import type { useSerie } from '@/hooks/useSerie';
import { Buton, Dialog } from '@/components/ui/Baza';

export const NumarSerie = ({ serie }: { serie: ReturnType<typeof useSerie> }) => <span className="inline-flex items-center gap-1.5 text-sm" title="Rezervat pentru tine cât timp formularul este deschis"><Hash size={14} className="text-slate-400"/>{serie.numar ? <strong className="tabular-nums text-slate-900">{serie.numar}</strong> : <span className="text-slate-500">{serie.eroare || 'Se rezervă numărul…'}</span>}</span>;
/** Apare numai când un număr mai mic a rămas liber, după un formular abandonat, o ștergere sau o anulare. */
export default function AlegeSerie({ serie }: { serie: ReturnType<typeof useSerie> }) {
  const [ocupat, setOcupat] = useState(''); if (!serie.libere.length) return null; const unul = serie.libere.length === 1;
  return <Dialog titlu="Ce număr folosești?" descriere={unul ? `Următoarea serie la rând este ${serie.numar}, dar între timp s-a eliberat și seria ${serie.libere[0]}. Pe care vrei să o folosești?` : `Următoarea serie la rând este ${serie.numar}, dar între timp s-au eliberat și alte serii. Pe care vrei să o folosești?`} onInchide={serie.pastreaza}>
    <div className="flex flex-wrap gap-2"><Buton fel="principal" onClick={serie.pastreaza}>{serie.numar}, la rând</Buton>{serie.libere.map(n => <Buton key={n} ocupat={ocupat === n} disabled={!!ocupat} onClick={async () => { setOcupat(n); await serie.alege(n); setOcupat(''); }}>{n}, eliberată</Buton>)}</div></Dialog>;
}
