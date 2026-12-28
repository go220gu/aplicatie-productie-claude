"use client";
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { AUTOMATE, LEGENDA_IMPLICITA, MAX_CULORI, nuante, PALETA, type CuloareLegenda } from '@/lib/calendarLegenda';
import { Avertizare, Buton, Dialog, Intrare } from '@/components/ui/Baza';

/** Firma își stabilește culorile și ce înseamnă fiecare. Schimbarea se vede la toți colegii, în legendă, pe cartonașe și în PDF. */
export default function LegendaDialog({ legenda, onSalveaza, onInchide }: { legenda: readonly CuloareLegenda[]; onSalveaza: (l: CuloareLegenda[]) => Promise<void>; onInchide: () => void }) {
  const [l, setL] = useState(() => [...legenda]), [paleta, setPaleta] = useState<string | null>(null), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), sterse = legenda.filter(c => !l.some(x => x.id === c.id));
  const schimba = (id: string, x: Partial<CuloareLegenda>) => setL(v => v.map(c => c.id === id ? { ...c, ...x } : c)), muta = (i: number, d: number) => setL(v => { const n = [...v]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const adauga = () => { const id = `c${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`; setL(v => [...v, { id, nume: '', culoare: PALETA.find(p => !v.some(c => c.culoare === p)) || PALETA[0] }]); setTimeout(() => document.getElementById(`legenda-${id}`)?.focus()); };
  const salveaza = async () => {
    const curate = l.map(c => ({ ...c, nume: c.nume.trim() }));
    if (curate.some(c => !c.nume)) return setEroare('Scrie ce înseamnă fiecare culoare sau șterge rândul gol.');
    if (new Set(curate.map(c => c.nume.toLocaleLowerCase('ro'))).size < curate.length) return setEroare('Două culori au același nume.');
    setOcupat(true); try { await onSalveaza(curate); onInchide(); } catch { setEroare('Culorile nu au putut fi salvate.'); setOcupat(false); }
  };
  return <Dialog titlu="Culorile cartonașelor" descriere="Alege culorile și scrie ce înseamnă fiecare. Se schimbă pentru toată firma." onInchide={onInchide} actiuni={<><button type="button" onClick={() => { setL([...LEGENDA_IMPLICITA]); setEroare(''); }} className="mr-auto px-1 text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline">Culorile inițiale</button><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} onClick={salveaza}>Salvează</Buton></>}>
    <ul className="space-y-2">{l.map((c, i) => { const n = nuante(c.culoare); return <li key={c.id}>
      <div className="flex items-center gap-2"><button type="button" aria-label={`Schimbă culoarea: ${c.nume || 'culoare nouă'}`} aria-expanded={paleta === c.id} title="Schimbă culoarea" onClick={() => setPaleta(paleta === c.id ? null : c.id)} style={{ background: n.fundal, borderColor: c.culoare }} className="h-10 w-10 shrink-0 rounded-lg border-2"/>
        <Intrare id={`legenda-${c.id}`} aria-label="Ce înseamnă culoarea" maxLength={40} value={c.nume} placeholder="Ce înseamnă" onChange={e => schimba(c.id, { nume: e.target.value })} className="flex-1"/>
        <span className="flex shrink-0">{([[ArrowUp, -1, 'Mută mai sus', i === 0], [ArrowDown, 1, 'Mută mai jos', i === l.length - 1]] as const).map(([Icon, d, t, oprit]) => <button key={t} type="button" aria-label={`${t}: ${c.nume}`} title={t} disabled={oprit} onClick={() => muta(i, d)} className="grid h-9 w-7 place-items-center text-slate-500 hover:text-slate-900 disabled:opacity-30"><Icon size={16}/></button>)}
          <button type="button" aria-label={`Șterge: ${c.nume}`} title={AUTOMATE[c.id] ? 'Nu se poate șterge' : 'Șterge'} disabled={!!AUTOMATE[c.id]} onClick={() => setL(l.filter(x => x.id !== c.id))} className="grid h-9 w-8 place-items-center text-slate-500 hover:text-red-700 disabled:opacity-30"><Trash2 size={16}/></button></span></div>
      {AUTOMATE[c.id] && <p className="mt-1 pl-12 text-xs text-slate-500">{AUTOMATE[c.id]}</p>}
      {paleta === c.id && <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">{PALETA.map(p => <button key={p} type="button" aria-label={`Culoarea ${p}`} aria-pressed={c.culoare === p} onClick={() => { schimba(c.id, { culoare: p }); setPaleta(null); }} style={{ background: p }} className={`h-7 w-7 !rounded-full ${c.culoare === p ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}/>)}<label className="flex items-center gap-1.5 text-xs text-slate-600">Altă culoare<input type="color" value={c.culoare} onChange={e => schimba(c.id, { culoare: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5"/></label></div>}
    </li>; })}</ul>
    <Buton mic icon={Plus} disabled={l.length >= MAX_CULORI} onClick={adauga}>Adaugă o culoare</Buton>
    {sterse.length > 0 && <Avertizare ton="amber">{sterse.length === 1 ? `Cartonașele cu „${sterse[0].nume}” nu vor mai avea nume în legendă.` : `Cartonașele cu cele ${sterse.length} culori șterse nu vor mai avea nume în legendă.`}</Avertizare>}
    {eroare && <Avertizare>{eroare}</Avertizare>}
  </Dialog>;
}
