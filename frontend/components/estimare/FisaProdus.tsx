"use client";
import { useMemo, useState } from 'react';
import { Archive, Copy, FileDown, RotateCcw, Save, Send } from 'lucide-react';
import { cantitateDin } from '@/components/estimare/AlegeProduse';
import OfertaPdfRapida from '@/components/estimare/OfertaPdfRapida';
import TabeleConsum, { type Consumuri } from '@/components/estimare/TabeleConsum';
import Imagini, { useImaginiLocale } from '@/components/comercial/Imagini';
import { Alegere, Avertizare, Buton, ButonLink, Camp, Card, Eticheta, Intrare, Pagina, Text } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { useNomenclatoare } from '@/hooks/useNomenclatoare';
import { usePermissions } from '@/hooks/usePermissions';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import pb from '@/lib/pocketbase';
import { consumDinTabel, consumPentru, SECTIUNI } from '@/lib/produseCatalog';
import { LIMITA_POZE, productImageUrl, saveStandardProduct, TIPURI_POZA } from '@/lib/standardProductStore';
import { calculateProduct, CONSUMPTION_LABELS, money, PRODUCT_COLLECTION, type Currency, type ProductData, type StandardProduct } from '@/lib/standardProducts';

export type Pornire = { produs: StandardProduct | null; date: ProductData; poze: File[]; curs: number };
type Schita = { name: string; code: string; category: string; description: string; unit: string; lot: string; adaos: string; curs: string; currency: Currency };
const scrie = (n: number) => Number.isFinite(n) ? String(n).replace('.', ',') : '', numar = (v: string) => v.trim() ? Number(v.trim().replace(',', '.')) : NaN;
const schitaDin = (d: ProductData, curs: number): Schita => ({ name: d.name, code: d.code, category: d.category, description: d.description, unit: d.unit, lot: scrie(d.baseQuantity), adaos: scrie(d.markup), curs: scrie(curs > 0 ? curs : d.exchangeRate), currency: d.currency });
const tabelDin = (d: ProductData): Consumuri => consumPentru({ consumption: d.consumption, baseQuantity: 1 });
const mesaj = (e: unknown) => JSON.stringify((e as { response?: unknown }).response || '').includes('validation_not_unique') ? 'Codul este folosit deja la alt produs din catalog, poate unul arhivat. Alege altul.' : e instanceof Error && e.message && !/^(Failed|Something)/.test(e.message) ? e.message : 'Produsul nu a putut fi salvat. Verifică legătura și încearcă din nou.';

