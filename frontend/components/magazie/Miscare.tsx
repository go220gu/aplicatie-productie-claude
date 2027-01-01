"use client";
import { filtruCautare } from '@/lib/cautare';
import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { mobileProcurementRequest } from '@/hooks/useProcurementInvoices';
import { signalStockReservations } from '@/hooks/useStockReservations';
import { mesajEroare } from '@/lib/apel';
import { checkMaterialStockAlerts } from '@/lib/notifications';
import { computeMaterialStock } from '@/lib/magazieFormate';
import { bucataFormat, bucati, cifra, numar, type FormatMagazie, type MaterialMagazie } from '@/lib/magazie';
import { adjustWarehouseStock, parseWarehouseStock } from '@/lib/warehouseStockAdjustments';
import { Avertizare, Buton, Camp, Intrare, oraRo, SeIncarca } from '@/components/ui/Baza';

type Comanda = { id: string; ibee_id?: string; numar?: string; client: string; titlu: string };
type MiscareStoc = { id: string; tip: string; cantitate: number; created: string; lucrare?: string; expand?: { format_id?: { nume: string }; comanda_id?: Comanda; user_id?: { nume_complet?: string; name?: string } } };
export type StocMaterial = { material: MaterialMagazie; history: MiscareStoc[]; canEdit: boolean };
export type Directie = 'out' | 'in' | 'inventar';
const eticheta = (c?: Comanda) => c ? [c.ibee_id || c.numar, c.client, c.titlu].filter(Boolean).join(' · ') : '';
const cheieNoua = () => crypto.randomUUID().replace(/-/g, '').slice(0, 15);
const MODURI: [Directie, string, typeof ArrowUpFromLine, string][] = [['out', 'Scoate', ArrowUpFromLine, 'border-orange-400 bg-orange-50 text-orange-800'], ['in', 'Adaugă', ArrowDownToLine, 'border-emerald-500 bg-emerald-50 text-emerald-800'], ['inventar', 'Inventar', ClipboardCheck, 'border-indigo-500 bg-indigo-50 text-indigo-800']];

