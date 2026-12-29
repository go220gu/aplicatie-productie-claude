"use client";
import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import { ROLURI_SETARI, SETARI, setariImplicite, setariRol, type IdSetare } from '@/lib/setariRoluri';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Avertizare, Buton, Gol, SeIncarca } from '@/components/ui/Baza';

type Alese = Record<string, IdSetare[]>;
export default function SetariRoluri() {
  const { isAdmin } = useAuth(), { setari, incarcat, reincarca } = useSetariFirma(), [schimbat, setSchimbat] = useState<Alese | null>(null), [ocupat, setOcupat] = useState(false), [eroare, setEroare] = useState(''), [gata, setGata] = useState(false);
  const alese: Alese = schimbat || Object.fromEntries(ROLURI_SETARI.map(([r]) => [r, setariRol(setari?.setari_roluri, r)]));
  const pune = (a: Alese) => { setGata(false); setSchimbat(a); }, comuta = (rol: string, id: IdSetare) => pune({ ...alese, [rol]: alese[rol].includes(id) ? alese[rol].filter(x => x !== id) : [...alese[rol], id] });
  const salveaza = async () => { setOcupat(true); setEroare(''); try { await pb.collection('app_settings').update(setari!.id, { setari_roluri: alese }, { requestKey: null }); await reincarca(); setSchimbat(null); setGata(true); } catch { setEroare('Setările nu au putut fi salvate. Încearcă din nou.'); } finally { setOcupat(false); } };
  return <PaginaAdmin lat titlu="Setări pe tip de utilizator" subtitlu="Bifează ce poate schimba fiecare tip de utilizator din butonul Setări de pe pagina Acasă. Administratorul le vede mereu pe toate."
    actiuni={isAdmin && <><Buton onClick={() => pune(Object.fromEntries(ROLURI_SETARI.map(([r]) => [r, setariImplicite(r)])))}>Revino la implicit</Buton><Buton fel="principal" ocupat={ocupat} disabled={!schimbat || !setari} onClick={() => void salveaza()}>Salvează</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setGata(false)}>{gata && 'Setările au fost salvate și sunt valabile imediat.'}</Avertizare>
    {!incarcat ? <SeIncarca/> : !isAdmin ? <Gol titlu="Numai administratorul poate schimba aceste setări"/> : <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[820px] text-sm"><thead><tr><th scope="col" className="px-4 py-3 text-left">Setare</th>{ROLURI_SETARI.map(([r, n]) => <th key={r} scope="col" className="w-24 px-2 py-3 text-center text-xs">{n}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{SETARI.map(s => <tr key={s.id}><th scope="row" className="px-4 py-3 text-left font-normal"><span className="block font-semibold text-slate-900">{s.nume}</span><span className="mt-0.5 block text-xs text-slate-500">{s.descriere}</span></th>{ROLURI_SETARI.map(([r, n]) => { const da = alese[r].includes(s.id); return <td key={r} className="px-2 py-3 text-center"><button type="button" role="checkbox" aria-checked={da} aria-label={`${s.nume} · ${n}`} onClick={() => comuta(r, s.id)} className={`inline-grid h-8 w-8 place-items-center border ${da ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-300 hover:border-indigo-400'}`}>{da ? <Check size={16}/> : <Minus size={14}/>}</button></td>; })}</tr>)}</tbody></table></div>}
  </PaginaAdmin>;
}
