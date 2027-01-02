"use client";
import { filtruCautare } from '@/lib/cautare';
import AdreseFisiere from "@/components/AdreseFisiere";
import CalendarProgressEditor from "@/components/CalendarProgressEditor";
import { useAppFeature } from '@/context/AppFeaturesProvider';

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Search, X } from "lucide-react";
import pb from "@/lib/pocketbase";
import { useLegenda } from '@/hooks/useLegendaCalendar';
import { FARA_CULOARE, nuante } from '@/lib/calendarLegenda';
import { type CalendarEntry, type OrderPreview } from "@/lib/calendarWeek";
import { anunta } from '@/components/ui/Anulare';

type OrderHit = Pick<OrderPreview, "id" | "ibee_id" | "numar" | "client" | "titlu">;
export type ContinutCartonas = { comanda: string | null; text: string; notes: string; color: string; done: boolean };

type Props = {
  dayLabel: string;
  slot: number;
  entry: CalendarEntry | null;
  isReadOnly: boolean;
  onClose: () => void;
  /** Scrie cartonașul și îl întoarce așa cum a rămas pe server. */
  onSave: (continut: ContinutCartonas, entry: CalendarEntry | null) => Promise<CalendarEntry>;
  onDelete: (entry: CalendarEntry) => Promise<void>;
};

type TipState = {
  visible: boolean;
  x: number;
  y: number;
  ibee?: string;
  client?: string;
  titlu?: string;
  articole: string[];
  observatii: string;
};

const emptyTip: TipState = {
  visible: false,
  x: 0,
  y: 0,
  articole: [],
  observatii: "",
};

const continutul = (e: CalendarEntry | null): ContinutCartonas => ({ comanda: e?.comanda || null, text: e?.text || '', notes: e?.notes || '', color: e?.color || '', done: !!e?.done });
const mesaj = (e: unknown, altfel: string) => e instanceof Error && e.message || altfel;

