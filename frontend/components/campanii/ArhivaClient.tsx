"use client";
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Archive, Download } from 'lucide-react';
import { useAuth } from '@/context/AuthProvider';
import { apel, mesajEroare } from '@/lib/apel';
import { descarcaDinDosar } from '@/components/comercial/DosarComanda';
import { Avertizare, Buton, Dialog, oraRo, SeIncarca } from '@/components/ui/Baza';

type Ultima = { nume: string; cale: string; la: string; de: string; marime: number; poze: number; lipsa: number };
type Stare = { disponibil: boolean; stare: { fel: 'lucru' | 'gata' | 'eroare'; facute: number; total: number; eroare: string } | null; ultima: Ultima | null };
const marime = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1).replace('.', ',')} GB` : n >= 1048576 ? `${Math.round(n / 1048576)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
/** Pozele campaniei, numite după locație și fel, cu un Excel care are legături către ele. */
export default function ArhivaClient({ id, negata, onInchide }: { id: string; negata: number; onInchide: () => void }) {
  const { user } = useAuth(), admin = ((user?.roluri || []) as string[]).includes('admin'), [s, setS] = useState<Stare | null>(null), [eroare, setEroare] = useState(''), [probleme, setProbleme] = useState(false), [observatii, setObservatii] = useState(false), [ocupat, setOcupat] = useState(false), cerere = `campanie=${id}`, lucreaza = s?.stare?.fel === 'lucru';
  const citeste = useCallback(async () => { try { setS(await apel<Stare>(`/__kit/dosar/arhiva?campanie=${id}`)); } catch (e) { setEroare(mesajEroare(e)); } }, [id]);
  useEffect(() => { void Promise.resolve().then(citeste); }, [citeste]); useEffect(() => { if (!lucreaza) return; const c = setInterval(() => void citeste(), 1500); return () => clearInterval(c); }, [lucreaza, citeste]);
  const porneste = async () => { setOcupat(true); setEroare(''); try { setS(await apel<Stare>(`/__kit/dosar/arhiva?${cerere}`, { probleme, observatii })); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } }, u = s?.ultima, bifa = (v: boolean, set: (v: boolean) => void, text: string) => <label className="flex min-h-10 items-center gap-3 text-sm text-slate-800"><input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={v} disabled={lucreaza} onChange={e => set(e.target.checked)}/>{text}</label>;
  return <Dialog titlu="Arhivă pentru client" descriere="Pozele, puse în dosare pe locații și numite before, after sau geolocatie, împreună cu un Excel care are toate informațiile și legături către poze." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Închide</Buton>{s?.disponibil && <Buton fel="principal" icon={Archive} ocupat={ocupat || lucreaza} onClick={() => void porneste()}>{u ? 'Fă o arhivă nouă' : 'Fă arhiva'}</Buton>}</>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>{!s ? !eroare && <SeIncarca/> : !s.disponibil ? <p className="text-sm text-slate-700">Nu este ales încă locul în care se păstrează dosarele. {admin ? <Link prefetch={false} href="/admin/gazduire" className="font-medium text-indigo-700 hover:underline">Alege locul în Administrare</Link> : 'Administratorul îl alege din Administrare.'}</p> : <div className="space-y-4">
      {negata > 0 && <Avertizare>{negata === 1 ? 'O locație nu este gata încă.' : `${negata} locații nu sunt gata încă.`}</Avertizare>}{s.stare?.fel === 'eroare' && <Avertizare ton="red">{s.stare.eroare}</Avertizare>}
      <div>{bifa(probleme, setProbleme, 'Pune și problemele semnalate')}{bifa(observatii, setObservatii, 'Pune și observațiile echipelor')}<p className="mt-1 text-xs text-slate-600">Pozele ascunse clientului și câmpurile bifate ca interne nu intră în arhivă.</p></div>
      {lucreaza && <div role="status"><div className="mb-1.5 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-indigo-600 transition-[width]" style={{ width: `${s.stare!.total ? Math.round(s.stare!.facute / s.stare!.total * 100) : 0}%` }}/></div><p className="text-sm text-slate-700">{`Se adună pozele: ${s.stare!.facute} din ${s.stare!.total}. Poți închide fereastra.`}</p></div>}
      {u && !lucreaza && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"><div className="min-w-0"><p translate="no" className="break-words text-sm font-medium text-slate-900">{u.nume}</p><p className="text-xs text-slate-600">{[oraRo(u.la), u.poze === 1 ? 'o poză' : `${u.poze} poze`, marime(u.marime)].join(' · ')}</p>{u.lipsa > 0 && <p className="text-xs text-red-700">{u.lipsa === 1 ? 'O poză nu a mai fost găsită pe server.' : `${u.lipsa} poze nu au mai fost găsite pe server.`}</p>}</div><Buton mic icon={Download} onClick={() => void descarcaDinDosar(cerere, u.cale).catch(e => setEroare(mesajEroare(e)))}>Descarcă</Buton></div>}</div>}
  </Dialog>;
}
