"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Camera, CheckCircle2, ReceiptText, Search, Trash2, Upload } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { INVOICES_EVENT, type ExistingInvoice } from '@/lib/mobileProcurement';
import { mobileProcurementRequest, signalInvoices } from '@/hooks/useProcurementInvoices';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { compressImageFile } from '@/lib/aprovizionareExtras';
import { mesajEroare } from '@/lib/apel';
import { bani } from '@/lib/magazie';
import { Alegere, Avertizare, Buton, Camp, dataRo, Dialog, Eticheta, Gol, Intrare, SeIncarca, Text } from '@/components/ui/Baza';

/** Imaginea este protejată: se cere cu sesiunea utilizatorului, numai când ajunge pe ecran. */
function Poza({ id, mare = false }: { id: string; mare?: boolean }) {
  const [src, setSrc] = useState(''), [eroare, setEroare] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { let url = '', viu = true; const c = new AbortController(), ia = () => fetch(`/api/procurement-invoices?id=${id}`, { headers: { Authorization: `Bearer ${pb.authStore.token}` }, signal: c.signal }).then(r => { if (!r.ok) throw Error(); return r.blob(); }).then(b => { if (viu) { url = URL.createObjectURL(b); setSrc(url); } }).catch(() => { if (viu) setEroare(true); });
    const o = new IntersectionObserver(x => { if (x.some(y => y.isIntersecting)) { o.disconnect(); void ia(); } }, { rootMargin: '200px' }); if (ref.current) o.observe(ref.current);
    return () => { viu = false; o.disconnect(); c.abort(); if (url) URL.revokeObjectURL(url); }; }, [id]);
  return <div ref={ref} className={`flex items-center justify-center overflow-hidden bg-slate-100 text-slate-400 ${mare ? 'min-h-64 rounded-xl' : 'h-40'}`}>{src ? <Image unoptimized width={1200} height={1600} src={src} alt="Factura" className={mare ? 'h-auto w-full object-contain' : 'h-full w-full object-cover object-top'}/> : eroare ? <span className="text-xs">Imaginea nu se încarcă</span> : <ReceiptText size={26}/>}</div>;
}

