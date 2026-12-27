"use client";
import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { comercial, mesajEroare } from '@/lib/apel';
import { Avertizare, Buton, Camp, dataRo, Dialog, Intrare, Text } from '@/components/ui/Baza';

/** Agentul cere, producția decide. Calendarul se mișcă numai la decizie. */
export default function TermenComanda({ comanda, onSchimbat }: { comanda: string; onSchimbat: () => void }) {
  const { user } = useAuth(), roluri = (user?.roluri || []) as string[], decide = roluri.some(r => ['admin', 'productie'].includes(r)), cere = roluri.includes('vanzari') || decide;
  const { date, reincarca } = useDate(user ? () => pb.collection('comenzi').getOne<{ termen_solicitat: string; termen_solicitat_motiv: string; termen_limita: string }>(comanda, { fields: 'id,termen_solicitat,termen_solicitat_motiv,termen_limita', requestKey: null }) : null, ['comenzi'], comanda);
  const [dialog, setDialog] = useState(''), [data, setData] = useState(''), [text, setText] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const fa = async (cale: string, corp: unknown) => { setOcupat(true); setEroare(''); try { await comercial(`comenzi/${comanda}/${cale}`, corp); setDialog(''); setText(''); await reincarca(); if (cale === 'termen-decizie') onSchimbat(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  if (!date || !cere) return null; const cerut = date.termen_solicitat;
  return <>
    {cerut ? <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"><CalendarClock size={16}/><span>Termen cerut: <strong>{dataRo(cerut)}</strong>{date.termen_solicitat_motiv && ` · ${date.termen_solicitat_motiv}`}</span>{decide ? <span className="flex gap-2"><Buton mic fel="principal" ocupat={ocupat} onClick={() => void fa('termen-decizie', { accepta: true })}>Acceptă</Buton><Buton mic onClick={() => { setData(''); setDialog('alt'); }}>Propune alt termen</Buton></span> : <span className="text-xs">așteaptă decizia producției</span>}{!dialog && eroare && <span className="text-red-700">{eroare}</span>}</div>
      : !decide && <button type="button" className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline" onClick={() => setDialog('cere')}><CalendarClock size={14}/>Cere alt termen</button>}
    {dialog === 'cere' && <Dialog titlu="Cere alt termen" descriere="Directorul de producție primește cererea și decide. Calendarul nu se mută până atunci." onInchide={() => setDialog('')} actiuni={<><Buton onClick={() => setDialog('')}>Renunță</Buton><Buton fel="principal" disabled={!data} ocupat={ocupat} onClick={() => void fa('termen', { data, motiv: text })}>Trimite cererea</Buton></>}><Avertizare ton="red">{eroare}</Avertizare><Camp nume="Data cerută" obligatoriu><Intrare type="date" value={data} onChange={e => setData(e.target.value)}/></Camp><Camp nume="Motiv"><Text value={text} onChange={e => setText(e.target.value)}/></Camp></Dialog>}
    {dialog === 'alt' && <Dialog titlu="Răspunde la termenul cerut" descriere="Alege o altă dată sau lasă data goală și explică de ce nu se poate." onInchide={() => setDialog('')} actiuni={<><Buton onClick={() => setDialog('')}>Renunță</Buton><Buton fel="principal" disabled={!data && !text.trim()} ocupat={ocupat} onClick={() => void fa('termen-decizie', { data: data || undefined, nota: text })}>Trimite răspunsul</Buton></>}><Avertizare ton="red">{eroare}</Avertizare><Camp nume="Alt termen"><Intrare type="date" value={data} onChange={e => setData(e.target.value)}/></Camp><Camp nume="Mesaj pentru agent"><Text value={text} onChange={e => setText(e.target.value)}/></Camp></Dialog>}
  </>;
}
