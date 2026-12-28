"use client";
import { Plus, Trash2 } from 'lucide-react';
import type { ContBancar } from '@/lib/firma';
import { Alegere, Buton, Intrare } from '@/components/ui/Baza';

export default function ConturiBancare({ conturi, onSchimba }: { conturi: ContBancar[]; onSchimba: (c: ContBancar[]) => void }) {
  const pune = (i: number, x: Partial<ContBancar>) => onSchimba(conturi.map((c, j) => j === i ? { ...c, ...x } : c));
  return <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-slate-700">Conturi bancare</legend>
    {conturi.map((c, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_auto] sm:border-0 sm:p-0">
      <Intrare aria-label="IBAN" placeholder="IBAN" value={c.iban} onChange={e => pune(i, { iban: e.target.value })}/><Buton fel="discret" icon={Trash2} aria-label={`Șterge contul ${i + 1}`} className="sm:order-last" onClick={() => onSchimba(conturi.filter((_, j) => j !== i))}/>
      <Intrare aria-label="Banca" placeholder="Banca" value={c.banca} onChange={e => pune(i, { banca: e.target.value })}/><Alegere aria-label="Moneda contului" value={c.moneda} onChange={e => pune(i, { moneda: e.target.value })}>{['RON', 'EUR', 'USD'].map(m => <option key={m} value={m}>{m === 'RON' ? 'Lei' : m === 'EUR' ? 'Euro' : 'USD'}</option>)}</Alegere></div>)}
    {conturi.length < 10 && <Buton mic icon={Plus} onClick={() => onSchimba([...conturi, { iban: '', banca: '', moneda: conturi.length ? 'EUR' : 'RON' }])}>Adaugă cont</Buton>}</fieldset>;
}
