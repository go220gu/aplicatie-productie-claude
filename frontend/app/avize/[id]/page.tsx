"use client";
/* eslint-disable @next/next/no-img-element */
import { useParams } from 'next/navigation';
import { Printer } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { formatCantitate } from '@/lib/comercial';
import { Avertizare, Buton, dataRo, SeIncarca } from '@/components/ui/Baza';

type Aviz = { id: string; numar: string; data: string; linii: { nume: string; descriere: string; um: string; cantitate: number }[]; firma: Record<string, string>; client: Record<string, string>; adresa: string; delegat: string; act: string; masina: string; nota: string; referinta: string; stare: string; expand?: { autor?: { nume_complet?: string; name?: string } } };
export default function AvizTipar() {
  const { id } = useParams<{ id: string }>(), { user } = useAuth();
  const { date, eroare, incarcat } = useDate(user ? async () => { const [a, i] = await Promise.all([pb.collection('avize').getOne<Aviz>(id, { expand: 'autor', requestKey: null }), fetch('/api/identitate').then(r => r.json()).catch(() => ({}))]); return { a, sigla: i.sigla as string | null }; } : null, ['avize'], id);
  if (!incarcat || !date) return eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>;
  const { a } = date, parte = (titlu: string, x: Record<string, string>) => <div><p className="text-[8.5pt] text-slate-500">{titlu}</p><p className="font-bold">{x.nume}</p>{[[x.cui && `CUI ${x.cui}`, x.reg_com].filter(Boolean).join(' · '), x.adresa, [x.telefon, x.email].filter(Boolean).join(' · '), x.contact].filter(Boolean).map((t, i) => <p key={i} className="text-[9pt] text-slate-600">{t}</p>)}</div>;
  return <main className="!m-0 min-h-dvh bg-slate-200 py-8 print:bg-white print:py-0">
    <style>{'@page{size:A4;margin:14mm 14mm 16mm}@media print{.fara-tipar,[data-application-content]~*{display:none!important}body{background:#fff}tr{break-inside:avoid}}'}</style>
    <div className="fara-tipar mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-4 px-4"><p className="text-sm text-slate-600">Pentru PDF alege „Salvează ca PDF” în fereastra de tipărire.</p><Buton fel="principal" icon={Printer} onClick={() => { const t = document.title; document.title = `Aviz ${a.numar}`; window.print(); document.title = t; }}>Tipărește sau PDF</Buton></div>
    <article className="mx-auto max-w-[210mm] bg-white p-[14mm] text-[10.5pt] leading-snug text-slate-900 shadow-lg print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-5"><div>{date.sigla && <img src={date.sigla} alt="" className="h-14 w-auto object-contain"/>}</div><div className="text-right"><h1 className="text-xl font-bold">Aviz de însoțire a mărfii</h1><p className="font-semibold">{a.numar}</p><p className="mt-1 text-[9pt] text-slate-600">Data: {dataRo(a.data)}</p>{a.stare === 'anulat' && <p className="mt-2 inline-block border border-red-600 px-2 text-xs font-bold text-red-600">ANULAT</p>}</div></header>
      <section className="my-6 grid grid-cols-2 gap-8">{parte('Furnizor', a.firma || {})}{parte('Beneficiar', a.client || {})}</section>
      <p className="mb-1 text-[9.5pt]"><span className="text-slate-500">Comanda:</span> {a.referinta}</p>{a.adresa.trim() && <p className="mb-1 text-[9.5pt]"><span className="text-slate-500">Adresa de livrare:</span> {a.adresa}</p>}
      <table className="mt-5 w-full border-collapse"><thead className="!bg-white"><tr className="border-b border-slate-900 text-left text-[8.5pt]"><th className="w-10 py-2">Nr.</th><th className="py-2">Denumire</th><th className="px-3 py-2">U.M.</th><th className="py-2 text-right">Cantitate</th></tr></thead><tbody>{a.linii.map((l, i) => <tr key={i} className="border-b border-slate-200 align-top"><td className="py-2">{i + 1}</td><td className="py-2"><p className="font-semibold">{l.nume}</p>{l.descriere && <p className="whitespace-pre-wrap text-[9pt] text-slate-600">{l.descriere}</p>}</td><td className="px-3 py-2">{l.um}</td><td className="py-2 text-right tabular-nums">{formatCantitate(l.cantitate)}</td></tr>)}</tbody></table>
      {a.nota && <p className="mt-5 whitespace-pre-wrap text-[9.5pt]">{a.nota}</p>}
      <footer className="mt-12 grid break-inside-avoid grid-cols-3 gap-6 text-[9.5pt]"><div><p className="text-slate-500">Întocmit</p><p>{a.expand?.autor?.nume_complet || a.expand?.autor?.name}</p><p className="mt-10 border-t border-slate-400 pt-1 text-[8.5pt] text-slate-500">Semnătura</p></div><div><p className="text-slate-500">Delegat</p><p>{[a.delegat, a.act, a.masina].filter(Boolean).join(', ') || '\u00a0'}</p><p className="mt-10 border-t border-slate-400 pt-1 text-[8.5pt] text-slate-500">Semnătura</p></div><div><p className="text-slate-500">Primit de</p><p>{'\u00a0'}</p><p className="mt-10 border-t border-slate-400 pt-1 text-[8.5pt] text-slate-500">Nume, data, semnătura</p></div></footer>
    </article></main>;
}
