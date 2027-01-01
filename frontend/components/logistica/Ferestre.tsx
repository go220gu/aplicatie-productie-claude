"use client";
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { lucrareTeren } from '@/lib/montaje';
import { comercial, mesajEroare } from '@/lib/apel';
import { formatCantitate, numar, situatieLivrari } from '@/lib/comercial';
import { adresaComenzii, FEL, felLivrare, numarComanda, opririle, type ArticolLogistica, type ComandaLogistica, type Livrare, type Masina, type Oprire } from '@/lib/logistica';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
import { MapAddress } from '@/components/Harta';
import { Alegere, Avertizare, Buton, Camp, dataRo, Dialog, Intrare, Optiuni } from '@/components/ui/Baza';

export type DateLogistica = { comenzi: Map<string, ComandaLogistica>; livrari: Livrare[]; articole: ArticolLogistica[]; masini: Masina[]; opriri: Oprire[]; adresaFirmei: string };
export const CLASA_ADRESA = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none';
export const faraDiacritice = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const potriveste = (c: ComandaLogistica | undefined, q: string) => !!c && faraDiacritice(`${c.titlu} ${c.client} ${c.numar} ${c.ibee_id}`).includes(faraDiacritice(q.trim()));
export const numeMasina = (m?: Masina) => m?.alias || m?.nume || m?.nr_inmatriculare || 'Mașină';
/** Adaugă o oprire la sfârșitul programului unei mașini. */
export async function adaugaOprire(d: DateLogistica, masina: string, data: string, x: { comanda_id?: string; titlu?: string; adresa: string }) {
  const ultima = opririle(d.opriri, masina, data).at(-1); await pb.collection('transport_program_entries').create({ vehicle_id: masina, data, ordine: ultima ? (ultima.ordine ?? 0) + 1 : 0, ...x }, { requestKey: null });
}

/** O comandă devine livrare planificată și, dacă are mașină, oprire în programul ei. */
export function Programeaza({ comanda: c, d, data: ziua, masina: aleasa, poateLivrari, poateTransport, onInchide, onGata }: { comanda: ComandaLogistica; d: DateLogistica; data: string; masina: string; poateLivrari: boolean; poateTransport: boolean; onInchide: () => void; onGata: () => Promise<unknown> | void }) {
  const linii = useMemo(() => situatieLivrari(d.articole.filter(a => a.comanda === c.id), d.livrari.filter(l => l.comanda === c.id)).filter(x => x.disponibil > 0), [c.id, d]), fel = felLivrare(c);
  const [data, setData] = useState(ziua), [masina, setMasina] = useState(aleasa), [adresa, setAdresa] = useState(adresaComenzii(c)), [cant, setCant] = useState<Record<string, string>>(() => Object.fromEntries(linii.map(x => [x.articol, String(x.disponibil).replace('.', ',')]))), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const culinii = poateLivrari && linii.length > 0, salveaza = async () => {
    setEroare(''); setOcupat(true);
    try {
      const alese = linii.map(x => ({ articol: x.articol, cantitate: numar(cant[x.articol]) || 0 })).filter(x => x.cantitate);
      if (culinii && alese.length) await comercial(`comenzi/${c.id}/livrare`, { data, adresa, linii: alese }); else if (!masina) throw Error('Alege o mașină sau completează o cantitate.');
      if (masina && !d.opriri.some(o => o.vehicle_id === masina && o.data.slice(0, 10) === data && o.comanda_id === c.id)) await adaugaOprire(d, masina, data, { comanda_id: c.id, adresa });
      await onGata(); onInchide();
    } catch (e) { setEroare(mesajEroare(e)); void onGata(); } finally { setOcupat(false); }
  };
  return <Dialog lat titlu="Programează livrarea" descriere={[numarComanda(c), c.client, c.titlu].filter(Boolean).join(' · ')} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!data} onClick={() => void salveaza()}>Programează</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    <div className="grid gap-4 sm:grid-cols-3"><Camp nume="Ziua" obligatoriu><Intrare type="date" value={data} onChange={e => setData(e.target.value)}/></Camp><Camp nume="Mașina" className="sm:col-span-2" ajutor={fel !== 'livrare' ? `În comandă: ${FEL[fel].toLowerCase()}` : undefined}><Alegere disabled={!poateTransport} value={masina} onChange={e => setMasina(e.target.value)}><option value="">Fără mașină deocamdată</option>{d.masini.map(m => <option key={m.id} value={m.id}>{numeMasina(m)}</option>)}</Alegere></Camp></div>
    <div><span className="mb-1.5 block text-xs font-semibold text-slate-700">Adresa</span><AddressAutocomplete value={adresa} onChange={setAdresa} className={CLASA_ADRESA}/></div>
    {culinii && <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="py-2 pr-3">Articol</th><th className="px-3 py-2 text-right">Rămas</th><th className="w-28 py-2 pl-3">Pleacă</th></tr></thead><tbody className="divide-y divide-slate-100">{linii.map(x => <tr key={x.articol}><td className="py-2 pr-3">{x.nume}</td><td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatCantitate(x.disponibil)} {x.um}</td><td className="py-2 pl-3"><Intrare aria-label={`Cantitate ${x.nume}`} inputMode="decimal" value={cant[x.articol] || ''} onChange={e => setCant(v => ({ ...v, [x.articol]: e.target.value }))}/></td></tr>)}</tbody></table>}
    {poateLivrari && !linii.length && <p className="text-sm text-slate-500">Toate cantitățile sunt deja livrate sau programate. Comanda se adaugă numai ca oprire.</p>}
  </Dialog>;
}

