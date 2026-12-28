"use client";
import { useState } from 'react';
import { campuriWidget, numeWidget, optiuniWidget, type IdWidget, type OptiuniWidget as Optiuni_, type PreferinteAcasa } from '@/lib/acasa';
import { Buton, Dialog, Optiuni } from '@/components/ui/Baza';

/** Opțiunile unui widget. Se salvează pentru contul utilizatorului, deci îl urmează pe orice calculator. */
export default function OptiuniWidget({ id, pref, firma, onInchide, onSalveaza }: { id: IdWidget; pref: PreferinteAcasa; firma: boolean; onInchide: () => void; onSalveaza: (o: Optiuni_) => Promise<boolean> }) {
  const [o, setO] = useState(() => optiuniWidget(id, pref)), [ocupat, setOcupat] = useState(false), campuri = campuriWidget(id, firma);
  return <Dialog titlu={numeWidget(id, firma)} descriere="Setarea este numai pentru contul tău." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} onClick={async () => { setOcupat(true); if (await onSalveaza(o)) onInchide(); else setOcupat(false); }}>Salvează</Buton></>}>
    {campuri.map(c => <div key={c.cheie}><p className="mb-1.5 text-xs font-semibold text-slate-700">{c.nume}</p><Optiuni eticheta={c.nume} valoare={o[c.cheie]} onSchimba={v => setO({ ...o, [c.cheie]: v })} optiuni={c.variante}/></div>)}
  </Dialog>;
}