/** Intrare, ieșire sau corectare de stoc: aceeași în magazie și după scanarea codului QR. */
export default function Miscare({ materialId, initial = 'out', onDate, onSalvat }: { materialId: string; initial?: Directie; onDate?: (d: StocMaterial) => void; onSalvat?: () => void }) {
  const [date, setDate] = useState<StocMaterial | null>(null), [eroare, setEroare] = useState(''), [mesaj, setMesaj] = useState(''), [ocupat, setOcupat] = useState(false), [incearca, setIncearca] = useState(0);
  const [mod, setMod] = useState<Directie>(initial), [format, setFormat] = useState<string | null>(null), [cantitate, setCantitate] = useState(''), [nota, setNota] = useState('');
  const [comanda, setComanda] = useState<Comanda | null>(null), [cauta, setCauta] = useState(''), [gasite, setGasite] = useState<Comanda[] | null>(null);
  const operatie = useRef<Record<string, unknown> | null>(null), lacat = useRef(false), anunta = useRef(onDate);
  useEffect(() => { anunta.current = onDate; });
  useUnsavedChanges(() => !!operatie.current || !!cantitate.trim());
  useEffect(() => {
    const c = new AbortController(); let viu = true;
    mobileProcurementRequest<StocMaterial>(`/api/warehouse-movements?id=${encodeURIComponent(materialId)}`, undefined, c.signal).then(d => { if (viu) { setDate(d); setEroare(''); anunta.current?.(d); } }).catch(e => { if (viu) setEroare(mesajEroare(e)); });
    return () => { viu = false; c.abort(); };
  }, [materialId, incearca]);
  useEffect(() => {
    const q = cauta.trim(); if (!q) return; let viu = true;
    const t = setTimeout(() => pb.collection('comenzi').getList<Comanda>(1, 12, { filter: `status != "anulata" && status != "cerere" && id !~ "mtj%" && ${filtruCautare(pb, q, ['titlu', 'client', 'ibee_id', 'numar'], '?~')}`, fields: 'id,ibee_id,numar,client,titlu', sort: '-updated', requestKey: null }).then(r => { if (viu) setGasite(r.items); }).catch(() => { if (viu) setGasite([]); }), 220);
    return () => { viu = false; clearTimeout(t); };
  }, [cauta]);
  if (!date) return eroare ? <Avertizare ton="red">{eroare} <button type="button" className="underline" onClick={() => setIncearca(x => x + 1)}>Reîncearcă</button></Avertizare> : <SeIncarca/>;
  const m = date.material, um = m.unitate_masura || 'buc', formate: FormatMagazie[] = m.expand?.formate_via_material_id || [], poate = date.canEdit;
  // La început este ales formatul care are stoc; altfel primul format, apoi vracul.
  const sursa = format ?? (Number(m.stoc_curent) > 0 || !formate.length ? '' : (formate.find(f => f.stoc > 0) || formate[0]).id), ales = formate.find(f => f.id === sursa), stoc = Number(ales ? ales.stoc : m.stoc_curent) || 0, unitate = ales ? bucataFormat(ales.nume) : um;
  const plural = (n: number) => ales ? ({ placă: n === 1 ? 'placă' : 'plăci', rolă: n === 1 ? 'rolă' : 'role' } as Record<string, string>)[unitate] || unitate : um;
  const v = numar(cantitate), valid = !!cantitate.trim() && Number.isFinite(v) && (mod === 'inventar' ? v >= 0 : v > 0), nou = mod === 'in' ? stoc + v : mod === 'out' ? stoc - v : v, prea = valid && nou < -1e-9;
  const reia = () => { setCantitate(''); setNota(''); setComanda(null); setCauta(''); setGasite(null); };
  const trimite = async () => {
    if (lacat.current || !poate || (!operatie.current && (!valid || prea))) return;
    operatie.current ||= { operationId: cheieNoua(), materialId, formatId: sursa, direction: mod, quantity: v, orderId: mod === 'out' && comanda?.id || '', label: nota.trim(), expected: stoc };
    lacat.current = true; setOcupat(true); setEroare(''); setMesaj('');
    try {
      const o = operatie.current; let d: StocMaterial;
      if (o.direction === 'inventar') { await adjustWarehouseStock(pb, { operationId: String(o.operationId), materialId, ...(o.formatId ? { formatId: String(o.formatId) } : {}), expected: Number(o.expected), value: parseWarehouseStock(String(o.quantity)), label: 'Inventar' }); d = await mobileProcurementRequest<StocMaterial>(`/api/warehouse-movements?id=${encodeURIComponent(materialId)}`); }
      else d = await mobileProcurementRequest<StocMaterial>('/api/warehouse-movements', o);
      operatie.current = null; setDate(d); anunta.current?.(d); reia(); setMesaj(mod === 'in' ? 'Adăugat în stoc.' : mod === 'out' ? 'Scos din stoc.' : 'Stoc corectat.'); signalStockReservations(); onSalvat?.();
      const total = computeMaterialStock(d.material).total; void checkMaterialStockAlerts(m.id, total, m.nume, um).catch(() => {});
    } catch (e) { setEroare(mesajEroare(e)); const s = Number((e as { status?: number }).status); if (!s && mod === 'inventar' || s >= 400 && s < 500) { operatie.current = null; setIncearca(x => x + 1); } }
    finally { lacat.current = false; setOcupat(false); }
  };
  const blocat = ocupat || !!operatie.current;
  return <div className="space-y-5">
    {poate ? <form onSubmit={e => { e.preventDefault(); void trimite(); }} className="space-y-4">
      <div role="radiogroup" aria-label="Ce faci" className="grid grid-cols-3 gap-2">{MODURI.map(([id, nume, Icon, activ]) => <button key={id} type="button" role="radio" aria-checked={mod === id} disabled={blocat} onClick={() => { setMod(id); setMesaj(''); }} className={`flex min-h-12 items-center justify-center gap-2 border px-2 text-sm font-semibold ${mod === id ? activ : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><Icon size={17}/>{nume}</button>)}</div>
      {formate.length > 0 && <div><p className="mb-1.5 text-xs font-semibold text-slate-700">Din ce format</p><div role="radiogroup" aria-label="Formatul" className="flex flex-wrap gap-2">{[...formate.map(f => ({ id: f.id, nume: f.nume, s: bucati(f.stoc || 0, f.nume) })), { id: '', nume: 'Vrac / resturi', s: `${cifra(Number(m.stoc_curent) || 0, 3)} ${um}` }].map(f => <button key={f.id || 'vrac'} type="button" role="radio" aria-checked={sursa === f.id} disabled={blocat} onClick={() => setFormat(f.id)} className={`border px-3 py-2 text-left text-sm ${sursa === f.id ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-slate-200 bg-white text-slate-700'}`}><span className="block font-semibold">{f.nume}</span><span className="text-xs text-slate-500">{f.s}</span></button>)}</div></div>}
      <div className="grid gap-4 sm:grid-cols-2"><Camp nume={`${mod === 'inventar' ? 'Cât este acum în realitate' : 'Cantitate'} (${plural(2)})`} obligatoriu><Intrare inputMode="decimal" autoComplete="off" value={cantitate} disabled={blocat} onChange={e => { setCantitate(e.target.value); setMesaj(''); }} className="!py-2.5 text-lg font-semibold"/></Camp>
        <div className="flex flex-col justify-end pb-1 text-sm text-slate-500"><p>În stoc: <b className="text-slate-900">{cifra(stoc, 3)} {plural(stoc)}</b></p>{valid && <p className={prea ? 'font-semibold text-red-700' : ''}>{prea ? 'Nu este atâta în stoc.' : <>După: <b className="text-slate-900">{cifra(nou, 3)} {plural(nou)}</b></>}{!prea && ales && ` · ${cifra(nou * ales.factor_conversie, 2)} ${um}`}</p>}</div></div>
      {mod === 'out' && <div><p className="mb-1.5 text-xs font-semibold text-slate-700">Pentru comanda <span className="font-normal text-slate-500">(opțional)</span></p>{comanda ? <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm"><span className="min-w-0 break-words">{eticheta(comanda)}</span><button type="button" aria-label="Alege altă comandă" disabled={blocat} onClick={() => setComanda(null)} className="p-1 text-slate-500"><X size={16}/></button></div>
        : <><Intrare type="search" aria-label="Caută comanda" placeholder="Număr, client sau titlu" value={cauta} disabled={blocat} onChange={e => { setCauta(e.target.value); setGasite(null); }}/>{cauta.trim().length > 1 && <ul className="mt-1 max-h-48 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200 bg-white">{!gasite ? <li className="px-3 py-2 text-sm text-slate-500">Se caută…</li> : !gasite.length ? <li className="px-3 py-2 text-sm text-slate-500">Nicio comandă găsită.</li> : gasite.map(c => <li key={c.id}><button type="button" onClick={() => { setComanda(c); setCauta(''); setGasite(null); }} className="w-full px-3 py-2 text-left text-sm hover:bg-indigo-50">{eticheta(c)}</button></li>)}</ul>}</>}</div>}
      {mod !== 'inventar' && <Camp nume={mod === 'in' ? 'De unde vine' : 'Observație'}><Intrare value={nota} maxLength={300} disabled={blocat} placeholder={mod === 'in' ? 'Furnizor, aviz, retur…' : 'De exemplu: rebut, probe'} onChange={e => setNota(e.target.value)}/></Camp>}
      <Avertizare ton="red">{eroare}</Avertizare>{mesaj && <Avertizare ton="green">{mesaj}</Avertizare>}
      <Buton type="submit" fel="principal" ocupat={ocupat} disabled={!operatie.current && (!valid || prea)} className="w-full !min-h-12 text-base">{operatie.current && !ocupat ? 'Încearcă din nou' : mod === 'in' ? 'Adaugă în stoc' : mod === 'out' ? 'Scoate din stoc' : 'Salvează stocul numărat'}</Buton>
    </form> : <><Avertizare ton="blue">Ai acces numai pentru vizualizare.</Avertizare><p className="text-sm">În stoc: <b>{cifra(computeMaterialStock(m).total)} {um}</b></p></>}
    <section><h3 className="mb-1 text-sm font-semibold text-slate-900">Ultimele mișcări</h3><ListaMiscari miscari={date.history} um={um}/></section>
  </div>;
}

export function ListaMiscari({ miscari, um, cuMaterial }: { miscari: (MiscareStoc & { expand?: { material_id?: { nume: string; unitate_masura: string } } })[]; um?: string; cuMaterial?: boolean }) {
  if (!miscari.length) return <p className="py-3 text-sm text-slate-500">Nicio mișcare de stoc.</p>;
  return <ul className="divide-y divide-slate-100">{miscari.map(x => { const intrare = x.tip === 'intrare', material = x.expand?.material_id, f = x.expand?.format_id; return <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 text-sm">
    <div className="min-w-0"><b className={intrare ? 'text-emerald-700' : 'text-orange-700'}>{intrare ? '+' : '−'}{cifra(x.cantitate, 3)} {f ? `× ${f.nume}` : um || material?.unitate_masura || ''}</b>{cuMaterial && <span className="ml-2 font-medium text-slate-900">{material?.nume || 'Material șters'}</span>}<p className="break-words text-xs text-slate-500">{[eticheta(x.expand?.comanda_id), x.lucrare].filter(Boolean).join(' · ') || (intrare ? 'Intrare în stoc' : 'Ieșire din stoc')}</p></div>
    <p className="text-xs text-slate-500">{[x.expand?.user_id?.nume_complet || x.expand?.user_id?.name, oraRo(x.created)].filter(Boolean).join(' · ')}</p></li>; })}</ul>;
}