type Pagina = { items: ExistingInvoice[]; hasMore: boolean };
export default function FacturiReceptie({ poate, comenziLink }: { poate: boolean; comenziLink?: ReactNode }) {
  const [cauta, setCauta] = useState(''), [stare, setStare] = useState('toate'), [lista, setLista] = useState<ExistingInvoice[] | null>(null), [mai, setMai] = useState(false), [pagina, setPagina] = useState(1), [eroare, setEroare] = useState(''), [deschisa, setDeschisa] = useState<ExistingInvoice | null>(null), [ocupat, setOcupat] = useState('');
  const rand = useRef(0), camera = useRef<HTMLInputElement>(null), fisier = useRef<HTMLInputElement>(null);
  const ia = useCallback(async (p: number) => { const r = ++rand.current; try { const x = await mobileProcurementRequest<Pagina>(`/api/procurement-invoices?available=1&stare=${stare}&page=${p}&search=${encodeURIComponent(cauta.trim())}`); if (r !== rand.current) return; setLista(l => p === 1 ? x.items : [...new Map([...(l || []), ...x.items].map(i => [i.id, i])).values()]); setMai(x.hasMore); setPagina(p); setEroare(''); } catch (e) { if (r === rand.current) { setEroare(mesajEroare(e)); setLista(l => l || []); } } }, [cauta, stare]);
  useEffect(() => { const t = setTimeout(() => void ia(1), 200), s = () => void ia(1); window.addEventListener(INVOICES_EVENT, s); window.addEventListener('focus', s); return () => { clearTimeout(t); window.removeEventListener(INVOICES_EVENT, s); window.removeEventListener('focus', s); }; }, [ia]);
  const incarca = async (l: FileList | null) => {
    const poze = [...(l || [])].filter(x => x.type.startsWith('image/')); if (!poze.length) { if (l?.length) setEroare('Alege o fotografie JPG, PNG sau WebP.'); return; } setEroare('');
    try { for (const [i, x] of poze.entries()) {
      setOcupat(poze.length > 1 ? `Se încarcă ${i + 1} din ${poze.length}…` : 'Se încarcă…'); let b = await (await fetch(await compressImageFile(x, 2048, .82))).blob(); if (b.size > 2500000) b = await (await fetch(await compressImageFile(x, 1400, .7))).blob();
      const f = new FormData(); f.set('operationId', crypto.randomUUID().replace(/-/g, '').slice(0, 15)); f.set('links', '[]'); f.set('image', b, 'factura.jpg');
      const r = await fetch('/api/procurement-invoices', { method: 'POST', headers: { Authorization: `Bearer ${pb.authStore.token}` }, body: f, signal: AbortSignal.timeout(60000) }), d = await r.json(); if (!r.ok) throw Error(d.error || 'Factura nu a putut fi încărcată.');
    } signalInvoices(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); }
  };
  return <div>
    <div className="mb-4 flex flex-wrap items-center gap-2"><label className="relative min-w-0 flex-1 basis-64"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><Intrare type="search" aria-label="Caută factura" placeholder="Furnizor, număr, comandă sau material" className="!py-2.5 !pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></label>
      <Alegere aria-label="Starea facturilor" className="!w-auto" value={stare} onChange={e => { setStare(e.target.value); setLista(null); }}><option value="toate">Toate facturile</option><option value="noi">De verificat</option><option value="verificate">Verificate</option></Alegere>
      {poate && <><input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => { void incarca(e.target.files).finally(() => { if (camera.current) camera.current.value = ''; }); }}/><input ref={fisier} type="file" accept="image/*" multiple hidden onChange={e => { void incarca(e.target.files).finally(() => { if (fisier.current) fisier.current.value = ''; }); }}/><Buton icon={Camera} className="sm:hidden" disabled={!!ocupat} onClick={() => camera.current?.click()}>Fotografiază</Buton><Buton fel="principal" icon={Upload} ocupat={!!ocupat} onClick={() => fisier.current?.click()}>{ocupat || 'Adaugă facturi'}</Buton></>}</div>
    <Avertizare ton="red">{eroare}</Avertizare>
    {!lista ? <SeIncarca/> : !lista.length ? <div className="rounded-xl border border-slate-200 bg-white"><Gol icon={ReceiptText} titlu={cauta || stare !== 'toate' ? 'Nicio factură găsită' : 'Nicio factură încă'} text="Facturile fotografiate la recepție, în „Materiale comandate”, apar aici singure." actiune={comenziLink}/></div>
      : <><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{lista.map(f => <li key={f.id}><button type="button" onClick={() => setDeschisa(f)} className="block h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-shadow hover:shadow-md"><Poza id={f.id}/><div className="space-y-1 p-3.5"><div className="flex items-start justify-between gap-2"><b className="min-w-0 break-words text-sm text-slate-900">{f.furnizor || 'Fără furnizor'}</b><Eticheta ton={f.verificata ? 'green' : 'amber'}>{f.verificata ? 'Verificată' : 'De verificat'}</Eticheta></div>
        <p className="text-xs text-slate-500">{[f.numar && `Nr. ${f.numar}`, dataRo(f.data || f.created)].filter(Boolean).join(' · ')}</p>{f.valoare > 0 && <p className="text-sm font-semibold">{bani(f.valoare, f.moneda || 'RON')}</p>}<p className="line-clamp-2 text-xs text-slate-600">{f.materials.length ? f.materials.join(', ') : 'Nelegată de o comandă'}</p></div></button></li>)}</ul>{mai && <div className="mt-5 text-center"><Buton onClick={() => void ia(pagina + 1)}>Arată mai multe</Buton></div>}</>}
    {deschisa && <Fisa factura={deschisa} poate={poate} onInchide={() => setDeschisa(null)}/>}
  </div>;
}