/** Fereastra unui cartonaș din calendar. Nu are buton de salvare: fiecare alegere se scrie imediat, observațiile când te oprești din scris. */
export default function CalendarCellEditor({ dayLabel, slot, entry, isReadOnly, onClose, onSave, onDelete }: Props) {
  const inputRef = useRef<HTMLInputElement>(null), legenda = useLegenda();
  const [cartonas, setCartonas] = useState(entry), actual = useRef(entry), coada = useRef<Promise<unknown>>(Promise.resolve()), inLucru = useRef(0);
  const [continut, setContinut] = useState(() => continutul(entry)), ultim = useRef(continut), ceas = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [comanda, setComanda] = useState<OrderHit | null>(entry?.expand?.comanda || null), [cauta, setCauta] = useState(!entry);
  const [stare, setStare] = useState<'' | 'lucreaza' | 'salvat'>(''), [eroare, setEroare] = useState('');
  const [query, setQuery] = useState(""), [results, setResults] = useState<OrderHit[]>([]), [loading, setLoading] = useState(false);
  const articlePreviewEnabled = useAppFeature('orderArticlePreview'), milestonesEnabled = useAppFeature('progressMilestones');
  const [ctrlDown, setCtrlDown] = useState(false);
  const [tip, setTip] = useState<TipState>(emptyTip);
  const hoveredOrder = useRef<string | null>(null);
  const pendingTips = useRef(new Map<string, Promise<OrderPreview>>());
  const hideOrderTip = () => {
    hoveredOrder.current = null;
    setTip(emptyTip);
  };
  const tipCacheRef = useRef<
    Record<string, { articole: string[]; observatii: string; ibee?: string; client?: string; titlu?: string }>
  >({});
  useEffect(() => { if (cauta && !isReadOnly) inputRef.current?.focus({ preventScroll: true }); }, [cauta, isReadOnly]);
  useEffect(() => () => clearTimeout(ceas.current), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") setCtrlDown(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") {
        setCtrlDown(false);
        hideOrderTip();
      }
    };
    const onBlur = () => {
      setCtrlDown(false);
      hideOrderTip();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const term = query.trim();
    hideOrderTip();
    if (!term) {
      setLoading(false);
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await pb.collection("comenzi").getList<OrderHit>(1, 12, {
          filter: `status != "anulata" && status != "cerere" && ${filtruCautare(pb, term, ['client', 'titlu', 'ibee_id', 'numar'], '?~')}`,
          sort: "-updated",
          fields: "id,client,titlu,ibee_id,numar",
          requestKey: null,
        });
        if (!cancelled) setResults(res.items);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const showOrderTip = async (e: React.MouseEvent, orderId: string) => {
    if (!articlePreviewEnabled || !e.ctrlKey && !e.metaKey && !ctrlDown) {
      hideOrderTip();
      return;
    }
    if (hoveredOrder.current !== orderId) setTip(emptyTip);
    hoveredOrder.current = orderId;
    let data = tipCacheRef.current[orderId];
    if (!data) {
      const requests = pendingTips.current;
      let request = requests.get(orderId);
      try {
        if (!request) {
          request = pb.collection("comenzi").getOne<OrderPreview>(orderId, {
            fields: "id,ibee_id,numar,client,titlu,descriere,elemente_oferta",
            requestKey: null,
          });
          requests.set(orderId, request);
        }
        const cmd = await request;
        if (requests.get(orderId) !== request) return;
        requests.delete(orderId);
        if (hoveredOrder.current !== orderId) return;
        const articole = Array.isArray(cmd.elemente_oferta)
          ? cmd.elemente_oferta.map((l, idx) => {
              const den = l?.denumire || "—";
              const qty = l?.cantitate != null ? `${l.cantitate} ${l.um || "buc"}` : "";
              const description = String(l?.descriere || "").trim();
              return `${idx + 1}. ${den}${qty ? ` (${qty})` : ""}${description ? `\n${description}` : ""}`;
            })
          : [];
        data = {
          articole,
          observatii: String(cmd.descriere || "").trim(),
          ibee: cmd.ibee_id || cmd.numar,
          client: cmd.client,
          titlu: cmd.titlu,
        };
        tipCacheRef.current[orderId] = data;
      } catch {
        if (requests.get(orderId) !== request) return;
        requests.delete(orderId);
        if (hoveredOrder.current === orderId) hideOrderTip();
        return;
      }
    }
    setTip({
      visible: true,
      x: e.clientX + 14,
      y: e.clientY + 14,
      ibee: data.ibee,
      client: data.client,
      titlu: data.titlu,
      articole: data.articole,
      observatii: data.observatii,
    });
  };

  /** Scrierile merg una după alta, ca ultima alegere să rămână cea de pe server. */
  const salveaza = (schimbare: Partial<ContinutCartonas>) => {
    if (isReadOnly) return Promise.resolve(false);
    clearTimeout(ceas.current); ceas.current = undefined;
    const inainte = ultim.current, nou = { ...inainte, ...schimbare }; ultim.current = nou; setContinut(nou); setStare('lucreaza'); setEroare(''); inLucru.current++;
    const p = coada.current.then(async () => {
      const scris = await onSave(nou, actual.current); actual.current = scris; setCartonas(scris);
      // La „Livrat” culoarea devine verde pe server: fereastra arată ce a rămas acolo.
      if (ultim.current === nou) { ultim.current = { ...nou, color: scris.color || '' }; setContinut(ultim.current); }
      return true;
    }).catch(e => { ultim.current = inainte; setContinut(inainte); setEroare(mesaj(e, 'Modificarea nu a putut fi salvată. Încearcă din nou.')); return false; })
      .finally(() => { if (!--inLucru.current) setStare(s => s === 'lucreaza' ? 'salvat' : s); });
    coada.current = p; return p;
  };
  const scrieObservatii = (notes: string) => { setContinut(c => ({ ...c, notes })); setStare(''); clearTimeout(ceas.current); ceas.current = setTimeout(() => { if (actual.current) void salveaza({ notes: notes.trim() }); }, 700); };
  const observatiiNescrise = () => !!actual.current && !isReadOnly && continut.notes.trim() !== ultim.current.notes;
  const requestClose = async () => {
    if (observatiiNescrise() && !await salveaza({ notes: continut.notes.trim() })) return;
    if (inLucru.current && await coada.current === false) return;
    onClose();
  };
  const alegeComanda = async (o: OrderHit) => {
    hideOrderTip(); setComanda(o); setCauta(false); setQuery('');
    if (!await salveaza({ comanda: o.id, text: '', notes: continut.notes.trim() })) { setComanda(actual.current?.expand?.comanda || null); setCauta(!actual.current); }
  };
  const scrieText = async () => { const text = query.trim(); if (!text) return; setComanda(null); setCauta(false); setQuery(''); if (!await salveaza({ comanda: null, text, notes: continut.notes.trim() })) { setCauta(true); setQuery(text); } };
  const livrat = async () => {
    const inainte = ultim.current, done = !inainte.done, cu = comanda?.client || inainte.text || dayLabel;
    if (!await salveaza({ done, notes: continut.notes.trim() })) return;
    const scris = actual.current!;
    anunta(done ? `${cu}: marcat livrat` : `${cu}: nu mai este livrat`, () => onSave({ ...inainte, notes: ultim.current.notes }, scris));
    if (done) onClose();
  };
  const scoate = async () => {
    const e = actual.current; if (!e) return; clearTimeout(ceas.current); await coada.current;
    try { await onDelete({ ...e, notes: continut.notes.trim() }); onClose(); } catch (x) { setEroare(mesaj(x, 'Cartonașul nu a putut fi scos.')); }
  };
  const numar = comanda && (comanda.ibee_id || comanda.numar), titlu = comanda ? comanda.client || 'Fără client' : cartonas ? continut.text || 'Fără text' : 'Loc liber';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" onPointerDown={e => { if (e.target === e.currentTarget) void requestClose(); }}>
      <div data-calendar-cell-editor role="dialog" aria-modal="true" aria-label={`${dayLabel} · slot ${slot + 1}`} aria-busy={stare === 'lucreaza'}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[880px] flex-col overflow-hidden rounded border border-slate-300 bg-white shadow-2xl"
        onKeyDownCapture={event => { if (event.key === 'Escape' && !event.nativeEvent.isComposing && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); void requestClose(); } }}>
        <div data-calendar-cell-header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0 flex-1 basis-56">
            <h2 data-ui-type="calendarWindowClient" className="truncate text-lg font-semibold leading-snug text-slate-900" title={titlu}>{titlu}</h2>
            <p className="truncate text-sm text-slate-500">{numar && <><span data-ui-type="calendarWindowNumber">{numar}</span> · </>}{comanda?.titlu && <><span data-ui-type="calendarWindowTitle">{comanda.titlu}</span> · </>}<span data-ui-type="calendarWindowHeading">{dayLabel}, slot {slot + 1}</span></p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {cartonas && !isReadOnly && <button type="button" aria-pressed={cauta} onClick={() => setCauta(v => !v)} className="h-9 rounded border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50">{comanda ? 'Schimbă comanda' : 'Leagă o comandă'}</button>}
            {comanda && <Link href={`/comenzi/${comanda.id}`} className="inline-flex h-9 items-center rounded bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700">Deschide comanda</Link>}
            <button type="button" aria-label="Închide fereastra comenzii" onClick={() => void requestClose()} className="rounded p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button>
          </div>
        </div>
        <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid-cols-[minmax(0,1fr)_14.5rem]">
          <div className="min-w-0 space-y-5 px-5 py-4">
            {cauta && !isReadOnly && <div>
              <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
                <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void scrieText(); } }}
                  aria-label="Caută comandă sau scrie text" placeholder="Caută comanda sau scrie un text și apasă Enter" className="h-11 w-full rounded border border-slate-300 pl-9 pr-3 text-sm"/></label>
              {(loading || results.length > 0) && <div className="mt-1.5 max-h-60 divide-y divide-slate-200 overflow-y-auto rounded border border-slate-200">
                {loading && !results.length && <p className="px-3 py-2 text-sm text-slate-500">Se caută…</p>}
                {results.map(o => <button key={o.id} type="button" onClick={() => void alegeComanda(o)} onMouseMove={e => showOrderTip(e, o.id)} onMouseLeave={hideOrderTip} className="flex w-full items-baseline gap-3 px-3 py-2 text-left text-sm hover:bg-slate-100">
                  <span className="shrink-0 tabular-nums text-slate-500">{o.ibee_id || o.numar || '—'}</span><span className="shrink-0 font-semibold text-slate-900">{o.client || '—'}</span><span className="min-w-0 flex-1 truncate text-slate-600">{o.titlu || '—'}</span></button>)}
              </div>}
              {articlePreviewEnabled && results.length > 0 && <p className="mt-1.5 text-xs text-slate-500">Ține apăsat Ctrl sau ⌘ peste un rezultat ca să-i vezi articolele și observațiile.</p>}
            </div>}
            {milestonesEnabled && comanda && cartonas && <CalendarProgressEditor key={comanda.id} target={comanda.id} inline readOnly={isReadOnly}/>}
            {comanda && <AdreseFisiere key={`fisiere-${comanda.id}`} comanda={comanda.id} titlu/>}
            {cartonas && <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-900">Observații</span>
              <textarea value={continut.notes} disabled={isReadOnly} rows={3} onChange={e => scrieObservatii(e.target.value)} onBlur={() => { if (observatiiNescrise()) void salveaza({ notes: continut.notes.trim() }); }} placeholder="Detalii pentru această zi" className="block min-h-[4.25rem] w-full resize-y rounded border border-slate-300 px-3 py-2 text-sm"/></label>}
          </div>
          {cartonas ? <div className="border-t border-slate-200 px-3 py-4 md:border-l md:border-t-0">
            <h3 className="mb-2 px-2 text-sm font-semibold text-slate-900">Culoare</h3>
            <div role="radiogroup" aria-label="Culoare" className={`grid grid-cols-2 gap-px ${legenda.length > 10 ? '' : 'md:grid-cols-1'}`}>
              {[{ id: '', nume: 'Fără culoare', culoare: '' }, ...legenda].map(c => { const n = c.culoare ? nuante(c.culoare) : FARA_CULOARE, ales = (continut.color || '') === c.id;
                return <button key={c.id || 'fara'} type="button" role="radio" aria-checked={ales} disabled={isReadOnly} onClick={() => { if (!ales) void salveaza({ color: c.id }); }} className={`flex h-8 min-w-0 items-center gap-2.5 rounded border px-2 text-left text-sm disabled:opacity-60 ${ales ? 'border-slate-900 bg-slate-50 font-semibold' : 'border-transparent hover:bg-slate-100'}`}><span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-sm border" style={{ background: n.fundal, borderColor: c.culoare || '#bfc6c5' }}/><span className="truncate">{c.nume}</span></button>; })}
            </div>
          </div> : <p className="border-t border-slate-200 px-5 py-4 text-sm text-slate-500 md:border-l md:border-t-0">Alege o comandă sau scrie un text. Culoarea și observațiile apar imediat după.</p>}
        </div>
        <div className="flex shrink-0 items-center gap-4 border-t border-slate-200 bg-slate-50 px-5 py-2.5">
          {cartonas && !isReadOnly && <button type="button" onClick={() => void scoate()} className="h-9 text-sm font-medium text-red-700 hover:underline">Scoate din calendar</button>}
          {eroare ? <p role="alert" className="min-w-0 flex-1 text-sm text-red-700">{eroare}<button type="button" onClick={onClose} className="ml-2 underline">Închide fără salvare</button></p>
            : <span role="status" className="bifa-noua inline-flex items-center gap-1.5 text-sm text-slate-500">{stare === 'lucreaza' ? 'Se salvează…' : stare === 'salvat' ? <><Check size={15}/>Salvat</> : isReadOnly ? 'Doar vizualizare' : ''}</span>}
          {cartonas && !isReadOnly && <button type="button" aria-pressed={continut.done} onClick={() => void livrat()} className={`ml-auto h-9 rounded px-4 text-sm font-medium ${continut.done ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}>{continut.done ? 'Nu mai este livrat' : comanda ? 'Marchează livrat' : 'Marchează terminat'}</button>}
        </div>
      </div>

      {articlePreviewEnabled && tip.visible && (
        <div
          className="fixed z-[90] max-w-sm pointer-events-none rounded-[3px] border border-slate-700 bg-slate-900 text-white shadow-2xl p-3 text-xs"
          style={{
            left: Math.min(tip.x, typeof window !== "undefined" ? window.innerWidth - 340 : tip.x),
            top: Math.min(tip.y, typeof window !== "undefined" ? Math.max(8, window.innerHeight - 460) : tip.y),
          }}
        >
          <div className="font-mono font-bold text-indigo-300">#{tip.ibee || "—"}</div>
          <div className="font-bold text-sm mt-0.5">{tip.client || "—"}</div>
          <div className="text-slate-300 mb-2">{tip.titlu || "—"}</div>
          <div className="font-bold text-amber-300 mb-1">Articole</div>
          {tip.articole.length === 0 ? (
            <p className="text-slate-400 mb-2">Fără articole</p>
          ) : (
            <ul className="mb-2 space-y-2 max-h-[50vh] overflow-hidden">
              {tip.articole.slice(0, 12).map((a, i) => (
                <li key={i} className="whitespace-pre-wrap break-words text-slate-200 leading-snug">
                  {a}
                </li>
              ))}
              {tip.articole.length > 12 && (
                <li className="text-slate-500">… +{tip.articole.length - 12}</li>
              )}
            </ul>
          )}
          <div className="font-bold text-amber-300 mb-1">Observații</div>
          <p className="text-slate-200 whitespace-pre-wrap leading-snug max-h-28 overflow-hidden">
            {tip.observatii || "—"}
          </p>
        </div>
      )}
    </div>
  );
}
