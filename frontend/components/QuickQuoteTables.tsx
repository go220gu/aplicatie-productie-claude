"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import QuoteClientPicker from './QuoteClientPicker';
import { Plus, Trash2, Calculator, PackagePlus, ChevronDown, SlidersHorizontal, Box, Cog, CheckCircle2, CircleAlert, RefreshCw } from 'lucide-react';
import { convertCurrency, money, type Currency, type ConsumptionKind } from '@/lib/standardProducts';
import { catalogName, editQuickRow, excludeQuickRow, formatsFor, materialCandidates, newQuickItem, newQuickRow, parseSheetSize, quickItemErrors, quickItemTotal, rectangleLayout, resizeQuickItem, rowFromCatalog, type QuickDraft, type QuickItem, type QuickRow, type QuoteCatalog } from '@/lib/quickQuotes';

const input = 'w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 py-1.5 text-xs outline-none hover:border-slate-200 focus:border-blue-400 focus:bg-white focus:ring-1 focus:ring-blue-100';
const number = (value: number | null) => value !== null && Number.isFinite(value) ? value : '';
const numberValue = (value: string) => value.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
const sections = {
  materiale: { title: 'Materiale (MP / ML / Buc)', color: 'border-blue-200', header: 'border-blue-100 bg-blue-50 text-blue-800' },
  procese: { title: 'Procese Tehnologice', color: 'border-orange-200', header: 'border-orange-100 bg-orange-50 text-orange-800' },
  ambalare: { title: 'Ambalare & Logistică', color: 'border-slate-200', header: 'border-slate-200 bg-slate-100 text-slate-700' },
};
function suggestionPosition(rect: DOMRect) {
  const width = Math.min(Math.max(rect.width, 280), window.innerWidth - 16);
  const below = window.innerHeight - rect.bottom - 12, height = Math.min(260, Math.max(below, rect.top - 12));
  return { left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), top: below >= 160 || below >= rect.top - 12 ? rect.bottom + 4 : Math.max(8, rect.top - height - 4), width, maxHeight: Math.max(80, height) };
}

function MaterialName({ options, onPick, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { options: { id: string; nume: string }[]; onPick: (id: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null), [active, setActive] = useState(-1);
  const query = catalogName(String(props.value || '')).split(' ').filter(Boolean);
  const matches = options.filter(option => { const name = catalogName(option.nume); return query.every(part => name.includes(part)); });
  const suggestions = matches.slice(0, 50), listId = `${props.id}-suggestions`;
  const show = () => {
    const node = ref.current; if (!node || node.matches(':disabled')) return;
    setPosition(suggestionPosition(node.getBoundingClientRect()));
    setActive(-1);
  };
  const pick = (id: string) => { onPick(id); setPosition(null); setActive(-1); };
  useLayoutEffect(() => {
    const node = ref.current; if (!node) return;
    node.style.height = '0px'; node.style.height = `${node.scrollHeight + 2}px`;
  }, [props.value]);
  useEffect(() => {
    const node = ref.current; if (!node) return;
    let width = node.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const next = node.getBoundingClientRect().width;
      if (Math.abs(next - width) < 1) return;
      width = next; node.style.height = '0px'; node.style.height = `${node.scrollHeight + 2}px`;
    });
    observer.observe(node); return () => observer.disconnect();
  }, []);
  const isOpen = position !== null;
  useEffect(() => {
    if (!isOpen) return;
    const reposition = (event: Event) => {
      if (event.target instanceof Node && popup.current?.contains(event.target)) return;
      const node = ref.current; if (!node) return;
      const next = suggestionPosition(node.getBoundingClientRect());
      setPosition(current => current && Object.keys(next).every(key => current[key as keyof typeof next] === next[key as keyof typeof next]) ? current : next);
    };
    window.addEventListener('scroll', reposition, true); window.addEventListener('resize', reposition);
    return () => { window.removeEventListener('scroll', reposition, true); window.removeEventListener('resize', reposition); };
  }, [isOpen]);
  return <><textarea {...props} ref={ref} rows={1} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={!!position} aria-controls={position ? listId : undefined} aria-activedescendant={position && active >= 0 && suggestions[active] ? `${listId}-${active}` : undefined} onFocus={event => { props.onFocus?.(event); show(); }} onBlur={event => { props.onBlur?.(event); setPosition(null); }} onChange={event => { props.onChange?.(event); show(); }} onKeyDown={event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); event.stopPropagation();
      if (!position) show();
      const next = event.key === 'ArrowDown' ? Math.min(active + 1, suggestions.length - 1) : Math.max(active - 1, 0);
      setActive(next); requestAnimationFrame(() => document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' }));
    } else if (position && event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault(); event.stopPropagation();
      if (suggestions[active]) pick(suggestions[active].id); else if (suggestions.length === 1) pick(suggestions[0].id);
    } else if (position && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setPosition(null); }
    props.onKeyDown?.(event);
  }} style={{ overflow: 'hidden', resize: 'none', ...props.style }} />{position && createPortal(<div ref={popup} id={listId} role="listbox" aria-label="Sugestii din nomenclator" className="fixed z-[200] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl" style={position} onMouseDown={event => event.preventDefault()}>
    {suggestions.length ? suggestions.map((option, index) => <button type="button" role="option" aria-selected={active === index} id={`${listId}-${index}`} key={option.id} tabIndex={-1} onMouseEnter={() => setActive(index)} onClick={() => pick(option.id)} className={`block w-full rounded-md px-3 py-2 text-left text-xs leading-relaxed ${active === index ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-50'}`}>{option.nume}</button>) : <p className="px-3 py-2 text-xs text-slate-500">Niciun rezultat. Poți păstra denumirea ca propunere.</p>}
    {matches.length > suggestions.length && <p className="border-t px-3 py-2 text-[10px] text-slate-400">Primele 50 de rezultate. Continuă să scrii pentru a restrânge căutarea.</p>}
  </div>, document.body)}</>;
}

