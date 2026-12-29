"use client";
import { useState } from 'react';
import Link from 'next/link';
import { Archive, Copy, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import Imagini, { useImaginiLocale } from '@/components/comercial/Imagini';
import { pozaClient } from '@/components/estimare/ProduseReferinta';
import { Alegere, Avertizare, Buton, ButonLink, Camp, Card, Eticheta, Intrare, Pagina, Text } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { mesajEroare } from '@/lib/apel';
import pb from '@/lib/pocketbase';
import { ASEZARE, caProdusClient, greutateText, LIMITA_POZE_CLIENT, MARIME_POZA_CLIENT, PRODUSE_CLIENTI, spatiuPolita, type Asezare, type ProdusClient } from '@/lib/produseClient';
import { TIPURI_POZA } from '@/lib/standardProductStore';

const COTE = [['latime', 'Lățime (mm)', 'La produse rotunde, diametrul'], ['inaltime', 'Înălțime (mm)', 'Cu tot cu capac'], ['adancime', 'Adâncime (mm)', 'La produse rotunde, tot diametrul'], ['greutate', 'Greutate (g)', 'Plin, așa cum stă la raft']] as const;
type Masuri = Record<typeof COTE[number][0], string>;
export type Schita = Masuri & { nume: string; brand: string; categorie: string; cod: string; client: string; note: string; cote: { nume: string; valoare: string }[] };
const scrie = (n: number) => n ? String(n).replace('.', ',') : '', numar = (v: string) => v.trim() ? Number(v.trim().replace(',', '.')) : 0, bun = (v: string) => { const n = numar(v); return Number.isFinite(n) && n >= 0 && n < 1e7; };
export const schitaClient = (p: Partial<ProdusClient> = {}): Schita => ({ nume: p.nume || '', brand: p.brand || '', categorie: p.categorie || '', cod: p.cod || '', client: p.client || '', note: p.note || '', latime: scrie(p.latime || 0), inaltime: scrie(p.inaltime || 0), adancime: scrie(p.adancime || 0), greutate: scrie(p.greutate || 0), cote: (p.cote || []).map(c => ({ nume: c.nume, valoare: scrie(c.valoare) })) });
type Lucrare = { id: string; titlu: string; client: string; numar: string; status: string; cerere_ref: string };

export default function FisaProdusClient({ pornire, produs: initial, comanda, mesaj, editabil, inapoi, onCreat }: { pornire: Schita; produs: ProdusClient | null; comanda: string; mesaj: string; editabil: boolean; inapoi: { href: string; nume: string }; onCreat: (id: string, legat: '' | 'da' | 'nu') => void }) {
  const [produs, setProdus] = useState(initial), [s, setS] = useState(pornire), [pastrate, setPastrate] = useState(initial?.poze || []), [fisiere, setFisiere] = useState<File[]>([]), locale = useImaginiLocale(fisiere), { can } = usePermissions();
  const [eroare, setEroare] = useState(''), [gata, setGata] = useState(mesaj), [ocupat, setOcupat] = useState(''), [asezare, setAsezare] = useState(() => Object.fromEntries(Object.entries(ASEZARE).map(([k, v]) => [k, String(v)])) as Record<keyof Asezare, string>);
  const { date: liste } = useDate(async () => { const o = { requestKey: null }, [clienti, r] = await Promise.all([pb.collection('clienti').getFullList<{ id: string; nume: string }>({ sort: 'nume', fields: 'id,nume', ...o }), pb.collection(PRODUSE_CLIENTI).getFullList({ fields: 'brand,categorie', ...o })]), unice = (k: string) => [...new Set(r.map(x => String(x[k] || '')).filter(Boolean))].sort(); return { clienti, branduri: unice('brand'), categorii: unice('categorie') }; }, []);
  const { date: lucrari } = useDate(produs ? async () => (await pb.collection('comenzi').getList<Lucrare>(1, 20, { filter: pb.filter('produse_client.id ?= {:id}', { id: produs.id }), sort: '-created', fields: 'id,titlu,client,numar,status,cerere_ref', requestKey: null })).items : null, [], produs?.id || '');
  const amprenta = (a: Schita, p: string[], f: File[]) => JSON.stringify([a, p, f.map(x => [x.name, x.size, x.lastModified])]), acum = amprenta(s, pastrate, fisiere), [salvat, setSalvat] = useState(() => amprenta(initial ? pornire : schitaClient(), initial?.poze || [], [])), modificat = acum !== salvat;
  useUnsavedChanges(() => editabil && modificat && ocupat !== 'salveaza');
  const pune = (x: Partial<Schita>) => { setS(v => ({ ...v, ...x })); setGata(''); }, puneCota = (i: number, x: Partial<Schita['cote'][number]>) => pune({ cote: s.cote.map((c, k) => k === i ? { ...c, ...x } : c) });
  const adaugaPoze = (f: File[]) => { const bune = f.filter(x => TIPURI_POZA.includes(x.type) && x.size <= MARIME_POZA_CLIENT), loc = LIMITA_POZE_CLIENT - pastrate.length - fisiere.length; setFisiere(v => [...v, ...bune.slice(0, Math.max(0, loc))]); setEroare(bune.length < f.length ? 'Pozele trebuie să fie JPG, PNG sau WebP, de cel mult 15 MB fiecare.' : bune.length > loc ? `Un produs are cel mult ${LIMITA_POZE_CLIENT} poze.` : ''); setGata(''); };
  const salveaza = async () => {
    const cote = s.cote.filter(c => c.nume.trim() || c.valoare.trim());
    const gresit = [!s.nume.trim() && 'Completează denumirea.', !s.brand.trim() && 'Completează brandul.', ...COTE.map(([k, n]) => !bun(s[k]) && `Verifică: ${n.replace(/ \(.*/, '').toLowerCase()}.`), cote.some(c => !c.nume.trim() || !bun(c.valoare) || !numar(c.valoare)) && 'Fiecare cotă suplimentară are nevoie de un nume și de o valoare în milimetri.'].filter(Boolean).join(' ');
    if (gresit) { setEroare(gresit); setGata(''); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setOcupat('salveaza'); setEroare(''); setGata('');
    try {
      const f = new FormData(); for (const k of ['nume', 'brand', 'categorie', 'cod', 'client', 'note'] as const) f.set(k, s[k].trim()); for (const [k] of COTE) f.set(k, String(numar(s[k]))); f.set('cote', JSON.stringify(cote.map(c => ({ nume: c.nume.trim(), valoare: numar(c.valoare) }))));
      if (!produs) f.set('created_by', pb.authStore.record?.id || ''); for (const n of produs?.poze || []) if (!pastrate.includes(n)) f.append('poze-', n); for (const x of fisiere) f.append(produs ? 'poze+' : 'poze', x);
      const p = caProdusClient(produs ? await pb.collection(PRODUSE_CLIENTI).update(produs.id, f, { requestKey: null }) : await pb.collection(PRODUSE_CLIENTI).create(f, { requestKey: null })), curat = schitaClient(p);
      // Produsul este deja salvat; dacă legătura cu lucrarea nu reușește, el rămâne în bibliotecă și se poate adăuga de acolo.
      const legat = produs || !comanda ? '' : await pb.collection('comenzi').update(comanda, { 'produse_client+': p.id }, { requestKey: null }).then(() => 'da' as const, () => 'nu' as const);
      setProdus(p); setS(curat); setPastrate(p.poze); setFisiere([]); setSalvat(amprenta(curat, p.poze, [])); setGata('Produsul a fost salvat în bibliotecă.'); if (!produs) onCreat(p.id, legat);
    } catch (e) { setEroare(mesajEroare(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setOcupat(''); }
  };
  const arhiveaza = async () => { if (!produs) return; setOcupat('arhiva'); setEroare(''); try { await pb.collection(PRODUSE_CLIENTI).update(produs.id, { arhivat: !produs.arhivat }, { requestKey: null }); setProdus({ ...produs, arhivat: !produs.arhivat }); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); } };
  const lista = [...pastrate.map(n => ({ cheie: `v:${n}`, nume: n, url: produs ? pozaClient(produs, n, '') : '', mica: produs ? pozaClient(produs, n) : '' })), ...locale.map(p => ({ ...p, cheie: `n:${p.cheie}` }))];
  const cota = (v: string) => bun(v) ? numar(v) : 0, spatiu = spatiuPolita({ latime: cota(s.latime), inaltime: cota(s.inaltime), adancime: cota(s.adancime), greutate: cota(s.greutate) }, Object.fromEntries(Object.entries(asezare).map(([k, v]) => [k, v.trim() ? Number(v.trim().replace(',', '.')) : NaN])) as unknown as Asezare), mm = (n: number | null | undefined) => n ? `${n.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} mm` : '—';
  const camp = (k: keyof Asezare, nume: string) => <Camp nume={nume}><Intrare inputMode="decimal" value={asezare[k]} onChange={e => setAsezare(v => ({ ...v, [k]: e.target.value }))}/></Camp>;
  return <Pagina lat titlu={produs ? s.nume || 'Produs' : 'Produs de la client'} subtitlu={produs?.arhivat ? <Eticheta>Arhivat: nu mai apare la „Produse de referință”</Eticheta> : 'Măsurat și pozat o dată, îl ai ca referință la orice lucrare pentru brandul respectiv.'} inapoi={inapoi} actiuni={<>
      {editabil && produs && <Buton fel="discret" icon={produs.arhivat ? RotateCcw : Archive} ocupat={ocupat === 'arhiva'} onClick={() => void arhiveaza()}>{produs.arhivat ? 'Scoate din arhivă' : 'Arhivează'}</Buton>}
      {editabil && produs && <ButonLink icon={Copy} href={`/produse-standard/client/nou?din=${produs.id}`}>Duplică</ButonLink>}
      {produs && !produs.arhivat && !modificat && can('cereri') === 'edit' && <ButonLink icon={Send} href={`/cereri/nou?referinta=${produs.id}`}>Cerere nouă pentru produs</ButonLink>}
      {editabil && <Buton fel="principal" icon={Save} ocupat={ocupat === 'salveaza'} disabled={!!produs && !modificat} onClick={() => void salveaza()}>Salvează</Buton>}</>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setGata('')}>{gata}</Avertizare>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <Card titlu="Produsul"><fieldset disabled={!editabil} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Camp nume="Brand" obligatoriu><Intrare maxLength={100} list="branduri-client" value={s.brand} placeholder="ex. Izvor Demo" onChange={e => pune({ brand: e.target.value })}/></Camp><datalist id="branduri-client">{liste?.branduri.map(b => <option key={b} value={b}/>)}</datalist>
          <Camp nume="Denumire" obligatoriu><Intrare maxLength={180} value={s.nume} placeholder="ex. Sticlă 2 litri" onChange={e => pune({ nume: e.target.value })}/></Camp>
          <Camp nume="Client" ajutor="De la cine a venit, dacă nu e chiar brandul."><Alegere value={s.client} onChange={e => pune({ client: e.target.value })}><option value="">Fără client</option>{liste?.clienti.map(c => <option key={c.id} value={c.id}>{c.nume}</option>)}</Alegere></Camp>
          <div className="grid grid-cols-2 gap-4"><Camp nume="Categorie"><Intrare maxLength={100} list="categorii-client" value={s.categorie} placeholder="ex. Băuturi" onChange={e => pune({ categorie: e.target.value })}/></Camp><Camp nume="Cod sau EAN"><Intrare maxLength={80} value={s.cod} onChange={e => pune({ cod: e.target.value })}/></Camp></div><datalist id="categorii-client">{liste?.categorii.map(c => <option key={c} value={c}/>)}</datalist>
        </fieldset></Card>
        <Card titlu="Dimensiuni" descriere="Măsoară produsul așa cum stă la raft."><fieldset disabled={!editabil} className="min-w-0">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{COTE.map(([k, n, ajutor]) => <Camp key={k} nume={n} ajutor={ajutor}><Intrare inputMode="decimal" value={s[k]} onChange={e => pune({ [k]: e.target.value })}/></Camp>)}</div>
          {(s.cote.length > 0 || editabil) && <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-semibold text-slate-700">Alte cote (mm)</p>{s.cote.length > 0 && <ul className="mt-2 space-y-2">{s.cote.map((c, i) => <li key={i} className="flex items-center gap-2"><Intrare aria-label={`Numele cotei ${i + 1}`} maxLength={80} placeholder="ex. Diametru gât, Înălțime etichetă" value={c.nume} onChange={e => puneCota(i, { nume: e.target.value })}/><Intrare aria-label={`Valoarea cotei ${i + 1}, în milimetri`} inputMode="decimal" className="!w-28 shrink-0 text-right" value={c.valoare} onChange={e => puneCota(i, { valoare: e.target.value })}/>{editabil && <button type="button" aria-label={`Șterge cota ${c.nume || i + 1}`} onClick={() => pune({ cote: s.cote.filter((_, k) => k !== i) })} className="p-2 text-slate-400 hover:text-red-600"><Trash2 size={15}/></button>}</li>)}</ul>}
            {editabil && s.cote.length < 30 && <div className="mt-3"><Buton mic icon={Plus} onClick={() => pune({ cote: [...s.cote, { nume: '', valoare: '' }] })}>Adaugă o cotă</Buton></div>}</div>}
        </fieldset></Card>
        <Card titlu="Poze" descriere={`Prima este coperta. Cel mult ${LIMITA_POZE_CLIENT}, JPG, PNG sau WebP.`}>{!lista.length && !editabil ? <p className="text-sm text-slate-500">Fără poze.</p> : <Imagini lista={lista} ocupat={ocupat === 'salveaza'} onAdauga={editabil && lista.length < LIMITA_POZE_CLIENT ? adaugaPoze : undefined} onSterge={editabil ? k => { setGata(''); if (k.startsWith('v:')) setPastrate(v => v.filter(n => n !== k.slice(2))); else setFisiere(v => v.filter((_, i) => `n:${i}` !== k)); } : undefined}/>}</Card>
        <Card titlu="Observații"><fieldset disabled={!editabil}><Text aria-label="Observații" rows={4} maxLength={6000} value={s.note} placeholder="ex. Baza are 5 lobi, se clatină pe polițe înclinate." onChange={e => pune({ note: e.target.value })}/></fieldset></Card>
      </div>
      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <Card titlu="Spațiu pe poliță" descriere="Calcul orientativ, nu se salvează."><p className="text-3xl font-bold tabular-nums text-slate-900">{mm(spatiu?.intrePolite)}</p><p className="mt-0.5 text-sm text-slate-500">loc liber între polițe</p>
          <div className="mt-4 grid grid-cols-2 gap-3">{camp('peLatime', 'Bucăți pe lățime')}{camp('peAdancime', 'Bucăți pe adâncime')}{camp('suprapuse', 'Suprapuse')}{camp('jocSus', 'Joc sus (mm)')}<div className="col-span-2">{camp('jocLateral', 'Joc între produse și la capete (mm)')}</div></div>
          {!spatiu ? <p className="mt-3 text-xs text-amber-700">Bucățile sunt numere întregi, de la 1 în sus.</p> : <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm text-slate-600"><div className="flex justify-between gap-3"><dt>Lățime utilă</dt><dd className="font-semibold tabular-nums text-slate-900">{mm(spatiu.latime)}</dd></div><div className="flex justify-between gap-3"><dt>Adâncime utilă</dt><dd className="font-semibold tabular-nums text-slate-900">{mm(spatiu.adancime)}</dd></div><div className="flex justify-between gap-3"><dt>Bucăți pe poliță</dt><dd className="tabular-nums">{spatiu.bucati}</dd></div><div className="flex justify-between gap-3"><dt>Greutate pe poliță</dt><dd className="tabular-nums">{spatiu.greutate ? greutateText(spatiu.greutate) : '—'}</dd></div></dl>}</Card>
        {!!lucrari?.length && <Card titlu="Folosit la" fara><ul className="divide-y divide-slate-100">{lucrari.map(l => <li key={l.id}><Link prefetch={false} href={l.cerere_ref && ['cerere', 'anulata'].includes(l.status) ? `/cereri/${l.cerere_ref}` : `/comenzi/${l.id}`} className="block px-5 py-3 hover:bg-slate-50"><span className="block break-words text-sm font-semibold text-slate-900">{l.titlu}</span><span className="text-xs text-slate-500">{[l.numar || (l.status === 'cerere' ? 'Cerere' : ''), l.client].filter(Boolean).join(' · ')}</span></Link></li>)}</ul></Card>}
      </div>
    </div>
  </Pagina>;
}