export default function FisaProdus({ pornire, editabil, dinEstimare, salvat: tocmaiSalvat, inapoi, onCreat }: { salvat: boolean; pornire: Pornire; editabil: boolean; dinEstimare: boolean; inapoi: { href: string; nume: string }; onCreat: (id: string) => void }) {
  const [produs, setProdus] = useState(pornire.produs), [s, setS] = useState(() => schitaDin(pornire.date, pornire.curs)), [tabel, setTabel] = useState(() => tabelDin(pornire.date)), [pastrate, setPastrate] = useState(pornire.produs?.images || []), [fisiere, setFisiere] = useState(pornire.poze), poze = useImaginiLocale(fisiere);
  const [eroare, setEroare] = useState(''), [gata, setGata] = useState(tocmaiSalvat ? 'Produsul a fost salvat în catalog.' : ''), [ocupat, setOcupat] = useState(''), [proba, setProba] = useState(''), [pdf, setPdf] = useState(false);
  const nomenclator = useNomenclatoare(), { can } = usePermissions();
  const { date: categorii } = useDate(async () => [...new Set((await pb.collection(PRODUCT_COLLECTION).getFullList({ fields: 'category', requestKey: null })).map(p => String(p.category || '')).filter(Boolean))].sort(), []);
  const amprenta = (a: Schita, t: Consumuri, p: string[], f: File[]) => JSON.stringify([a, t, p, f.map(x => [x.name, x.size, x.lastModified])]), acum = amprenta(s, tabel, pastrate, fisiere), [salvat, setSalvat] = useState(() => pornire.produs ? acum : amprenta(schitaDin(pornire.date, pornire.curs), tabel, [], [])), modificat = acum !== salvat;
  useUnsavedChanges(() => editabil && modificat && ocupat !== 'salveaza');
  const pune = (x: Partial<Schita>) => { setS(v => ({ ...v, ...x })); setGata(''); };
  const date = useMemo<ProductData>(() => ({ name: s.name, code: s.code, category: s.category, description: s.description, unit: s.unit, baseQuantity: numar(s.lot), exchangeRate: numar(s.curs), markup: numar(s.adaos), currency: s.currency, consumption: consumDinTabel(tabel) }), [s, tabel]);
  const incomplete = date.consumption.filter(r => !Number.isFinite(r.price) || !Number.isFinite(r.quantity)).length, faraPret = date.consumption.filter(r => r.price === 0).length, cantitate = proba.trim() ? cantitateDin(proba) : date.baseQuantity;
  const calcul = (() => { try { const c = calculateProduct(date, cantitate ?? NaN); return Number.isFinite(c.cost) && Number.isFinite(c.unitPrice) ? c : null; } catch { return null; } })();
  const adaugaPoze = (f: File[]) => { const bune = f.filter(x => TIPURI_POZA.includes(x.type) && x.size <= 8 * 1048576), loc = LIMITA_POZE - pastrate.length - fisiere.length; setFisiere(v => [...v, ...bune.slice(0, Math.max(0, loc))]); setEroare(bune.length < f.length ? 'Pozele trebuie să fie JPG, PNG sau WebP, de cel mult 8 MB fiecare.' : bune.length > loc ? `Un produs are cel mult ${LIMITA_POZE} poze.` : ''); setGata(''); };
  const salveaza = async () => {
    setOcupat('salveaza'); setEroare(''); setGata('');
    try { const p = await saveStandardProduct(date, produs, pastrate, fisiere); setProdus(p); setPastrate(p.images); setFisiere([]); setSalvat(amprenta(s, tabel, p.images, [])); setGata('Produsul a fost salvat în catalog.'); if (!produs) onCreat(p.id); }
    catch (e) { setEroare(mesaj(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setOcupat(''); }
  };
  const arhiveaza = async () => { if (!produs) return; setOcupat('arhiva'); setEroare(''); try { await pb.collection(PRODUCT_COLLECTION).update(produs.id, { archived: !produs.archived }, { requestKey: null }); setProdus({ ...produs, archived: !produs.archived }); } catch (e) { setEroare(mesaj(e)); } finally { setOcupat(''); } };
  const lista = [...pastrate.map(n => ({ cheie: `v:${n}`, nume: n, url: produs ? productImageUrl(produs, n) : '', mica: produs ? `${productImageUrl(produs, n)}?thumb=600x450` : '' })), ...poze.map(p => ({ ...p, cheie: `n:${p.cheie}` }))];
  return <Pagina lat titlu={produs ? s.name || 'Produs' : 'Produs nou'} subtitlu={produs?.archived ? <Eticheta>Arhivat: nu mai apare la „Adaugă din catalog”</Eticheta> : 'Îl calculezi o dată, apoi îl pui în orice cerere cu cantitatea dorită.'} inapoi={inapoi} actiuni={<>
      {editabil && produs && <Buton fel="discret" icon={produs.archived ? RotateCcw : Archive} ocupat={ocupat === 'arhiva'} onClick={() => void arhiveaza()}>{produs.archived ? 'Scoate din arhivă' : 'Arhivează'}</Buton>}
      {editabil && produs && <ButonLink icon={Copy} href={`/produse-standard/nou?din=${produs.id}`}>Duplică</ButonLink>}
      {editabil && produs && !produs.archived && <Buton icon={FileDown} disabled={modificat} title={modificat ? 'Salvează întâi modificările' : undefined} onClick={() => setPdf(true)}>Ofertă PDF</Buton>}
      {produs && !produs.archived && !modificat && can('cereri') === 'edit' && <ButonLink icon={Send} href={`/cereri/nou?produs=${produs.id}${proba.trim() && cantitate ? `&cantitate=${cantitate}` : ''}`}>Cerere nouă cu produsul</ButonLink>}
      {editabil && <Buton fel="principal" icon={Save} ocupat={ocupat === 'salveaza'} disabled={!!produs && !modificat} onClick={() => void salveaza()}>Salvează</Buton>}</>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setGata('')}>{gata}</Avertizare>
    {dinEstimare && !produs && <Avertizare ton="blue">Pornit de la articolul calculat. Verifică denumirea, descrierea pentru client și ce se consumă o singură dată pe lot, apoi salvează. Estimarea rămâne neschimbată.</Avertizare>}
    {nomenclator.lipsa && <Avertizare>Magazia sau lista de procese nu s-a încărcat. Poți scrie rândurile de mână.</Avertizare>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <Card titlu="Produsul"><fieldset disabled={!editabil} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Camp nume="Denumire" obligatoriu className="sm:col-span-2"><Intrare maxLength={180} value={s.name} placeholder="ex. Display de podea cu 4 polițe" onChange={e => pune({ name: e.target.value })}/></Camp>
          <Camp nume="Categorie"><Intrare maxLength={100} list="categorii-produse" value={s.category} placeholder="ex. Displayuri" onChange={e => pune({ category: e.target.value })}/></Camp><datalist id="categorii-produse">{categorii?.map(c => <option key={c} value={c}/>)}</datalist>
          <Camp nume="Cod"><Intrare maxLength={80} value={s.code} onChange={e => pune({ code: e.target.value })}/></Camp>
          <Camp nume="Descriere pentru client" className="sm:col-span-2" ajutor="Dimensiuni, materiale, finisaje. Apare în ofertă; costurile nu apar."><Text rows={5} maxLength={6000} value={s.description} onChange={e => pune({ description: e.target.value })}/></Camp>
        </fieldset></Card>
        <Card titlu="Poze și randări" descriere={`Prima este coperta. Cel mult ${LIMITA_POZE}, JPG, PNG sau WebP.`}>{!lista.length && !editabil ? <p className="text-sm text-slate-500">Fără poze.</p> : <Imagini lista={lista} ocupat={ocupat === 'salveaza'} onAdauga={editabil && lista.length < LIMITA_POZE ? adaugaPoze : undefined} onSterge={editabil ? k => { setGata(''); if (k.startsWith('v:')) setPastrate(v => v.filter(n => n !== k.slice(2))); else setFisiere(v => v.filter((_, i) => `n:${i}` !== k)); } : undefined}/>}</Card>
      </div>
      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <Card titlu="Preț de vânzare" descriere="Fără TVA"><p className="text-3xl font-bold tabular-nums text-slate-900">{calcul ? money(calcul.unitPrice, s.currency) : '—'}<span className="ml-1.5 text-sm font-normal text-slate-500">pe {s.unit || 'buc'}</span></p>
          <Camp nume={`Calculează pentru (${s.unit || 'buc'})`} className="mt-4"><Intrare inputMode="decimal" value={proba} placeholder={s.lot} onChange={e => setProba(e.target.value)}/></Camp>
          {calcul && <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm">{SECTIUNI.map(k => <div key={k} className="flex justify-between gap-3 text-slate-600"><dt>{CONSUMPTION_LABELS[k]}</dt><dd className="tabular-nums">{money(calcul.groups[k], s.currency)}</dd></div>)}<div className="flex justify-between gap-3 border-t border-slate-100 pt-1.5"><dt>Cost pe {s.unit || 'buc'}</dt><dd className="tabular-nums">{money(calcul.costPerUnit, s.currency)}</dd></div><div className="flex justify-between gap-3 font-semibold text-slate-900"><dt>Total vânzare</dt><dd className="tabular-nums">{money(calcul.unitPrice * (cantitate || 0), s.currency)}</dd></div></dl>}
          {incomplete > 0 && <p className="mt-3 text-xs text-amber-700">{incomplete === 1 ? 'Un rând nu are preț sau cantitate.' : `${incomplete} rânduri nu au preț sau cantitate.`}</p>}{faraPret > 0 && <p className="mt-3 text-xs text-amber-700">{faraPret === 1 ? 'Un rând are prețul zero.' : `${faraPret} rânduri au prețul zero.`}</p>}</Card>
        <Card titlu="Cum se calculează"><fieldset disabled={!editabil} className="grid min-w-0 grid-cols-2 gap-3">
          <Camp nume="Consum pentru" obligatoriu><Intrare inputMode="decimal" value={s.lot} onChange={e => pune({ lot: e.target.value })}/></Camp><Camp nume="Unitatea" obligatoriu><Intrare maxLength={20} value={s.unit} onChange={e => pune({ unit: e.target.value })}/></Camp>
          <Camp nume="Adaos (%)" obligatoriu><Intrare inputMode="decimal" value={s.adaos} onChange={e => pune({ adaos: e.target.value })}/></Camp><Camp nume="Moneda"><Alegere value={s.currency} onChange={e => pune({ currency: e.target.value as Currency })}><option value="RON">RON</option><option value="EUR">EUR</option></Alegere></Camp>
          {pornire.curs > 0 ? <p className="col-span-2 text-xs text-slate-500">Curs 1 EUR = {s.curs} RON, din setările firmei.</p> : <Camp nume="Curs EUR/RON" obligatoriu className="col-span-2"><Intrare inputMode="decimal" value={s.curs} onChange={e => pune({ curs: e.target.value })}/></Camp>}
        </fieldset></Card>
      </div>
    </div>
    <section className="mt-6"><h2 className="text-base font-semibold text-slate-900">Consumuri pentru {s.lot || '…'} {s.unit}</h2><p className="mb-3 mt-0.5 text-sm text-slate-500">La altă cantitate se înmulțesc proporțional. Bifează „O dată pe lot” la ce nu depinde de cantitate, cum sunt pregătirea sau reglajul.</p>
      <TabeleConsum fix blocat={!editabil} data={tabel} onChange={t => { setTabel({ materiale: t.materiale, procese: t.procese, ambalare: t.ambalare }); setGata(''); }} curs={date.exchangeRate} moneda={s.currency} {...nomenclator}/></section>
    {pdf && produs && <OfertaPdfRapida produse={[produs]} produs={produs} onInchide={() => setPdf(false)} onSalvat={() => { setPdf(false); setGata('Oferta a fost salvată în catalog și descărcată.'); }}/>}
  </Pagina>;
}