/** O oprire nouă: o comandă din listă sau alt drum. */
export function AdaugaOprire({ d, data, masina, onInchide, onComanda, onGata }: { d: DateLogistica; data: string; masina: Masina; onInchide: () => void; onComanda: (c: ComandaLogistica) => void; onGata: () => Promise<unknown> | void }) {
  const [fel, setFel] = useState<'comanda' | 'alta'>('comanda'), [q, setQ] = useState(''), [titlu, setTitlu] = useState(''), [adresa, setAdresa] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const lista = [...d.comenzi.values()].filter(c => c.status !== 'livrat' && !lucrareTeren(c.id) && potriveste(c, q)).slice(0, 40);
  return <Dialog lat titlu="Adaugă o oprire" descriere={`${numeMasina(masina)} · ${dataRo(data)}`} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton>{fel === 'alta' && <Buton fel="principal" ocupat={ocupat} disabled={!titlu.trim()} onClick={() => { if (!adresa.trim()) return setEroare('Scrie adresa.'); setOcupat(true); adaugaOprire(d, masina.id, data, { titlu: titlu.trim(), adresa: adresa.trim() }).then(async () => { await onGata(); onInchide(); }).catch(e => setEroare(mesajEroare(e))).finally(() => setOcupat(false)); }}>Adaugă</Buton>}</>}>
    <Avertizare ton="red">{eroare}</Avertizare><Optiuni eticheta="Felul opririi" valoare={fel} onSchimba={setFel} optiuni={[['comanda', 'O comandă'], ['alta', 'Alt drum']]}/>
    {fel === 'comanda' ? <><label className="relative block"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><Intrare autoFocus type="search" aria-label="Caută comanda" placeholder="Client, titlu sau număr" value={q} onChange={e => setQ(e.target.value)} style={{ paddingLeft: 36 }}/></label><ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">{lista.map(c => <li key={c.id}><button type="button" onClick={() => onComanda(c)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50"><span className="min-w-0"><b className="block truncate text-sm font-semibold text-slate-900">{c.client} · {c.titlu}</b><small className="text-xs text-slate-500">{numarComanda(c)}</small></span>{c.termen_limita && <small className="shrink-0 text-xs text-slate-500">{dataRo(c.termen_limita)}</small>}</button></li>)}{!lista.length && <li className="px-4 py-6 text-center text-sm text-slate-500">Nicio comandă găsită</li>}</ul></>
      : <><Camp nume="Ce este de făcut" obligatoriu><Intrare autoFocus placeholder="De exemplu: ridicare materiale" value={titlu} onChange={e => setTitlu(e.target.value)}/></Camp><div><span className="mb-1.5 block text-xs font-semibold text-slate-700">Adresa</span><AddressAutocomplete value={adresa} onChange={setAdresa} className={CLASA_ADRESA}/></div><MapAddress address={adresa} onPunct={setAdresa} className="h-56 w-full rounded-xl border border-slate-200"/></>}
  </Dialog>;
}

/** Adresa unei opriri, verificată pe hartă; se poate păstra în adresele firmei. */
export function AdresaOpririi({ oprire, titlu, onInchide, onGata }: { oprire: Oprire; titlu: string; onInchide: () => void; onGata: () => Promise<unknown> | void }) {
  const [adresa, setAdresa] = useState(oprire.adresa || ''), [pastreaza, setPastreaza] = useState(false), [nume, setNume] = useState(titlu), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const salveaza = async () => { if (pastreaza && !adresa.trim()) return setEroare('Scrie adresa.'); setOcupat(true); try { await pb.collection('transport_program_entries').update(oprire.id, { adresa: adresa.trim() }, { requestKey: null }); if (pastreaza) await pb.collection('transport_address_library').create({ alias: nume.trim(), adresa: adresa.trim() }, { requestKey: null }); await onGata(); onInchide(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Dialog lat titlu="Adresa opririi" descriere={titlu} onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={pastreaza && !nume.trim()} onClick={() => void salveaza()}>Salvează</Buton></>}><Avertizare ton="red">{eroare}</Avertizare>
    <AddressAutocomplete value={adresa} onChange={setAdresa} className={CLASA_ADRESA}/><MapAddress address={adresa} onPunct={setAdresa} className="h-72 w-full rounded-xl border border-slate-200"/>
    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={pastreaza} onChange={e => setPastreaza(e.target.checked)}/>Păstrează adresa pentru data viitoare</label>{pastreaza && <Camp nume="Nume"><Intrare value={nume} onChange={e => setNume(e.target.value)}/></Camp>}</Dialog>;
}
export function Confirma({ livrare, onInchide, onGata }: { livrare: Livrare; onInchide: () => void; onGata: () => Promise<unknown> | void }) {
  const [f, setF] = useState({ destinatar: livrare.destinatar, document: livrare.document }), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  return <Dialog titlu="Confirmă livrarea" onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="succes" ocupat={ocupat} onClick={() => { setOcupat(true); comercial(`livrari/${livrare.id}/confirma`, f).then(async () => { await onGata(); onInchide(); }).catch(e => setEroare(mesajEroare(e))).finally(() => setOcupat(false)); }}>A fost livrată</Buton></>}><Avertizare ton="red">{eroare}</Avertizare><Camp nume="Cine a primit"><Intrare autoFocus value={f.destinatar} onChange={e => setF({ ...f, destinatar: e.target.value })}/></Camp><Camp nume="Număr aviz"><Intrare value={f.document} onChange={e => setF({ ...f, document: e.target.value })}/></Camp></Dialog>;
}
