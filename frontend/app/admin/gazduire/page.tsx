"use client";
import { useCallback, useEffect, useState } from 'react';
import { Database, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/AuthProvider';
import { apel, mesajEroare } from '@/lib/apel';
import AccesExterior from '@/components/instalare/AccesExterior';
import { AlegeGazduirea, type Gazduire } from '@/components/instalare/AlegeGazduirea';
import { LocuriStocare } from '@/components/instalare/Stocare';
import { AlegeDosar, uneste, type Rasfoire } from '@/components/instalare/comun';
import { Avertizare, Buton, Camp, Card, Date2, Dialog, Gol, Intrare, SeIncarca } from '@/components/ui/Baza';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import pb from '@/lib/pocketbase';

const kit = <T,>(cale: string, corp?: unknown) => apel<T>(`/__kit/${cale}`, corp);
export default function GazduireSiStocare() {
  const { isAdmin, isLoading } = useAuth(), [stare, setStare] = useState<{ gazduire: Gazduire; fel: string } | null>(null), [date, setDate] = useState<{ dosarDate: string } | null>(null), [lipsa, setLipsa] = useState(false), [eroare, setEroare] = useState(''), [muta, setMuta] = useState(false);
  const incarca = useCallback(() => Promise.all([kit<{ gazduire: Gazduire; fel: string }>('acces'), kit<{ dosarDate: string }>('stare')]).then(([a, s]) => { setStare(a); setDate(s); }).catch(e => { if ((e as { cod?: number }).cod === 404) setLipsa(true); else setEroare(mesajEroare(e)); }), []);
  useEffect(() => { if (isAdmin) void incarca(); }, [isAdmin, incarca]);
  if (isLoading) return <PaginaAdmin titlu="Găzduire și stocare"><SeIncarca/></PaginaAdmin>;
  if (!isAdmin) return <PaginaAdmin titlu="Găzduire și stocare"><Gol icon={KeyRound} titlu="Pagină rezervată administratorului"/></PaginaAdmin>;
  if (lipsa) return <PaginaAdmin titlu="Găzduire și stocare"><Avertizare>Aplicația nu rulează din kitul Craftelis, deci găzduirea se administrează din afara ei.</Avertizare></PaginaAdmin>;
  return <PaginaAdmin titlu="Găzduire și stocare" subtitlu="Unde rulează aplicația, unde stau fișierele și cum se ajunge la ea din afara firmei."><Avertizare ton="red">{eroare}</Avertizare>
    {!stare || !date ? !eroare && <SeIncarca/> : <div className="space-y-6">
      <LocuriStocare apel={kit}/>
      <Card titlu="Acces din afara firmei" descriere="Opțional. În rețeaua firmei aplicația merge oricum, fără internet."><AccesExterior key={stare.gazduire} apel={kit} server={stare.gazduire === 'propriu'}/></Card>
      <Card titlu="Unde rulează aplicația"><AlegeGazduirea valoare={stare.gazduire || 'local'} onAlege={g => { setEroare(''); void kit<{ gazduire: Gazduire; fel: string }>('acces/gazduire', { gazduire: g }).then(setStare).catch(e => setEroare(mesajEroare(e))); }}/></Card>
      <Card titlu="Datele aplicației" descriere="Baza de date, fișierele încărcate și copiile locale."><div className="flex flex-wrap items-center justify-between gap-4"><Date2 nume="Dosarul de acum"><span className="font-mono text-xs">{date.dosarDate}</span></Date2><Buton icon={Database} onClick={() => setMuta(true)}>Mută pe alt disc</Buton></div><p className="mt-3 text-xs text-slate-500">Datele stau întotdeauna pe un disc al serverului. O bază de date ținută direct pe NAS sau în cloud se poate deteriora; acolo se trimit copiile.</p></Card>
    </div>}
    {muta && <MutaDatele onInchide={() => setMuta(false)}/>}
  </PaginaAdmin>;
}
function MutaDatele({ onInchide }: { onInchide: () => void }) {
  const [dosar, setDosar] = useState(''), [parola, setParola] = useState(''), [alege, setAlege] = useState(false), [ocupat, setOcupat] = useState(false), [eroare, setEroare] = useState(''), [gata, setGata] = useState<{ vechi: string; nou: string } | null>(null);
  const muta = async () => { setOcupat(true); setEroare(''); try { const r = await fetch('/__kit/muta-datele', { method: 'POST', headers: { Authorization: `Bearer ${pb.authStore.token}`, 'x-kit-parola': btoa(String.fromCharCode(...new TextEncoder().encode(parola))) }, body: JSON.stringify({ dosar }) }), x = await r.json().catch(() => ({})); if (!r.ok) throw new Error(x.error || 'Mutarea nu a reușit.'); setGata(x); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  if (alege) return <AlegeDosar titlu="Alege discul și dosarul" citeste={cale => kit<Rasfoire>('dosare-server', { cale })} onInchide={() => setAlege(false)} onAlege={d => { setDosar(/(?:craftelis|vertex)[^\\/]*$/i.test(d) ? d : uneste(d, 'Craftelis')); setAlege(false); }}/>;
  if (gata) return <Dialog titlu="Datele au fost mutate" descriere={`Aplicația folosește acum ${gata.nou}.`} onInchide={() => window.location.reload()} actiuni={<Buton fel="principal" onClick={() => window.location.reload()}>Am înțeles</Buton>}><p className="text-sm text-slate-600">Datele vechi au rămas în <span className="break-all font-mono">{gata.vechi}</span>. Poți șterge de acolo dosarele „pb_data-inainte-de-mutare” și „copii” după ce verifici că totul este în regulă. Păstrează fișierul „mutat.txt”: arată aplicației noul loc.</p></Dialog>;
  return <Dialog titlu="Mută datele pe alt disc" descriere="Aplicația se oprește pentru toți colegii cât durează copierea. Dacă ceva nu merge, revine singură la dosarul vechi." onInchide={() => { if (!ocupat) onInchide(); }} actiuni={<><Buton disabled={ocupat} onClick={onInchide}>Renunță</Buton><Buton fel="principal" disabled={!dosar || !parola} ocupat={ocupat} onClick={() => void muta()}>{ocupat ? 'Se mută, nu închide pagina' : 'Mută datele'}</Buton></>}><Avertizare ton="red">{eroare}</Avertizare><Camp nume="Dosarul nou" obligatoriu ajutor="Un dosar gol sau care nu există încă."><span className="flex gap-2"><Intrare value={dosar} onChange={e => setDosar(e.target.value)}/><Buton onClick={() => setAlege(true)}>Alege</Buton></span></Camp><Camp nume="Confirmă cu parola ta" obligatoriu><Intrare type="password" autoComplete="current-password" value={parola} onChange={e => setParola(e.target.value)}/></Camp></Dialog>;
}
