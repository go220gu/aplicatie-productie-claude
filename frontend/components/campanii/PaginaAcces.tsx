"use client";
import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { apel, mesajEroare } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import type { VederePublica } from '@/lib/campanii/teren';
import { Avertizare, Buton, Card, dataRo, SeIncarca } from '@/components/ui/Baza';
import PaginaClient from './PaginaClient';
import { canalLink } from './PozeTeren';
import Teren from './Teren';

/** Pagina deschisă prin linkul temporar, fără cont. */
export default function PaginaAcces({ token }: { token: string }) {
  const canal = canalLink(encodeURIComponent(token)), { date: v, eroare, incarcat, reincarca } = useDate(() => apel<VederePublica>(canal.baza), [], token, 45000), firma = v?.firma || '';
  const cadru = (copii: React.ReactNode, sus?: React.ReactNode) => <div className="min-h-dvh bg-slate-50"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-3xl px-4 py-4">{firma && <p translate="no" className="text-sm font-medium text-slate-600">{firma}</p>}{sus}</div></header><main className="mx-auto max-w-3xl px-4 pb-16 pt-5">{copii}</main></div>;
  if (!v) return cadru(incarcat ? <Card><p role="alert" className="py-6 text-center text-sm text-slate-700">{eroare}</p></Card> : <SeIncarca/>); if (v.fel === 'pin') return cadru(<Cod baza={canal.baza} onGata={reincarca}/>);
  const titlu = <><h1 translate="no" className="text-xl font-bold text-slate-900">{v.campanie}</h1><p className="text-sm text-slate-600"><span translate="no">{v.client}</span></p></>, jos = <p className="mt-6 text-center text-xs text-slate-500">{v.fel === 'client' ? 'Pagina se actualizează singură.' : 'Accesul se închide odată cu campania.'} Valabil până la {dataRo(v.expira)}.</p>, rau = eroare && <Avertizare>{eroare} Vezi ultimele date primite.</Avertizare>;
  if (v.fel === 'client') return cadru(<>{rau}{v.incheiata && <Avertizare ton="green">Campania este încheiată.</Avertizare>}<PaginaClient v={v} canal={canal}/>{jos}</>, titlu);
  return cadru(<>{rau}<Teren v={v} canal={canal} lucreaza={!v.incheiata} reincarca={reincarca}/>{jos}</>, <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white" style={{ background: v.culoare }}>{v.semn}</span><div className="min-w-0">{titlu}</div></div>);
}
function Cod({ baza, onGata }: { baza: string; onGata: () => Promise<unknown> }) {
  const [pin, setPin] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), intra = async (e: React.FormEvent) => { e.preventDefault(); setOcupat(true); setEroare(''); try { await apel(`${baza}/intra`, { pin }); await onGata(); } catch (x) { setEroare(mesajEroare(x)); setPin(''); } finally { setOcupat(false); } };
  return <form onSubmit={intra} className="mx-auto mt-8 max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center"><span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><KeyRound size={22}/></span><h1 className="text-lg font-bold text-slate-900">Codul de acces</h1><p className="mb-4 mt-1 text-sm text-slate-600">Scrie codul din 6 cifre primit odată cu linkul.</p><Avertizare ton="red">{eroare}</Avertizare><input autoFocus aria-label="Codul de acces" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} className="mb-4 w-full border border-slate-300 px-3 py-3 text-center text-2xl font-semibold tracking-[0.4em] tabular-nums focus:border-indigo-500 focus:outline-none"/><Buton fel="principal" type="submit" className="!min-h-12 w-full" disabled={pin.length !== 6} ocupat={ocupat}>Intră</Buton></form>;
}
