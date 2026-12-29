"use client";
import { useMemo, useState } from 'react';
import { Check, Package, Search } from 'lucide-react';
import { Alegere, Avertizare, Buton, ButonLink, Dialog, Gol, Intrare, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { mesajEroare } from '@/lib/apel';
import pb from '@/lib/pocketbase';
import { LIMITA_PRODUSE } from '@/lib/produseCatalog';
import { useSetariFirma } from '@/lib/setariFirma';
import { asStandardProduct, productImageUrl } from '@/lib/standardProductStore';
import { calculateProduct, money, type StandardProduct } from '@/lib/standardProducts';

export type ProdusPus = { id: string; nume: string; um: string; cantitate: number; poza: string };
export const simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const cantitateDin = (v: string) => { const n = Number(v.trim().replace(',', '.')); return v.trim() && Number.isFinite(n) && n > 0 ? n : null; };
/** Prețul din catalog, la cursul de acum al firmei. */
export const pretProdus = (p: StandardProduct, cantitate = p.baseQuantity, curs = 0) => { try { const x = calculateProduct(p, cantitate, p.currency, curs > 0 ? curs : p.exchangeRate).unitPrice; return Number.isFinite(x) ? x : null; } catch { return null; } };
export const pozaProdus = (p: StandardProduct) => p.images[0] ? `${productImageUrl(p, p.images[0])}?thumb=600x450` : '';
export const usePoateCatalog = () => usePermissions().can('produse_standard') !== 'none';

/** Alegerea din catalog, aceeași în cererea nouă și în Estimare și materiale. */
export default function AlegeProduse({ onInchide, onAdauga }: { onInchide: () => void; onAdauga: (p: ProdusPus[]) => Promise<void> | void }) {
  const { date, eroare: citire, incarcat } = useDate(async () => (await pb.collection('produse_standard').getFullList({ filter: 'archived=false', sort: 'name', requestKey: null })).map(asStandardProduct), []);
  const firma = useSetariFirma(), [cauta, setCauta] = useState(''), [categorie, setCategorie] = useState(''), [alese, setAlese] = useState<Record<string, string>>({}), [ocupat, setOcupat] = useState(false), [eroare, setEroare] = useState('');
  const categorii = useMemo(() => [...new Set((date || []).map(p => p.category).filter(Boolean))].sort(), [date]);
  const lista = (date || []).filter(p => (!categorie || p.category === categorie) && simplu(`${p.name} ${p.code} ${p.category} ${p.description}`).includes(simplu(cauta.trim()))), puse = (date || []).filter(p => p.id in alese);
  const comuta = (p: StandardProduct) => setAlese(a => { if (p.id in a) return Object.fromEntries(Object.entries(a).filter(([k]) => k !== p.id)); return { ...a, [p.id]: String(p.baseQuantity) }; });
  const adauga = async () => {
    const gresit = puse.find(p => cantitateDin(alese[p.id]) === null); if (gresit) return setEroare(`Verifică cantitatea la „${gresit.name}”.`); if (puse.length > LIMITA_PRODUSE) return setEroare(`Alege cel mult ${LIMITA_PRODUSE} de produse odată.`);
    setOcupat(true); setEroare(''); try { await onAdauga(puse.map(p => ({ id: p.id, nume: p.name, um: p.unit, cantitate: cantitateDin(alese[p.id])!, poza: pozaProdus(p) }))); } catch (e) { setEroare(mesajEroare(e)); setOcupat(false); }
  };
  return <Dialog lat titlu="Adaugă din catalog" descriere="Consumurile se calculează pentru cantitatea cerută și le poți modifica apoi numai pentru lucrarea aceasta." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!puse.length} onClick={() => void adauga()}>{puse.length > 1 ? `Adaugă ${puse.length} produse` : 'Adaugă produsul'}</Buton></>}>
    <Avertizare ton="red">{eroare || citire}</Avertizare>
    {!incarcat && !citire ? <SeIncarca/> : !date?.length ? !citire && <Gol icon={Package} titlu="Catalogul este gol" text="Adaugă primul produs în Produse standardizate." actiune={<ButonLink href="/produse-standard">Deschide catalogul</ButonLink>}/> : <>
      <div className="flex flex-wrap gap-2"><div className="relative min-w-48 flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><Intrare autoFocus aria-label="Caută în catalog" placeholder="Caută după denumire, cod sau categorie" className="!pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></div>{categorii.length > 1 && <Alegere aria-label="Categoria" className="!w-auto" value={categorie} onChange={e => setCategorie(e.target.value)}><option value="">Toate categoriile</option>{categorii.map(c => <option key={c}>{c}</option>)}</Alegere>}</div>
      {!lista.length && <p className="py-6 text-center text-sm text-slate-500">Niciun produs nu se potrivește.</p>}
      <ul className="space-y-2">{lista.map(p => { const ales = p.id in alese, q = ales ? cantitateDin(alese[p.id]) : p.baseQuantity, pret = q ? pretProdus(p, q, firma?.curs) : null, poza = pozaProdus(p);
        return <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-lg border p-2.5 ${ales ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
          <button type="button" aria-pressed={ales} aria-label={`Alege ${p.name}`} onClick={() => comuta(p)} className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-left"><span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${ales ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'}`}>{ales && <Check size={14}/>}</span>
            {poza
              // eslint-disable-next-line @next/next/no-img-element -- poză din baza firmei, deja micșorată
              ? <img src={poza} alt="" className="h-12 w-16 shrink-0 rounded border border-slate-200 bg-white object-contain"/> : <span className="grid h-12 w-16 shrink-0 place-items-center rounded bg-slate-100 text-slate-400"><Package size={20}/></span>}
            <span className="min-w-0"><span className="block break-words text-sm font-semibold text-slate-900">{p.name}</span><span className="block truncate text-xs text-slate-500">{[p.code, p.category].filter(Boolean).join(' · ')}</span></span></button>
          {ales && <label className="flex items-center gap-1.5 text-xs text-slate-600"><Intrare aria-label={`Cantitate ${p.name}`} inputMode="decimal" className="!w-20 text-right" value={alese[p.id]} onChange={e => setAlese(a => ({ ...a, [p.id]: e.target.value }))}/>{p.unit}</label>}
          <span className="ml-auto w-28 text-right text-sm font-semibold tabular-nums">{pret === null ? '—' : money(pret, p.currency)}<span className="block text-xs font-normal text-slate-500">pe {p.unit}, fără TVA</span></span></li>; })}</ul></>}
  </Dialog>;
}