function RowDetails({ row, item, catalog, canCreate, canCreateProcess, canCreateFormat, onCatalogCreate, onChange, onCreate }: {
  row: QuickRow; item: QuickItem; catalog: QuoteCatalog; canCreate: boolean; onChange: (row: QuickRow) => void; onCreate: () => void;
  canCreateProcess: boolean; canCreateFormat: boolean; onCatalogCreate?: (kind: 'process' | 'format', itemId: string, row: QuickRow) => void;
}) {
  const candidates = !row.catalogId && row.kind !== 'procese' ? materialCandidates(row.name, catalog.materials).slice(0, 5) : [];
  let result: ReturnType<typeof rectangleLayout> | null = null, error = '';
  if (row.layout && item.quantity) { try { result = rectangleLayout(row.layout, item.quantity); } catch (value) { error = value instanceof Error ? value.message : 'Încadrare invalidă.'; } }
  return <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-slate-500">{row.priceSource === 'catalog' ? row.kind === 'procese' ? `Tarif din Configurare servicii · ${row.currency}` : 'Preț din Magazie' : row.priceSource === 'manual' ? 'Preț completat manual pentru această estimare' : row.priceSource === 'web' ? 'Preț orientativ găsit online · verifică sursa' : 'Fără preț în nomenclator'}</p>{row.catalogId && <button type="button" onClick={() => onChange(rowFromCatalog(row, catalog))} className="font-semibold text-blue-700">Reia prețul din nomenclator</button>}</div>
    {row.webPrice && <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sky-900"><a href={row.webPrice.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{row.webPrice.title || 'Sursa prețului online'}</a><p className="mt-1">{money(row.webPrice.price, row.webPrice.currency)} / {row.webPrice.unit} · {row.webPrice.vat === 'excluded' ? 'fără TVA' : row.webPrice.vat === 'included' ? 'TVA inclus' : 'TVA neprecizat'} · {new Date(row.webPrice.checkedAt).toLocaleDateString('ro-RO')}</p><p className="mt-1 text-[11px]">Verifică produsul, grosimea, formatul, unitatea de vânzare și TVA. Dacă prețul nu este net sau unitatea diferă, completează manual prețul corect în tabel.</p></div>}
    {!row.catalogId && <div className="space-y-2 rounded-md bg-amber-50 p-3 text-amber-900"><p>Propunere în afara nomenclatorului. Verifică denumirea, UM, consumul și prețul.</p>{candidates.length > 0 && <div><p className="mb-1 font-semibold">Variante existente în Magazie:</p>{candidates.map(candidate => <button type="button" key={candidate.id} onClick={() => onChange(rowFromCatalog({ ...row, catalogId: candidate.id }, catalog))} className="mb-1 mr-2 rounded border border-amber-200 bg-white px-2 py-1 text-left text-blue-700">{candidate.nume}</button>)}</div>}
      <label className="flex items-start gap-2"><input type="checkbox" checked={!!row.validated} onChange={event => onChange({ ...row, validated: event.target.checked })} /><span>Am verificat această propunere; o folosesc în estimare fără să o creez în nomenclator.</span></label>
      {row.kind !== 'procese' && canCreate && row.name.trim() && !candidates.length && <button type="button" onClick={onCreate} className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-1.5 font-semibold"><PackagePlus size={13} />Verifică și creează material în Magazie</button>}
      {row.kind === 'procese' && onCatalogCreate && (canCreateProcess ? <button type="button" onClick={() => onCatalogCreate('process', item.id, row)} className="inline-flex items-center gap-1 rounded border border-orange-300 bg-white px-2 py-1.5 font-semibold"><Plus size={13} />Verifică și creează proces</button> : <p className="text-[11px]">Crearea în Configurare servicii necesită drept de editare în Administrare.</p>)}
    </div>}
    {row.kind !== 'procese' && <div className="space-y-2 border-t pt-3">{row.formatProposal && <p className="text-indigo-700">Format propus: <strong>{row.formatProposal.name}</strong>{row.formatProposal.factor ? ` · factor estimat ${row.formatProposal.factor}` : ''}. {!row.catalogId && 'Leagă sau creează întâi materialul, apoi poți crea formatul.'}</p>}{row.formatId && <p className="text-slate-500">1 format = {catalog.formats.find(format => format.id === row.formatId)?.factor_conversie ?? '?'} {catalog.materials.find(material => material.id === row.catalogId)?.unitate_masura || 'UM de bază'}. Cantitatea din tabel este numărul de formate; prețul este per format.</p>}{row.catalogId && canCreateFormat && onCatalogCreate && <button type="button" onClick={() => onCatalogCreate('format', item.id, row)} className="inline-flex items-center gap-1 rounded border border-indigo-200 px-2 py-1.5 font-semibold text-indigo-700"><Plus size={13} />Format nou pentru material</button>}</div>}
    {!row.layout && <label className="flex items-center gap-2 text-slate-600"><input type="checkbox" checked={row.fixed} onChange={event => onChange({ ...row, fixed: event.target.checked })} />Consum fix pe lot</label>}
    {row.formatId && <div className="border-t pt-3"><p className="mb-2 font-semibold text-slate-700">Încadrare dreptunghiulară · mm</p>{!row.layout ? <button type="button" className="font-semibold text-blue-700" onClick={() => {
      const size = parseSheetSize(catalog.formats.find(format => format.id === row.formatId)?.nume || '');
      onChange({ ...row, layout: { width: 0, height: 0, sheetWidth: size?.sheetWidth || 0, sheetHeight: size?.sheetHeight || 0, margin: 0, gap: 0, rotate: false }, quantity: null });
    }}>Adaugă dimensiuni și calculează coli</button> : <><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{([['width', 'Lățime piesă'], ['height', 'Înălțime piesă'], ['sheetWidth', 'Lățime coală'], ['sheetHeight', 'Înălțime coală'], ['margin', 'Margine / latură'], ['gap', 'Distanță piese']] as const).map(([key, label]) => <label key={key} className="text-[11px] text-slate-500">{label}<input aria-label={`${label} · mm`} type="number" min="0" step="any" className={`${input} mt-1 border-slate-200 bg-white`} value={number(row.layout![key])} onChange={event => onChange({ ...row, layout: { ...row.layout!, [key]: numberValue(event.target.value) ?? NaN }, quantity: null })} /></label>)}</div><label className="mt-3 flex items-center gap-2">Piese / produs<input aria-label="Piese per produs" type="number" min="1" max="100000" step="1" className={`${input} !w-24 border-slate-200 bg-white`} value={row.layout.piecesPerProduct ?? 1} onChange={event => onChange({ ...row, layout: { ...row.layout!, piecesPerProduct: event.target.valueAsNumber }, quantity: null })} /></label><label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={row.layout.rotate} onChange={event => onChange({ ...row, layout: { ...row.layout!, rotate: event.target.checked }, quantity: null })} />Permite rotirea cu 90°</label>{error && <p className="mt-2 text-rose-600">{error}</p>}{result && <p className="mt-2 font-semibold text-blue-800">{result.totalPieces} piese pentru lot · {result.perSheet} piese / coală · {result.sheets} coli · pierdere {result.waste.toFixed(1)}%</p>}<p className="mt-2 text-[11px] leading-relaxed text-slate-500">Grilă cu o singură orientare. Verifică rezerva tehnologică și direcția materialului. Alte dimensiuni de coală nu schimbă automat prețul formatului.</p><div className="mt-3 flex justify-between"><button type="button" disabled={!result} onClick={() => result && onChange({ ...row, quantity: result.sheets })} className="font-semibold text-blue-700 disabled:opacity-40">Aplică numărul de coli</button><button type="button" onClick={() => onChange({ ...row, layout: null, quantity: null })} className="text-slate-500">Elimină încadrarea</button></div></>}</div>}
  </div>;
}

export default function QuickQuoteTables({ draft, onChange, catalog, currency, rate, canCreate, canCreateProcess = false, canCreateFormat = canCreate, onCatalogCreate, onCreateMaterial, onReanalyze, canReanalyze }: {
  draft: QuickDraft; onChange: (draft: QuickDraft) => void; catalog: QuoteCatalog; currency: Currency; rate: number;
  canCreate: boolean; onCreateMaterial: (itemId: string, row: QuickRow) => Promise<void>;
  onReanalyze: () => void; canReanalyze: boolean;
  canCreateProcess?: boolean; canCreateFormat?: boolean; onCatalogCreate?: (kind: 'process' | 'format', itemId: string, row: QuickRow) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const patchItem = (id: string, value: Partial<QuickItem>) => onChange({ ...draft, items: draft.items.map(item => item.id === id ? { ...item, ...value } : item) });
  const patchRow = (item: QuickItem, row: QuickRow) => onChange(editQuickRow(draft, item.id, row));
  const addRow = (item: QuickItem, kind: ConsumptionKind) => { const row = { ...newQuickRow(kind), userAdded: true }; patchItem(item.id, { rows: [...item.rows, row] }); requestAnimationFrame(() => document.getElementById(`quick-name-${row.id}`)?.focus()); };
  return <div className="space-y-4">
    <section className="rounded-xl border border-slate-200 bg-white p-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><label htmlFor="quick-work-description" className="text-xs font-bold text-slate-700">Descrierea lucrării</label><button type="button" disabled={!canReanalyze || (!draft.items.length && !draft.description?.trim())} onClick={onReanalyze} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><RefreshCw size={13} />Reanalizează lista</button></div><textarea id="quick-work-description" aria-label="Descrierea lucrării" rows={3} maxLength={6000} className={`${input} border-slate-200 bg-slate-50 text-sm leading-relaxed text-slate-700`} value={draft.description || ''} placeholder="Descrierea generală a lucrării, completată de asistent. Poți modifica sau adăuga detalii aici." onChange={event => onChange({ ...draft, description: event.target.value, descriptionManual: true })} /><p className="mt-2 text-[10px] text-slate-400">După modificarea listei, reanalizează pentru consumuri și concluzii. Materialele eliminate sunt memorate ca nefiind necesare.</p></section>
    <QuoteClientPicker value={draft.client} clientRef={draft.clientRef} onChange={(client, clientRef) => onChange({ ...draft, client, clientRef })} />
    {!draft.items.length && <div className="rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-6 text-center"><Calculator className="mx-auto text-blue-400" size={25} /><p className="mt-2 text-sm font-semibold">Scrie cererea clientului pentru a completa tabelele.</p><p className="mt-1 text-xs text-slate-500">Poți adăuga și edita manual produsele și consumurile.</p></div>}
    {draft.items.map((item, index) => {
      const total = rate > 0 ? quickItemTotal(item, currency, rate, draft.pricing) : null, errors = quickItemErrors(item);
      return <article key={item.id} className="space-y-3" data-quick-product={item.id}>
        <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-start gap-2"><span className="mt-1 rounded bg-blue-50 px-1.5 py-1 text-[10px] font-bold text-blue-700">{index + 1}</span><label className="min-w-0 flex-1"><span className="sr-only">Denumire produs</span><input className={`${input} text-sm font-bold text-slate-800`} value={item.name} placeholder="Denumire produs" onChange={event => patchItem(item.id, { name: event.target.value })} /></label><button type="button" aria-label="Șterge produsul" className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => { if (confirm('Elimini produsul și consumurile lui?')) onChange({ ...draft, items: draft.items.filter(current => current.id !== item.id) }); }}><Trash2 size={14} /></button></div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500"><label className="flex items-center gap-1 whitespace-nowrap">Cantitate produs<input type="number" min="0.0001" step="any" className={`${input} !w-20 font-semibold text-slate-800`} value={number(item.quantity)} onChange={event => patchItem(item.id, resizeQuickItem(item, numberValue(event.target.value)))} /></label><label className="flex items-center gap-1 whitespace-nowrap">UM produs<input className={`${input} !w-14 text-slate-800`} value={item.unit} onChange={event => patchItem(item.id, { unit: event.target.value })} /></label>{!draft.pricing && <label className="flex items-center gap-1 whitespace-nowrap">Adaos %<input type="number" min="0" max="10000" step="any" className={`${input} !w-16 font-semibold text-slate-800`} value={number(item.markup)} onChange={event => patchItem(item.id, { markup: numberValue(event.target.value) ?? NaN })} /></label>}</div>
          <details className="mt-1 text-xs text-slate-500"><summary className="cursor-pointer py-1 font-semibold">Descriere tehnică / pentru ofertă</summary><textarea aria-label="Descriere pentru ofertă" rows={3} className={`${input} mt-1 border-slate-200 text-slate-700`} value={item.description} onChange={event => patchItem(item.id, { description: event.target.value })} /></details>
        </div>
        {(Object.keys(sections) as ConsumptionKind[]).map(kind => {
          const section = sections[kind], rows = item.rows.filter(row => row.kind === kind);
          const subtotal = rate > 0 ? rows.reduce((sum, row) => sum + (row.quantity !== null && row.price !== null ? convertCurrency(row.quantity * row.price, row.currency, currency, rate) : 0), 0) : null;
          const incomplete = rows.some(row => quickItemErrors({ ...item, rows: [row] }).length > 0);
          return <section key={kind} aria-label={section.title} className={`rounded-xl border bg-white ${section.color}`}><header className={`flex items-center justify-between gap-2 rounded-t-xl border-b px-3 py-2 ${section.header}`}><h3 className="flex items-center gap-2 text-xs font-bold">{kind === 'procese' ? <Cog size={14} /> : <Box size={14} />}{section.title}</h3><button type="button" onClick={() => addRow(item, kind)} className="shrink-0 rounded-lg border border-white/80 bg-white px-2.5 py-1 text-[11px] font-semibold shadow-sm">+ Lipsește ceva</button></header>
            <div className="overflow-x-auto rounded-b-xl"><table className="w-full min-w-[660px] table-fixed text-xs" data-consumption-table={kind}><colgroup><col className="w-7" /><col /><col className="w-[126px]" /><col className="w-[70px]" /><col className="w-[112px]" /><col className="w-[90px]" /><col className="w-20" /></colgroup><thead className="border-b bg-slate-50/80 text-[10px] font-medium uppercase text-slate-500"><tr><th className="px-1 py-2">Nr</th><th className="px-2 py-2 text-left">{kind === 'procese' ? 'Proces' : 'Material'}</th><th className="px-1 py-2 text-left">{kind === 'procese' ? 'UM' : 'Format / UM'}</th><th className="px-1 py-2 text-right">Cant.</th><th className="px-1 py-2 text-right">Preț/{kind === 'procese' ? 'UM' : 'form'}</th><th className="px-2 py-2 text-right">Total</th><th><span className="sr-only">Acțiuni</span></th></tr></thead><tbody>
              {!rows.length && <tr><td colSpan={7} className="px-4 py-3 text-center text-[11px] text-slate-400">Nu sunt consumuri. <button type="button" onClick={() => addRow(item, kind)} className="text-blue-600">Adaugă un rând</button></td></tr>}
              {rows.map((row, rowIndex) => {
                const material = catalog.materials.find(entry => entry.id === row.catalogId), formats = material ? formatsFor(material, catalog.formats) : [];
                const options = kind === 'procese' ? catalog.processes : catalog.materials;
                const rowTotal = row.quantity !== null && row.price !== null && rate > 0 ? convertCurrency(row.quantity * row.price, row.currency, currency, rate) : null;
                const needsValidation = !row.catalogId && !row.validated, hasError = quickItemErrors({ ...item, rows: [row] }).length > 0;
                const source = row.priceSource === 'catalog' ? kind === 'procese' ? `Tarif din Configurare servicii · ${row.currency}` : 'Preț din Magazie' : row.priceSource === 'manual' ? 'Preț completat manual' : row.priceSource === 'web' ? 'Preț orientativ online' : 'Fără preț în nomenclator';
                return <Fragment key={row.id}><tr className={`border-b border-slate-100 last:border-0 ${hasError ? 'bg-amber-50/20' : ''}`} data-quick-row={row.id} onKeyDown={event => { if (event.key === 'Enter' && !(event.target instanceof HTMLSelectElement) && !(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); addRow(item, kind); } }}>
                  <td className="px-1 py-2 text-center align-top text-[10px] text-slate-400">{rowIndex + 1}</td>
                  <td className="px-1 py-1.5 align-top"><div className="relative"><MaterialName options={options} onPick={id => patchRow(item, rowFromCatalog({ ...row, catalogId: id, formatId: null, layout: null, validated: false }, catalog))} id={`quick-name-${row.id}`} aria-label={`${kind === 'procese' ? 'Proces' : 'Material'} ${rowIndex + 1}`} title={row.name} value={row.name} placeholder={kind === 'procese' ? 'Proces…' : 'Material…'} className={`${input} block resize-y pr-6 text-[13px] font-medium leading-[18px] text-slate-800`} onChange={event => {
                    const name = event.target.value, exact = options.filter(option => catalogName(option.nume) === catalogName(name));
                    patchRow(item, exact.length === 1 ? rowFromCatalog({ ...row, name, catalogId: exact[0].id, formatId: null, layout: null, validated: false }, catalog) : { ...row, name, catalogId: null, formatId: null, layout: null, price: null, priceSource: 'missing', webPrice: undefined, validated: false });
                  }} /><ChevronDown size={12} className="pointer-events-none absolute right-1 top-2 text-slate-400" /><select aria-label={`Alege ${kind === 'procese' ? 'proces' : 'material'} ${rowIndex + 1} din nomenclator`} title="Alege din nomenclator" value="" className="absolute right-0 top-0 h-8 w-6 cursor-pointer opacity-0" onChange={event => { if (event.target.value) patchRow(item, rowFromCatalog({ ...row, catalogId: event.target.value, formatId: null, layout: null, validated: false }, catalog)); }}><option value="">Alege din nomenclator…</option>{options.map(option => <option key={option.id} value={option.id}>{option.nume}</option>)}</select></div>
                    {!row.catalogId && <button type="button" onClick={() => setExpanded(expanded === row.id ? null : row.id)} className={`ml-1 mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-semibold ${needsValidation ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>{needsValidation ? <CircleAlert size={10} /> : <CheckCircle2 size={10} />}{needsValidation ? 'Propunere · verifică' : 'Propunere validată'}</button>}
                    {row.webPrice && <a href={row.webPrice.url} target="_blank" rel="noopener noreferrer" title="Verifică prețul și TVA în sursă" className="ml-1 mt-0.5 inline-block text-[9px] font-semibold text-sky-700 underline">Sursă preț online</a>}
                    {row.layout && <button type="button" onClick={() => setExpanded(expanded === row.id ? null : row.id)} className="ml-1 mt-0.5 text-[9px] font-semibold text-blue-600">{row.quantity === null ? 'Recalculează încadrarea' : `${row.quantity} coli · încadrare`}</button>}
                  </td>
                  <td className="px-1 py-1.5 align-top">{row.catalogId ? <select aria-label={`Format consum ${rowIndex + 1}`} title={catalog.formats.find(format => format.id === row.formatId)?.nume || row.unit} className={`${input} px-0.5 text-[11px]`} value={row.formatId || ''} onChange={event => patchRow(item, rowFromCatalog({ ...row, formatId: event.target.value || null, layout: null, quantity: null }, catalog))}><option value="">{material?.unitate_masura || row.unit}</option>{formats.map(format => <option key={format.id} value={format.id}>{format.nume}</option>)}</select> : <input aria-label={`UM consum ${rowIndex + 1}`} className={input} value={row.unit} onChange={event => patchRow(item, { ...row, unit: event.target.value, validated: false })} />}</td>
                  <td className="px-0.5 py-1.5 align-top"><input aria-label={`Cantitate consum ${rowIndex + 1}`} type="number" min="0.0001" step="any" className={`${input} text-right font-semibold tabular-nums`} value={number(row.quantity)} onChange={event => patchRow(item, { ...row, quantity: numberValue(event.target.value) })} />{row.estimateMargin && <p className="text-right text-[9px] text-indigo-600" title={`Consum net: ${row.estimateMargin.base} ${row.unit}; rezervă ${row.estimateMargin.percent}%`}>+{row.estimateMargin.percent}% rezervă</p>}</td>
                  <td className="px-0.5 py-1.5 align-top"><div className="flex items-center"><input aria-label={`Preț consum ${rowIndex + 1}`} title={source} type="number" min="0" step="any" placeholder="Lipsește" className={`${input} min-w-0 flex-1 text-right tabular-nums ${row.price === null ? 'bg-amber-50 text-amber-800' : ''}`} value={number(row.price)} onChange={event => patchRow(item, { ...row, price: numberValue(event.target.value), priceSource: 'manual' })} /><select aria-label={`Monedă consum ${rowIndex + 1}`} title={source} className="w-10 shrink-0 border-0 bg-transparent py-1 text-[9px] text-slate-500 outline-none" value={row.currency} onChange={event => patchRow(item, { ...row, currency: event.target.value as Currency, priceSource: 'manual' })}><option>EUR</option><option>RON</option></select></div></td>
                  <td className="px-2 py-3 text-right align-top text-[11px] font-semibold tabular-nums text-slate-700">{rowTotal === null ? <span className="text-amber-600">—</span> : money(rowTotal, currency)}</td>
                  <td className="px-1 py-2 align-top"><div className="flex justify-end">{!row.catalogId && kind !== 'procese' && canCreate && row.name.trim() && <button type="button" aria-label={`Adaugă ${row.name} în Magazie`} title="Creează material nou în Magazie și completează consumul" onClick={() => { if (confirm(`Creezi „${row.name}” în Magazie? Lista va fi verificată pentru duplicate, apoi va fi estimat consumul lipsă.`)) void onCreateMaterial(item.id, row); }} className="rounded p-1 text-blue-600 hover:bg-blue-50"><PackagePlus size={13} /></button>}<button type="button" aria-label={`Detalii consum ${rowIndex + 1}`} aria-expanded={expanded === row.id} title="Validare, preț și încadrare" onClick={() => setExpanded(expanded === row.id ? null : row.id)} className={`rounded p-1 ${expanded === row.id ? 'bg-blue-100 text-blue-700' : 'text-slate-400 hover:bg-slate-100'}`}><SlidersHorizontal size={12} /></button><button type="button" aria-label="Șterge consumul" title="Nu este necesar · elimină din listă și informează asistentul" onClick={() => onChange(excludeQuickRow(draft, item.id, row.id))} className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={12} /></button></div></td>
                </tr>{expanded === row.id && <tr><td colSpan={7} className="border-b bg-slate-50 px-3 py-3"><RowDetails row={row} item={item} canCreateProcess={canCreateProcess} canCreateFormat={canCreateFormat} onCatalogCreate={onCatalogCreate} catalog={catalog} canCreate={canCreate} onChange={next => patchRow(item, next)} onCreate={() => { if (confirm(`Creezi „${row.name}” în Magazie, fără preț? Nomenclatorul va fi verificat din nou.`)) void onCreateMaterial(item.id, row); }} /></td></tr>}</Fragment>;
              })}
            </tbody></table></div><div className="flex justify-end rounded-b-xl border-t bg-slate-50/50 px-3 py-2 text-[11px] font-semibold text-slate-500">{incomplete ? 'Total cunoscut' : 'Total'}: {subtotal === null ? '—' : money(subtotal, currency)}</div>
          </section>;
        })}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2.5"><div className="text-xs text-slate-600"><span>{total?.incomplete ? 'Cost cunoscut · incomplet' : 'Cost total lot'}: </span><strong>{total ? money(total.cost, currency) : '—'}</strong></div><div className="text-xs font-bold text-blue-800">Preț vânzare / {item.unit}: {total && !total.incomplete && total.unitPrice !== null ? money(total.unitPrice, currency) : '—'}</div>{total?.formulaError && <p role="alert" className="w-full text-[11px] text-rose-700">{total.formulaError}</p>}</div>
        {errors.length > 0 && <p className="px-1 text-[11px] text-amber-800">{errors[0]}{errors.length > 1 ? ` Încă ${errors.length - 1} verificări înainte de ofertare.` : ''}</p>}
      </article>;
    })}
    <button type="button" disabled={draft.items.length >= 20} onClick={() => onChange({ ...draft, items: [...draft.items, newQuickItem()] })} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-40"><Plus size={14} />Produs nou</button>
  </div>;
}
