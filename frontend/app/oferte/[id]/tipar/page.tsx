"use client";
/* eslint-disable @next/next/no-img-element */
import { conturiFirma } from '@/lib/firma';
import { useParams } from 'next/navigation';
import { Printer } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { formatBani, formatCantitate } from '@/lib/comercial';
import { Avertizare, Buton, dataRo, SeIncarca } from '@/components/ui/Baza';
import type { Oferta } from '../page';

type Setari = { nume_firma: string; firma: Record<string, string> | null };
export default function OfertaTipar() {
  const { id } = useParams<{ id: string }>(), { user } = useAuth();
  const { date, eroare, incarcat } = useDate(user ? async () => {
    const [o, s, i] = await Promise.all([pb.collection('oferte').getOne<Oferta>(id, { expand: 'cerere,autor', requestKey: null }), pb.collection('app_settings').getList<Setari>(1, 1, { requestKey: null }), fetch('/api/identitate').then(r => r.json()).catch(() => ({}))]);
    const c = o.expand?.cerere as unknown as { client_ref?: string; client: string; titlu: string } | undefined, client = o.client_date || (c?.client_ref ? await pb.collection('clienti').getOne(c.client_ref, { requestKey: null }).then(x => ({ nume: x.nume, cui: x.CUI, adresa: x.adresa, contact: x.persoana_contact }) as Record<string, string>).catch(() => null) : null) || { nume: c?.client || '' };
    return { o, firma: (o.firma || { ...s.items[0]?.firma, nume: s.items[0]?.nume_firma }) as Record<string, string>, client, titlu: c?.titlu || '', sigla: i.sigla as string | null, autor: (o.expand as { autor?: { nume_complet?: string; name?: string } } | undefined)?.autor };
  } : null, [], id);
  if (!incarcat || !date) return eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>;
  const { o, firma, client } = date;
  return <main className="!m-0 min-h-dvh bg-slate-200 py-8 print:bg-white print:py-0">
    <style>{'@page{size:A4;margin:14mm 14mm 16mm}@media print{.fara-tipar,[data-application-content]~*{display:none!important}body{background:#fff}tr{break-inside:avoid}}'}</style>
    <div className="fara-tipar mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4"><p className="text-sm text-slate-600">Pentru PDF alege „Salvează ca PDF” în fereastra de tipărire.</p><Buton fel="principal" icon={Printer} onClick={() => window.print()}>Tipărește sau PDF</Buton></div>
    <article className="mx-auto max-w-[210mm] bg-white p-[14mm] text-[10.5pt] leading-snug text-slate-900 shadow-lg print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-8 border-b-2 border-slate-900 pb-5"><div>{date.sigla && <img src={date.sigla} alt="" className="mb-3 h-14 w-auto object-contain"/>}<p className="text-base font-bold">{firma.nume}</p><div className="mt-1 text-[9pt] text-slate-600">{[firma.adresa, [firma.cui && `CUI ${firma.cui}`, firma.reg_com].filter(Boolean).join(' · '), [firma.telefon, firma.email].filter(Boolean).join(' · ')].filter(Boolean).map((x, i) => <p key={i}>{x}</p>)}</div></div>
        <div className="text-right"><h1 className="text-xl font-bold">OFERTĂ</h1><p className="font-semibold">{o.numar}</p><p className="mt-1 text-[9pt] text-slate-600">Data: {dataRo(o.trimisa_la || new Date().toISOString())}</p>{o.valabila_pana && <p className="text-[9pt] text-slate-600">Valabilă până la {dataRo(o.valabila_pana)}</p>}{o.stare === 'ciorna' && <p className="mt-2 inline-block border border-red-600 px-2 text-xs font-bold text-red-600">CIORNĂ</p>}</div></header>
      <section className="my-6 grid grid-cols-2 gap-8"><div><p className="text-[8.5pt] uppercase text-slate-500">Client</p><p className="font-bold">{client.nume}</p>{[client.cui && `CUI ${client.cui}`, client.adresa, client.contact].filter(Boolean).map((x, i) => <p key={i} className="text-[9pt] text-slate-600">{x}</p>)}</div><div><p className="text-[8.5pt] uppercase text-slate-500">Lucrare</p><p className="font-bold">{date.titlu}</p></div></section>
      <table className="w-full border-collapse"><thead className="!bg-white"><tr className="border-b border-slate-900 text-left text-[8.5pt]"><th className="w-8 py-2">Nr.</th><th className="py-2">Denumire</th><th className="px-3 py-2 text-right">Cantitate</th><th className="px-3 py-2 text-right">Preț unitar</th><th className="py-2 text-right">Valoare</th></tr></thead><tbody>{o.linii.map((l, i) => <tr key={l.id} className="border-b border-slate-200 align-top"><td className="py-2">{i + 1}</td><td className="py-2"><p className="font-semibold">{l.nume}</p>{l.descriere && <p className="whitespace-pre-wrap text-[9pt] text-slate-600">{l.descriere}</p>}</td><td className="whitespace-nowrap px-3 py-2 text-right">{formatCantitate(l.cantitate)} {l.um}</td><td className="whitespace-nowrap px-3 py-2 text-right">{formatBani(l.pret, o.moneda)}</td><td className="whitespace-nowrap py-2 text-right">{formatBani(Math.round(l.cantitate * l.pret * 100) / 100, o.moneda)}</td></tr>)}</tbody></table>
      <div className="mt-4 ml-auto w-72 break-inside-avoid space-y-1"><p className="flex justify-between"><span>Total fără TVA</span><span>{formatBani(o.total_net, o.moneda)}</span></p><p className="flex justify-between"><span>TVA {formatCantitate(o.cota_tva)}%</span><span>{formatBani(o.total_tva, o.moneda)}</span></p><p className="flex justify-between border-t border-slate-900 pt-1 text-[12pt] font-bold"><span>Total</span><span>{formatBani(o.total_brut, o.moneda)}</span></p></div>
      {o.conditii && <section className="mt-8 break-inside-avoid"><p className="mb-1 font-bold">Condiții</p><p className="whitespace-pre-wrap text-[9.5pt]">{o.conditii}</p></section>}
      <footer className="mt-10 break-inside-avoid text-[9.5pt]"><p>Întocmit: {date.autor?.nume_complet || date.autor?.name}</p>{conturiFirma(firma).map(c => <p key={c.iban} className="mt-1 text-slate-600">Cont {c.moneda === 'RON' ? 'lei' : c.moneda}: {c.iban}{c.banca ? `, ${c.banca}` : ''}</p>)}</footer>
    </article></main>;
}
