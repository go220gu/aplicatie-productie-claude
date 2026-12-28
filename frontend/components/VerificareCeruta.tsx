"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import pb from '@/lib/pocketbase';
import { cont, type StareCont } from '@/lib/cont';
import { mesajEroare } from '@/lib/apel';
import { useAuth } from '@/context/AuthProvider';
import { Avertizare, Buton, Card, Eticheta, SeIncarca } from '@/components/ui/Baza';

const VARIANTE = [['', 'Opțională', 'Fiecare decide singur, din Contul meu.'], ['email', 'E-mail verificat', 'Fiecare își confirmă adresa cu un cod.'], ['doi_pasi', 'Verificare în doi pași', 'La fiecare autentificare se cere și codul din telefon.'], ['oricare', 'E-mail sau doi pași', 'Fiecare alege una dintre ele.']] as const;
/** Regula se poate porni numai după ce contul administratorului o respectă deja. */
export default function VerificareCeruta() {
  const { user } = useAuth(), [s, setS] = useState<StareCont | null>(null), [ales, setAles] = useState(''), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => { let viu = true; pb.send<StareCont>('/api/craftelis/cont/stare', { method: 'GET', cache: 'no-store', requestKey: null }).then(x => { if (viu) { setS(x); setAles(x.ceruta); } }).catch(() => { if (viu) setEroare('Setarea nu a putut fi citită.'); }); return () => { viu = false; }; }, []);
  const email = !!user?.verified, doi = !!user?.doi_pasi, eu = !ales || (ales === 'email' ? email : ales === 'doi_pasi' ? doi : email || doi), faraMail = ales === 'email' && s?.email === false;
  const salveaza = async () => { setOcupat(true); setEroare(''); setInfo(''); try { setS(await cont<StareCont>('ceruta', { ceruta: ales })); setInfo(ales ? 'Regula este pornită. Colegii care nu îndeplinesc condiția ajung direct la verificarea contului.' : 'Verificarea a rămas opțională.'); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Card titlu="Verificare obligatorie" descriere="Ce trebuie să aibă fiecare coleg ca să lucreze în aplicație." actiuni={s && <Eticheta ton={s.ceruta ? 'green' : 'slate'} punct>{s.ceruta ? 'Pornită' : 'Oprită'}</Eticheta>}><Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setInfo('')}>{info}</Avertizare>
    {!s ? !eroare && <SeIncarca/> : <><div role="radiogroup" aria-label="Verificare obligatorie" className="grid gap-2 sm:grid-cols-2">{VARIANTE.map(([k, n, t]) => <label key={k} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${ales === k ? 'border-indigo-500 bg-indigo-50/60' : 'border-slate-200'}`}><input type="radio" name="verificare" className="mt-0.5" checked={ales === k} onChange={() => { setAles(k); setInfo(''); setEroare(''); }}/><span><span className="block text-sm font-semibold">{n}</span><span className="block text-xs text-slate-500">{t}</span></span></label>)}</div>
      {ales !== s.ceruta && (faraMail ? <Avertizare>Pornește întâi „E-mail pentru conturi”, mai sus.</Avertizare> : !eu ? <Avertizare>Verifică întâi contul tău, în <Link href="/cont" className="font-semibold underline">Contul meu</Link>, apoi revino aici.</Avertizare> : ales && <p className="mt-3 text-sm text-slate-600">Se aplică imediat tuturor, inclusiv conturilor folosite pe tabletele din hală.</p>)}
      <div className="mt-4 flex justify-end"><Buton fel="principal" ocupat={ocupat} disabled={ales === s.ceruta || !eu || faraMail} onClick={() => void salveaza()}>Salvează</Buton></div></>}</Card>;
}
