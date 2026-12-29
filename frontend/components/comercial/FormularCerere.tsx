"use client";
import { useEffect, useMemo, useState } from 'react';
import { Check, Package, Plus, Ruler, Send, Trash2 } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { DEADLINE, DEPARTAMENTE, SURSE, SURSE_PRET, type Departament } from '@/lib/comercial';
import Imagini, { useImaginiLocale } from './Imagini';
import Tipologii from './Tipologii';
import AlegeProduse, { type ProdusPus } from '@/components/estimare/AlegeProduse';
import { AlegeReferinte, RandReferinta } from '@/components/estimare/ProduseReferinta';
import type { ProdusClient } from '@/lib/produseClient';
import { mesajEroare } from '@/lib/apel';
import { Alegere, Avertizare, Buton, Camp, Card, Intrare, Optiuni, Text } from '@/components/ui/Baza';

export type DateCerere = { titlu: string; client: string; client_ref: string; client_nou: boolean; contact: string; sursa: keyof typeof SURSE; email_titluri: string; tipologii: string[]; detalii: string; deadline_tip: keyof typeof DEADLINE; deadline: string; sursa_pret: keyof typeof SURSE_PRET; departamente: string[]; colaboratori: string[]; produse?: ProdusPus[]; referinte?: ProdusClient[] };
export const CERERE_GOALA: DateCerere = { titlu: '', client: '', client_ref: '', client_nou: true, contact: '', sursa: 'email', email_titluri: '', tipologii: [], detalii: '', deadline_tip: 'fix', deadline: '', sursa_pret: 'cotatie', departamente: ['proiectare'], colaboratori: [] };
const EXPLICATII = { vanzari: 'Știi prețul și faci oferta fără alte departamente.', istoric: 'Pornești de la o lucrare asemănătoare.', cotatie: 'Fiecare departament ales preia separat și răspunde cu prețul lui.' };
type Client = { id: string; nume: string; persoana_contact?: string; telefon?: string };
type Om = { id: string; nume_complet?: string; name?: string; roluri?: string[]; dezactivat?: boolean };
export default function FormularCerere({ initial = CERERE_GOALA, eticheta, onTrimite, onRenunta, cuImagini = false, cuProduse = false }: { initial?: DateCerere; eticheta: string; cuImagini?: boolean; cuProduse?: boolean; onTrimite: (d: DateCerere, fisiere: File[]) => Promise<void>; onRenunta: () => void }) {
  const [d, setD] = useState(initial), [clienti, setClienti] = useState<Client[]>([]), [colegi, setColegi] = useState<Om[]>([]), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), [cauta, setCauta] = useState(false), [fisiere, setFisiere] = useState<File[]>([]), imagini = useImaginiLocale(fisiere);
  const pune = (x: Partial<DateCerere>) => setD(v => ({ ...v, ...x }));
  useEffect(() => { void Promise.all([
    pb.collection('clienti').getFullList<Client>({ sort: 'nume', fields: 'id,nume,persoana_contact,telefon', requestKey: null }).then(setClienti).catch(() => {}),
    pb.collection('users').getFullList<Om>({ fields: 'id,nume_complet,name,roluri,dezactivat', requestKey: null }).then(setColegi).catch(() => {}),
  ]); }, []);
  const produse = d.produse || [], [catalog, setCatalog] = useState(false), referinte = d.referinte || [], [alegeReferinte, setAlegeReferinte] = useState(false), rand = (p: ProdusPus) => `${p.nume}: ${p.cantitate.toLocaleString('ro-RO', { maximumFractionDigits: 4 })} ${p.um}`;
  // Denumirea și detaliile urmează produsele alese numai cât timp nu le-a scris omul altfel.
  const puneProduse = (noi: ProdusPus[]) => setD(v => { const vechi = v.produse || [], titlu = (l: ProdusPus[]) => l.map(p => p.nume).join(', ').slice(0, 200), detalii = (l: ProdusPus[]) => l.map(rand).join('\n'); return { ...v, produse: noi, titlu: !v.titlu.trim() || v.titlu === titlu(vechi) ? titlu(noi) : v.titlu, detalii: !v.detalii.trim() || v.detalii === detalii(vechi) ? detalii(noi) : v.detalii, ...(!vechi.length && noi.length ? { sursa_pret: 'vanzari' as const } : {}) }; });
  const simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const gasiti = useMemo(() => d.client.trim() ? clienti.filter(c => simplu(c.nume).includes(simplu(d.client.trim()))).slice(0, 6) : clienti.slice(0, 6), [clienti, d.client]);
  const lipsa = [!d.tipologii.length && 'tipologia', !d.client.trim() && 'clientul', !d.titlu.trim() && 'denumirea', d.sursa === 'email' && !d.email_titluri.trim() && 'titlul e-mailului', d.deadline_tip === 'fix' && !d.deadline && 'data termenului', !d.detalii.trim() && 'detaliile', d.sursa_pret === 'cotatie' && !d.departamente.length && 'departamentele'].filter(Boolean) as string[];
  const trimite = async () => { if (lipsa.length) return setEroare(`Mai completează: ${lipsa.join(', ')}.`); setOcupat(true); setEroare(''); try { await onTrimite(d, fisiere); } catch (e) { setEroare(mesajEroare(e)); setOcupat(false); } };
  const comuta = (lista: string[], v: string) => lista.includes(v) ? lista.filter(x => x !== v) : [...lista, v];
  return <form className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" onSubmit={e => { e.preventDefault(); void trimite(); }}>
    <div className="min-w-0 space-y-5">
      <Card ancora="cerere-client" titlu="Clientul și lucrarea"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="relative"><Camp nume="Client" obligatoriu ajutor={d.client && !d.client_ref ? 'Client nou: va fi adăugat în lista de clienți.' : undefined}><Intrare autoComplete="off" value={d.client} maxLength={200} placeholder="Caută sau scrie un client nou" onFocus={() => setCauta(true)} onBlur={() => setTimeout(() => setCauta(false), 150)} onChange={e => { const v = e.target.value, c = clienti.find(x => simplu(x.nume) === simplu(v.trim())); pune({ client: v, client_ref: c?.id || '', client_nou: !c }); setCauta(true); }}/></Camp>
          {cauta && gasiti.length > 0 && !d.client_ref && <ul className="absolute left-0 right-0 top-[4.4rem] z-20 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">{gasiti.map(c => <li key={c.id}><button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { pune({ client: c.nume, client_ref: c.id, client_nou: false, contact: d.contact || [c.persoana_contact, c.telefon].filter(Boolean).join(' · ') }); setCauta(false); }} className="w-full px-3 py-2 text-left text-sm hover:bg-indigo-50">{c.nume}</button></li>)}</ul>}</div>
        <Camp nume="Persoană de contact"><Intrare value={d.contact} maxLength={200} onChange={e => pune({ contact: e.target.value })}/></Camp>
        <Camp nume="Denumirea lucrării" obligatoriu className="sm:col-span-2"><Intrare value={d.titlu} maxLength={200} placeholder="ex. Casetă luminoasă fațadă magazin" onChange={e => pune({ titlu: e.target.value })}/></Camp>
        <div className="sm:col-span-2"><p className="mb-1.5 text-xs font-semibold text-slate-700">Tipologie<span className="text-red-600" aria-hidden="true"> *</span></p><Tipologii alese={d.tipologii} onSchimba={tipologii => pune({ tipologii })}/></div>
      </div></Card>
      {cuProduse && <Card ancora="cerere-catalog" titlu="Produse din catalog" descriere="Opțional. Intră în cerere gata calculate; le poți personaliza în Estimare și materiale." actiuni={<Buton mic icon={Package} onClick={() => setCatalog(true)}>Adaugă din catalog</Buton>}>
        {!produse.length ? <p className="text-sm text-slate-500">Niciun produs ales.</p> : <ul className="divide-y divide-slate-100">{produse.map((p, i) => <li key={`${p.id}-${i}`} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          {p.poza
            // eslint-disable-next-line @next/next/no-img-element -- poză din baza firmei, deja micșorată
            ? <img src={p.poza} alt="" className="h-10 w-14 shrink-0 rounded border border-slate-200 object-contain"/> : <span className="grid h-10 w-14 shrink-0 place-items-center rounded bg-slate-100 text-slate-400"><Package size={18}/></span>}
          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">{p.nume}</span><span className="text-sm tabular-nums text-slate-600">{p.cantitate.toLocaleString('ro-RO', { maximumFractionDigits: 4 })} {p.um}</span>
          <button type="button" aria-label={`Scoate ${p.nume}`} onClick={() => puneProduse(produse.filter((_, k) => k !== i))} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 size={15}/></button></li>)}</ul>}</Card>}
      {cuProduse && <Card ancora="cerere-referinte" titlu="Produse de referință" descriere="Opțional. Produsele clientului pentru care construiești, cu cotele și pozele lor." actiuni={<Buton mic icon={Ruler} onClick={() => setAlegeReferinte(true)}>Alege din bibliotecă</Buton>}>
        {!referinte.length ? <p className="text-sm text-slate-500">Niciun produs ales.</p> : <ul className="divide-y divide-slate-100">{referinte.map(p => <RandReferinta key={p.id} p={p} onScoate={() => pune({ referinte: referinte.filter(x => x.id !== p.id) })}/>)}</ul>}</Card>}
      <Card ancora="cerere-detalii" titlu="Ce cere clientul"><div className="space-y-4">
        <Camp nume="Detalii" obligatoriu ajutor="Dimensiuni, materiale, cantități, montaj, tot ce îi trebuie celui care calculează."><Text rows={7} value={d.detalii} maxLength={20000} onChange={e => pune({ detalii: e.target.value })}/></Camp>
        {cuImagini && <div><p className="mb-1.5 text-xs font-semibold text-slate-700">Imagini și fișiere</p><Imagini lista={imagini} onAdauga={f => setFisiere(v => [...v, ...f])} onSterge={k => setFisiere(v => v.filter((_, i) => String(i) !== k))}/></div>}
        <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]"><Camp nume="Cum a venit"><Alegere value={d.sursa} onChange={e => pune({ sursa: e.target.value as DateCerere['sursa'] })}>{Object.entries(SURSE).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</Alegere></Camp>
          <Camp nume="Titlul e-mailului" obligatoriu={d.sursa === 'email'} ajutor="Copiază titlul exact, ca să găsiți conversația. Unul pe rând."><Text rows={2} value={d.email_titluri} onChange={e => pune({ email_titluri: e.target.value })}/></Camp></div>
      </div></Card>
      <Card ancora="cerere-termen" titlu="Termen"><Optiuni eticheta="Tipul termenului" valoare={d.deadline_tip} onSchimba={v => pune({ deadline_tip: v })} optiuni={Object.entries(DEADLINE) as [keyof typeof DEADLINE, string][]}/>
        {['fix', 'flexibil'].includes(d.deadline_tip) && <Camp nume="Data" obligatoriu={d.deadline_tip === 'fix'} className="mt-4 max-w-56"><Intrare type="date" value={d.deadline} onChange={e => pune({ deadline: e.target.value })}/></Camp>}
        <p className="mt-3 text-xs text-slate-500">Termenul cerut de client nu mută calendarul. Data de producție o stabilește directorul de producție.</p></Card>
    </div>
    <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
      <Card ancora="cerere-pret" titlu="De unde vine prețul"><div role="radiogroup" aria-label="Sursa prețului" className="space-y-2">{(Object.keys(SURSE_PRET) as (keyof typeof SURSE_PRET)[]).map(v => <button key={v} type="button" role="radio" aria-checked={d.sursa_pret === v} onClick={() => pune({ sursa_pret: v })} className={`w-full border p-3 text-left ${d.sursa_pret === v ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}><span className="block text-sm font-semibold text-slate-800">{SURSE_PRET[v]}</span><span className="mt-0.5 block text-xs text-slate-500">{EXPLICATII[v]}</span></button>)}</div>
        {d.sursa_pret === 'cotatie' && <fieldset className="mt-4"><legend className="mb-2 text-xs font-semibold text-slate-700">Cine răspunde</legend><div className="space-y-1.5">{(Object.keys(DEPARTAMENTE) as Departament[]).map(x => <label key={x} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" checked={d.departamente.includes(x)} onChange={() => pune({ departamente: comuta(d.departamente, x) })}/>{DEPARTAMENTE[x]}</label>)}</div></fieldset>}</Card>
      <Card ancora="cerere-colegi" titlu="Colegi pe aceeași cerere" descriere="Pot răspunde, oferta și transforma în comandă."><div className="flex flex-wrap gap-1.5">{colegi.filter(c => c.id !== pb.authStore.record?.id && !c.dezactivat && c.roluri?.includes('vanzari')).map(c => { const ales = d.colaboratori.includes(c.id); return <button key={c.id} type="button" aria-pressed={ales} onClick={() => pune({ colaboratori: comuta(d.colaboratori, c.id) })} className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs ${ales ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 text-slate-600'}`}>{ales ? <Check size={12}/> : <Plus size={12}/>}{c.nume_complet || c.name}</button>; })}{!colegi.some(c => c.id !== pb.authStore.record?.id && !c.dezactivat && c.roluri?.includes('vanzari')) && <p className="text-xs text-slate-500">Nu există alți agenți.</p>}</div></Card>
      <div>{eroare && <Avertizare ton="red">{eroare}</Avertizare>}<div className="flex gap-2"><Buton type="submit" fel="principal" icon={Send} ocupat={ocupat} className="flex-1">{eticheta}</Buton><Buton onClick={onRenunta}>Renunță</Buton></div></div>
    </div>
  {catalog && <AlegeProduse onInchide={() => setCatalog(false)} onAdauga={p => { puneProduse([...produse, ...p]); setCatalog(false); }}/>}{alegeReferinte && <AlegeReferinte puse={referinte.map(p => p.id)} onInchide={() => setAlegeReferinte(false)} onAdauga={p => { pune({ referinte: [...referinte, ...p] }); setAlegeReferinte(false); }}/>}</form>;
}