function Fisa({ factura: x, poate, onInchide }: { factura: ExistingInvoice; poate: boolean; onInchide: () => void }) {
  const initial = { furnizor: x.furnizor, numar: x.numar, data: x.data, valoare: x.valoare ? String(x.valoare).replace('.', ',') : '', moneda: x.moneda || 'RON', nota: x.nota, verificata: x.verificata }, [f, setF] = useState(initial), [furnizori, setFurnizori] = useState<string[]>([]), [ocupat, setOcupat] = useState(''), [eroare, setEroare] = useState('');
  const modificat = JSON.stringify(f) !== JSON.stringify(initial); useUnsavedChanges(() => modificat);
  useEffect(() => { let viu = true; pb.collection('furnizori').getFullList({ fields: 'nume', sort: 'nume', requestKey: null }).then(l => { if (viu) setFurnizori(l.map(y => String(y.nume))); }).catch(() => {}); return () => { viu = false; }; }, []);
  const c = (k: 'furnizor' | 'numar' | 'data' | 'valoare' | 'nota') => ({ value: f[k], disabled: !poate || !!ocupat, onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const fa = async (fel: string, g: () => Promise<unknown>) => { setOcupat(fel); setEroare(''); try { await g(); signalInvoices(); onInchide(); } catch (e) { setEroare(mesajEroare(e)); setOcupat(''); } };
  const salveaza = (verificata = f.verificata) => fa('salveaza', () => mobileProcurementRequest('/api/procurement-invoices', { action: 'date', id: x.id, ...f, verificata }));
  const sterge = () => { if (confirm(x.linkedCount ? `Ștergi factura? Dispare și de la cele ${x.linkedCount} materiale legate.` : 'Ștergi factura?')) void fa('sterge', async () => { const r = await fetch(`/api/procurement-invoices?id=${x.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${pb.authStore.token}` } }); if (!r.ok) throw Error((await r.json()).error); }); };
  return <Dialog lat titlu={f.furnizor || 'Factură de recepție'} descriere={`Adăugată ${dataRo(x.created)}`} onInchide={() => { if (!modificat || confirm('Ai modificări nesalvate. Închizi fără să le salvezi?')) onInchide(); }} actiuni={poate && <><Buton icon={Trash2} className="mr-auto !text-red-700" ocupat={ocupat === 'sterge'} disabled={!!ocupat} onClick={sterge}>Șterge</Buton><Buton disabled={!!ocupat} onClick={() => void salveaza(false)} className={x.verificata ? '' : 'hidden'}>Marchează neverificată</Buton><Buton ocupat={ocupat === 'salveaza'} disabled={!modificat || !!ocupat} onClick={() => void salveaza()}>Salvează</Buton>{!x.verificata && <Buton fel="principal" icon={CheckCircle2} disabled={!!ocupat} onClick={() => void salveaza(true)}>Verificată</Buton>}</>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem]"><Poza id={x.id} mare/><div className="space-y-4"><Camp nume="Furnizor"><Intrare list="furnizori-factura" maxLength={200} {...c('furnizor')}/><datalist id="furnizori-factura">{furnizori.map(n => <option key={n} value={n}/>)}</datalist></Camp>
      <div className="grid grid-cols-2 gap-3"><Camp nume="Număr"><Intrare maxLength={80} {...c('numar')}/></Camp><Camp nume="Data"><Intrare type="date" {...c('data')}/></Camp><Camp nume="Total"><Intrare inputMode="decimal" {...c('valoare')}/></Camp><Camp nume="Moneda"><Alegere value={f.moneda} disabled={!poate} onChange={e => setF({ ...f, moneda: e.target.value })}><option value="RON">Lei</option><option value="EUR">Euro</option></Alegere></Camp></div>
      <Camp nume="Observații"><Text maxLength={1000} {...c('nota')}/></Camp>
      <div><p className="mb-1 text-xs font-semibold text-slate-700">Materiale și comenzi</p>{x.materials.length ? <><p className="text-sm">{x.materials.join(', ')}</p><ul className="mt-1 text-xs text-slate-500">{x.orders.map(o => <li key={o}>{o}</li>)}</ul></> : <p className="text-sm text-slate-500">Nelegată. Din „Materiale comandate” bifezi materialele și alegi „Factură existentă”.</p>}</div></div></div>
  </Dialog>;
}
