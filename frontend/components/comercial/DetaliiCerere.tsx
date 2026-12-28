"use client";
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { DEADLINE, DEPARTAMENTE, STARI_CERERE, type Departament, type StareCerere } from '@/lib/comercial';
import { Avertizare, dataRo, Date2, Eticheta, oraRo, SeIncarca } from '@/components/ui/Baza';
import Imagini from './Imagini';

export type CerereScurta = { id: string; collectionId: string; collectionName: string; numar: string; titlu: string; client: string; contact: string; tipologii: string[] | null; detalii: string; deadline_tip: keyof typeof DEADLINE; deadline: string; stare: StareCerere; fisiere: string[]; emisa_la: string };
type Mesaj = { id: string; departament: string; tip: string; text: string; created: string };
export const imaginiCerere = (c: { id: string; collectionId: string; collectionName: string; fisiere?: string[] }) => (c.fisiere || []).map(f => ({ cheie: f, nume: f, url: pb.files.getURL(c, f), mica: pb.files.getURL(c, f, { thumb: '300x200' }) }));
/** Ce a cerut clientul, la vedere lângă calcule. Aceleași date rămân legate și după ce cererea devine comandă. */
export default function DetaliiCerere({ id, legatura = true }: { id: string; legatura?: boolean }) {
  const { date, eroare, incarcat } = useDate(async () => { const o = { requestKey: null }, [c, m] = await Promise.all([pb.collection('cereri').getOne<CerereScurta>(id, o), pb.collection('cereri_mesaje').getFullList<Mesaj>({ filter: pb.filter('cerere={:id} && departament!=""', { id }), sort: 'created', ...o }).catch(() => [])]); return { c, m }; }, ['cereri', 'cereri_mesaje'], id);
  if (!incarcat || !date) return eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>;
  const { c, m } = date, s = STARI_CERERE[c.stare];
  return <div className="space-y-4 text-sm">
    <div><div className="flex flex-wrap items-center gap-2"><strong className="tabular-nums text-slate-900">{c.numar}</strong><Eticheta ton={s.ton} punct>{s.nume}</Eticheta></div><p className="mt-1 font-semibold text-slate-900">{c.titlu}</p>{legatura && <Link prefetch={false} href={`/cereri/${c.id}`} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">Deschide cererea<ArrowUpRight size={13}/></Link>}</div>
    <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-800">{c.detalii}</p>
    {!!c.fisiere?.length && <Imagini lista={imaginiCerere(c)}/>}
    <dl className="space-y-2.5"><Date2 nume="Client">{c.client}{c.contact && <span className="block font-normal text-slate-600">{c.contact}</span>}</Date2><Date2 nume="Termen cerut">{c.deadline ? `${dataRo(c.deadline)} (${DEADLINE[c.deadline_tip].toLowerCase()})` : DEADLINE[c.deadline_tip]}</Date2>{!!c.tipologii?.length && <Date2 nume="Tipologie">{c.tipologii.join(', ')}</Date2>}<Date2 nume="Emisă">{oraRo(c.emisa_la)}</Date2></dl>
    {m.length > 0 && <div><p className="mb-1.5 text-xs text-slate-500">Întrebări și răspunsuri</p><ul className="space-y-1.5">{m.map(x => <li key={x.id} className={`rounded-lg px-2.5 py-2 ${x.tip === 'raspuns' ? 'bg-indigo-50' : 'bg-slate-50'}`}><span className="block text-xs text-slate-500">{x.tip === 'raspuns' ? 'Răspuns pentru ' : ''}{DEPARTAMENTE[x.departament as Departament] || x.departament}</span><span className="whitespace-pre-wrap break-words">{x.text}</span></li>)}</ul></div>}
  </div>;
}
