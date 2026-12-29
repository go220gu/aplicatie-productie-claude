"use client";
import { useMemo, useState } from 'react';
import { Check, ImageOff, Plus, Ruler, Search, X } from 'lucide-react';
import { simplu } from '@/components/estimare/AlegeProduse';
import { Alegere, Avertizare, Buton, ButonLink, Card, Dialog, Gol, Intrare, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { mesajEroare } from '@/lib/apel';
import pb from '@/lib/pocketbase';
import { caProdusClient, dimensiuni, greutateText, LIMITA_REFERINTE, PRODUSE_CLIENTI, type ProdusClient } from '@/lib/produseClient';

export const pozaClient = (p: ProdusClient, nume = p.poze[0], thumb = '600x450') => nume ? pb.files.getURL(p, nume, thumb ? { thumb } : {}) : '';
export const cautaClient = (p: ProdusClient) => simplu(`${p.brand} ${p.nume} ${p.categorie} ${p.cod} ${p.note}`);
const cuvinte = (text: string, cauta: string) => simplu(cauta).split(/\s+/).filter(Boolean).every(c => text.includes(c));
export const potriviri = (lista: ProdusClient[], cauta: string, brand: string) => lista.filter(p => (!brand || p.brand === brand) && cuvinte(cautaClient(p), cauta));
export const branduri = (lista: ProdusClient[]) => [...new Set(lista.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'ro'));

export function PozaMica({ p, className = 'h-12 w-16' }: { p: ProdusClient; className?: string }) {
  const poza = pozaClient(p);
  return poza
    // eslint-disable-next-line @next/next/no-img-element -- poză din baza firmei, deja micșorată
    ? <img src={poza} alt="" className={`${className} shrink-0 rounded border border-slate-200 bg-white object-contain`}/> : <span className={`${className} grid shrink-0 place-items-center rounded bg-slate-100 text-slate-400`}><ImageOff size={18}/></span>;
}
/** Alegerea din biblioteca produselor clienților, cu același aspect ca „Adaugă din catalog”. */
export function AlegeReferinte({ puse, comanda, onInchide, onAdauga }: { puse: string[]; comanda?: string; onInchide: () => void; onAdauga: (p: ProdusClient[]) => Promise<void> | void }) {
  const { date, eroare: citire, incarcat } = useDate(async () => (await pb.collection(PRODUSE_CLIENTI).getFullList({ filter: 'arhivat=false', sort: 'brand,nume', requestKey: null })).map(caProdusClient), [PRODUSE_CLIENTI]), editabil = usePermissions().can('produse_standard') === 'edit';
  const [cauta, setCauta] = useState(''), [brand, setBrand] = useState(''), [alese, setAlese] = useState<string[]>([]), [ocupat, setOcupat] = useState(false), [eroare, setEroare] = useState('');
  const libere = useMemo(() => (date || []).filter(p => !puse.includes(p.id)), [date, puse]), lista = potriviri(libere, cauta, brand), marci = branduri(libere);
  const adauga = async () => { if (puse.length + alese.length > LIMITA_REFERINTE) return setEroare(`O lucrare are cel mult ${LIMITA_REFERINTE} de produse de referință.`); setOcupat(true); setEroare(''); try { await onAdauga(libere.filter(p => alese.includes(p.id))); } catch (e) { setEroare(mesajEroare(e)); setOcupat(false); } };
  const nou = editabil && <ButonLink icon={Plus} target="_blank" href={`/produse-standard/client/nou${comanda ? `?comanda=${comanda}` : ''}`}>Măsoară un produs nou</ButonLink>;
  return <Dialog lat titlu="Produse de referință" descriere="Produsele clientului pentru care construiești. Vezi cotele și pozele lor lângă calcule; nu intră în preț." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!alese.length} onClick={() => void adauga()}>{alese.length > 1 ? `Adaugă ${alese.length} produse` : 'Adaugă produsul'}</Buton></>}>
    <Avertizare ton="red">{eroare || citire}</Avertizare>
    {!incarcat && !citire ? <SeIncarca/> : !libere.length ? !citire && <Gol icon={Ruler} titlu={date?.length ? 'Toate produsele sunt deja adăugate' : 'Biblioteca este goală'} text="Măsoară și pozează un produs primit de la client; îl găsești apoi aici la orice lucrare." actiune={nou}/> : <>
      <div className="flex flex-wrap gap-2"><div className="relative min-w-48 flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><Intrare autoFocus aria-label="Caută în bibliotecă" placeholder="Caută după brand, denumire sau cod" className="!pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></div>{marci.length > 1 && <Alegere aria-label="Brandul" className="!w-auto" value={brand} onChange={e => setBrand(e.target.value)}><option value="">Toate brandurile</option>{marci.map(b => <option key={b}>{b}</option>)}</Alegere>}{nou}</div>
      {!lista.length && <p className="py-6 text-center text-sm text-slate-500">Niciun produs nu se potrivește.</p>}
      <ul className="space-y-2">{lista.map(p => { const ales = alese.includes(p.id); return <li key={p.id} className={`rounded-lg border p-2.5 ${ales ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
        <button type="button" aria-pressed={ales} aria-label={`Alege ${p.nume}`} onClick={() => setAlese(v => ales ? v.filter(x => x !== p.id) : [...v, p.id])} className="flex w-full min-w-0 items-center gap-3 text-left"><span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${ales ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'}`}>{ales && <Check size={14}/>}</span><PozaMica p={p}/>
          <span className="min-w-0"><span className="block break-words text-sm font-semibold text-slate-900">{p.nume}</span><span className="block text-xs text-slate-500">{[p.brand, dimensiuni(p) || 'nemăsurat'].join(' · ')}</span></span></button></li>; })}</ul></>}
  </Dialog>;
}
export function RandReferinta({ p, onScoate, cote = false }: { p: ProdusClient; onScoate?: () => void; cote?: boolean }) {
  return <li className="py-3 first:pt-0 last:pb-0"><div className="flex items-start gap-3"><PozaMica p={p} className="h-14 w-14"/>
    <div className="min-w-0 flex-1"><a href={`/produse-standard/client/${p.id}`} target="_blank" rel="noreferrer" title="Deschide produsul în altă filă" className="block break-words text-sm font-semibold text-slate-900 hover:text-indigo-700 hover:underline">{p.nume}</a><p className="text-xs text-slate-500">{p.brand}</p><p className="mt-0.5 flex flex-wrap gap-x-2 text-sm font-medium tabular-nums text-slate-800"><span className="whitespace-nowrap">{dimensiuni(p) || <span className="text-amber-700">Fără cote</span>}</span>{p.greutate > 0 && <span className="font-normal text-slate-500">{greutateText(p.greutate)}</span>}</p></div>
    {onScoate && <button type="button" aria-label={`Scoate ${p.nume}`} onClick={onScoate} className="p-1.5 text-slate-400 hover:text-red-600"><X size={15}/></button>}</div>
    {cote && p.cote.length > 0 && <dl className="mt-2 max-w-xs space-y-0.5 text-xs text-slate-600">{p.cote.map((c, i) => <div key={i} className="flex justify-between gap-3"><dt className="min-w-0 break-words">{c.nume}</dt><dd className="shrink-0 tabular-nums text-slate-800">{c.valoare.toLocaleString('ro-RO')} mm</dd></div>)}</dl>}{cote && p.note && <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap break-words text-xs text-slate-600">{p.note}</p>}</li>;
}
/** Referințele unei lucrări, aceleași în cerere, în Estimare și materiale și în comanda care vine din ele. */
export default function ProduseReferinta({ comanda, blocat = false, panou = false }: { comanda: string; blocat?: boolean; panou?: boolean }) {
  const { can, loading } = usePermissions(), vede = !loading && can('produse_standard') !== 'none', [alege, setAlege] = useState(false), [eroare, setEroare] = useState('');
  const { date, reincarca } = useDate(vede ? async () => { const c = await pb.collection('comenzi').getOne(comanda, { fields: 'id,produse_client,expand', expand: 'produse_client', requestKey: null }); return { id: (c.produse_client || []) as string[], produse: ((c.expand?.produse_client || []) as Parameters<typeof caProdusClient>[0][]).map(caProdusClient) }; } : null, [PRODUSE_CLIENTI], comanda);
  if (!vede || !date || (blocat && !date.produse.length)) return null;
  const schimba = async (x: Record<string, unknown>) => { await pb.collection('comenzi').update(comanda, x, { requestKey: null }); await reincarca(); };
  const scoate = async (id: string) => { setEroare(''); try { await schimba({ 'produse_client-': id }); } catch (e) { setEroare(mesajEroare(e)); } };
  const buton = !blocat && <Buton mic icon={Plus} onClick={() => setAlege(true)}>Adaugă</Buton>, corp = <><Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>{!date.produse.length ? <p className="text-sm text-slate-500">Construiești ceva pentru un produs al clientului? Adaugă-l, ca să ai cotele la îndemână.</p> : <ul className="divide-y divide-slate-100">{date.produse.map(p => <RandReferinta key={p.id} p={p} cote onScoate={blocat ? undefined : () => void scoate(p.id)}/>)}</ul>}</>;
  return <>{panou ? <section aria-label="Produse de referință" className={date.produse.length ? 'order-first border-b border-slate-200 pb-4 last:border-0' : 'border-t border-slate-200 pt-4 first:border-0 first:pt-0'}><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Produse de referință</h3>{buton}</div>{corp}</section> : <Card titlu="Produse de referință" actiuni={buton}>{corp}</Card>}
    {alege && <AlegeReferinte puse={date.id} comanda={comanda} onInchide={() => setAlege(false)} onAdauga={async p => { await schimba({ 'produse_client+': p.map(x => x.id) }); setAlege(false); }}/>}</>;
}
