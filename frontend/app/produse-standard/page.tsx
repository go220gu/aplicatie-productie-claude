"use client";
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileDown, Package, Plus, Ruler, Search } from 'lucide-react';
import type { RecordModel } from 'pocketbase';
import { pozaProdus, pretProdus, simplu } from '@/components/estimare/AlegeProduse';
import OfertaPdfRapida from '@/components/estimare/OfertaPdfRapida';
import { branduri, potriviri, pozaClient } from '@/components/estimare/ProduseReferinta';
import { Alegere, Avertizare, Buton, ButonLink, Card, dataRo, Eticheta, Gol, Intrare, Pagina, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { mesajEroare } from '@/lib/apel';
import pb from '@/lib/pocketbase';
import { caProdusClient, dimensiuni, greutateText, PRODUSE_CLIENTI } from '@/lib/produseClient';
import { useSetariFirma } from '@/lib/setariFirma';
import { asStandardProduct, downloadSavedQuote } from '@/lib/standardProductStore';
import { money, PRODUCT_COLLECTION, QUOTE_COLLECTION } from '@/lib/standardProducts';

const ZONE = ['catalog', 'clienti', 'oferte'] as const; type Zona = typeof ZONE[number];
export default function ProduseStandard() {
  const { can, loading } = usePermissions(), drept = can('produse_standard'), poate = drept === 'edit', firma = useSetariFirma();
  const router = useRouter(), parametri = useSearchParams(), zona: Zona = ZONE.find(z => z === parametri.get('zona')) || 'catalog', clienti = zona === 'clienti';
  const [cauta, setCauta] = useState(''), [categorie, setCategorie] = useState(''), [arhivate, setArhivate] = useState(false), [pdf, setPdf] = useState(false), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState('');
  const { date, eroare: citire, incarcat, reincarca } = useDate(!loading && drept !== 'none' ? async () => {
    const [p, o, c] = await Promise.all([pb.collection(PRODUCT_COLLECTION).getFullList({ sort: 'name', requestKey: null }), pb.collection(QUOTE_COLLECTION).getFullList({ sort: '-created', fields: 'id,collectionId,collectionName,reference,client,created,document', requestKey: null }), pb.collection(PRODUSE_CLIENTI).getFullList({ sort: 'brand,nume', requestKey: null })]);
    return { clienti: c.map(caProdusClient), produse: p.map(asStandardProduct), oferte: o };
  } : null, [PRODUCT_COLLECTION, PRODUSE_CLIENTI]);
  const categorii = useMemo(() => clienti ? branduri(date?.clienti || []) : [...new Set((date?.produse || []).map(p => p.category).filter(Boolean))].sort(), [date, clienti]), text = simplu(cauta.trim());
  const produse = (date?.produse || []).filter(p => p.archived === arhivate && (!categorie || p.category === categorie) && simplu(`${p.name} ${p.code} ${p.category} ${p.description}`).includes(text)), oferte = (date?.oferte || []).filter(o => simplu(`${o.reference} ${o.client}`).includes(text));
  if (!loading && drept === 'none') return <Pagina titlu="Produse standardizate"><Avertizare>Nu ai acces la catalog. Administratorul îl poate deschide pentru rolul tău din Administrare → Drepturi, iar modulul din Administrare → Module.</Avertizare></Pagina>;
  const descarca = async (o: RecordModel) => { setOcupat(o.id); setEroare(''); try { await downloadSavedQuote(o); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); } };
  const active = (date?.produse || []).filter(p => !p.archived).length, activeClienti = (date?.clienti || []).filter(p => !p.arhivat).length, suntArhivate = clienti ? (date?.clienti || []).some(p => p.arhivat) : (date?.produse || []).some(p => p.archived), aleClientilor = potriviri(date?.clienti || [], cauta, categorie).filter(p => p.arhivat === arhivate);
  return <Pagina lat ghid="products" titlu="Produse standardizate" subtitlu={clienti ? 'Produse primite de la clienți, măsurate și pozate, ca referință pentru ce construiești pentru brandul lor.' : 'Soluții gata calculate, pe care le pui direct într-o cerere sau într-o estimare.'} actiuni={poate && (clienti ? <ButonLink fel="principal" icon={Plus} href="/produse-standard/client/nou">Produs de la client</ButonLink> : <><Buton icon={FileDown} onClick={() => setPdf(true)}>Ofertă PDF rapidă</Buton><ButonLink fel="principal" icon={Plus} href="/produse-standard/nou">Produs nou</ButonLink></>)}>
    <Avertizare ton="red" onInchide={eroare ? () => setEroare('') : undefined}>{eroare || citire}</Avertizare>
    {!incarcat ? !citire && <SeIncarca/> : date && <>
      <nav aria-label="Zonele catalogului" className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">{([['catalog', `Catalog · ${active}`], ['clienti', `Produsele clienților · ${activeClienti}`], ...(date.oferte.length ? [['oferte', `Oferte PDF salvate · ${date.oferte.length}`] as const] : [])] as const).map(([z, n]) => <button key={z} type="button" aria-current={zona === z ? 'page' : undefined} onClick={() => { setCauta(''); setCategorie(''); setArhivate(false); router.replace(z === 'catalog' ? '/produse-standard' : `/produse-standard?zona=${z}`, { scroll: false }); }} className={`-mb-px shrink-0 !rounded-none border-b-2 px-4 py-2.5 text-sm font-semibold ${zona === z ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{n}</button>)}</nav>
      {(clienti ? date.clienti.length > 0 : date.produse.length > 0 || zona === 'oferte') && <div className="mb-5 flex flex-wrap items-center gap-2"><div className="relative min-w-56 max-w-md flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><Intrare aria-label="Caută" placeholder={clienti ? 'Caută după brand, denumire sau cod' : zona === 'catalog' ? 'Caută după denumire, cod sau categorie' : 'Caută după număr sau client'} className="!pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></div>
        {zona !== 'oferte' && categorii.length > 0 && <Alegere aria-label={clienti ? 'Brandul' : 'Categoria'} className="!w-auto" value={categorie} onChange={e => setCategorie(e.target.value)}><option value="">{clienti ? 'Toate brandurile' : 'Toate categoriile'}</option>{categorii.map(c => <option key={c}>{c}</option>)}</Alegere>}
        {zona !== 'oferte' && suntArhivate && <label className="flex items-center gap-2 px-2 text-sm text-slate-600"><input type="checkbox" checked={arhivate} onChange={e => setArhivate(e.target.checked)}/>Arhivate</label>}</div>}
      {zona === 'oferte' ? <Card fara><ul className="divide-y divide-slate-100">{oferte.map(o => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><span className="min-w-0"><span className="block text-sm font-semibold text-slate-900">{o.reference}</span><span className="text-xs text-slate-500">{o.client} · {dataRo(o.created)}</span></span><Buton mic icon={FileDown} ocupat={ocupat === o.id} onClick={() => void descarca(o)}>Descarcă PDF</Buton></li>)}{!oferte.length && <li className="px-5 py-8 text-center text-sm text-slate-500">Nicio ofertă nu se potrivește.</li>}</ul></Card>
      : clienti ? !date.clienti.length ? <Card><Gol icon={Ruler} titlu="Niciun produs de la clienți" text="Când un client îți aduce un produs, măsoară-l și pozează-l aici. Data viitoare când faci un display pentru el, știi ce distanță lași între polițe." actiune={poate && <ButonLink fel="principal" icon={Plus} href="/produse-standard/client/nou">Adaugă primul produs</ButonLink>}/></Card>
        : !aleClientilor.length ? <Card><Gol icon={Search} titlu="Niciun produs nu se potrivește"/></Card>
        : <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">{aleClientilor.map(p => { const poza = pozaClient(p); return <li key={p.id}><Link prefetch={false} href={`/produse-standard/client/${p.id}`} className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white hover:border-indigo-400">
          <span className="grid aspect-[4/3] place-items-center border-b border-slate-100 bg-slate-50 text-slate-300">{poza
            // eslint-disable-next-line @next/next/no-img-element -- poză din baza firmei, deja micșorată
            ? <img src={poza} alt="" className="h-full max-h-56 w-full object-contain p-2"/> : <Ruler size={40}/>}</span>
          <span className="flex flex-1 flex-col p-4"><span className="flex items-start justify-between gap-2"><span className="min-w-0 break-words text-sm font-semibold text-slate-900">{p.nume}</span>{p.arhivat && <Eticheta>Arhivat</Eticheta>}</span><span className="mt-0.5 text-xs text-slate-500">{[p.brand, p.categorie].filter(Boolean).join(' · ')}</span>
            <span className="mt-auto pt-3 text-base font-bold tabular-nums text-slate-900">{dimensiuni(p) || <span className="font-medium text-amber-700">Fără cote</span>}<span className="block text-xs font-normal text-slate-500">{dimensiuni(p) && 'lățime × înălțime × adâncime'}{p.greutate > 0 && ` · ${greutateText(p.greutate)}`}</span></span></span></Link></li>; })}</ul>
      : !date.produse.length ? <Card><Gol icon={Package} titlu="Catalogul este gol" text="Un produs are descriere, poze, consumuri și adaos. Îl calculezi o dată, apoi îl pui în orice cerere cu cantitatea dorită. Poți porni și de la un articol deja calculat, cu „Salvează ca produs” din Estimare și materiale." actiune={poate && <ButonLink fel="principal" icon={Plus} href="/produse-standard/nou">Adaugă primul produs</ButonLink>}/></Card>
      : !produse.length ? <Card><Gol icon={Search} titlu="Niciun produs nu se potrivește"/></Card>
      : <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">{produse.map(p => { const pret = pretProdus(p, p.baseQuantity, firma?.curs), poza = pozaProdus(p);
        return <li key={p.id}><Link prefetch={false} href={`/produse-standard/${p.id}`} className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white hover:border-indigo-400">
          <span className="grid aspect-[4/3] place-items-center border-b border-slate-100 bg-slate-50 text-slate-300">{poza
            // eslint-disable-next-line @next/next/no-img-element -- poză din baza firmei, deja micșorată
            ? <img src={poza} alt="" className="h-full max-h-56 w-full object-contain p-2"/> : <Package size={40}/>}</span>
          <span className="flex flex-1 flex-col p-4"><span className="flex items-start justify-between gap-2"><span className="min-w-0 break-words text-sm font-semibold text-slate-900">{p.name}</span>{p.archived && <Eticheta>Arhivat</Eticheta>}</span><span className="mt-0.5 text-xs text-slate-500">{[p.code, p.category].filter(Boolean).join(' · ')}</span>
            <span className="mt-auto pt-3 text-lg font-bold tabular-nums text-slate-900">{pret === null ? '—' : money(pret, p.currency)}<span className="ml-1 text-xs font-normal text-slate-500">pe {p.unit}, la {p.baseQuantity.toLocaleString('ro-RO')} {p.unit}</span></span></span></Link></li>; })}</ul>}
    </>}
    {pdf && date && <OfertaPdfRapida produse={date.produse} produs={null} onInchide={() => setPdf(false)} onSalvat={() => { setPdf(false); void reincarca(); }}/>}
  </Pagina>;
}
