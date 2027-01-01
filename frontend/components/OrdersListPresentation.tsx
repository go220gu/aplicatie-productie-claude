"use client";
import { tr } from '@/lib/limba/motor';

import { FILTRE_CERERE, TIPURI_RAND } from '@/lib/comercial';
import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export function OrdersListTools({ children }: { children: ReactNode }) {
  const { locale } = useLanguage();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) ref.current.open = false; };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  return <details data-meniu data-tour="orders-list-tools" ref={ref} className="relative" onKeyDown={event => { if (event.key === 'Escape' && ref.current) { event.preventDefault(); ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }}>
    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"><SlidersHorizontal size={14} />{locale === 'en' ? 'List options' : 'Opțiuni listă'}<ChevronDown size={12} /></summary>
    <div className="absolute left-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:left-auto sm:right-0">{children}</div>
  </details>;
}

type Named = { id?: string; slug?: string; nume?: string };
type FilterProps = { rules: unknown; viewName: string; search: string; deep: boolean; canReset: boolean; onReset: () => void; statuses: Named[]; priorities: Named[]; agents: Named[]; tags: Named[] };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function OrdersActiveFilters({ rules, viewName, search, deep, canReset, onReset, statuses, priorities, agents, tags }: FilterProps) {
  const { locale } = useLanguage(), en = locale === 'en';
  const r = record(rules), labels: string[] = [];
  const named = (value: string, source: Named[]) => source.find(item => item.id === value || item.slug === value || item.nume === value)?.nume || value;
  const group = (key: string, label: string, resolve: (value: string) => string) => {
    const values = r[key];
    if (Array.isArray(values) && values.length) labels.push(`${label}: ${values.map(value => resolve(String(value))).join(', ')}`);
  };
  group('tipologie_is', en ? 'Type' : 'Tipologie', value => (en ? { comanda: 'Orders', cerere: 'Requests', releveu: 'Surveys', montaj: 'Installations' } : TIPURI_RAND as Record<string, string>)[value as 'comanda'] || value);
  group('status_is', en ? 'Status' : 'Status', value => FILTRE_CERERE.find(x=>x.slug===value)?.nume||named(value, statuses));
  group('status_not', en ? 'Excluded status' : 'Status exclus', value => value==='releveu'?(en?'Surveys':'Relevee'):value==='montaj'?(en?'Installations':'Montaje'):value==='cerere'?(en?'Requests':'Cereri'):FILTRE_CERERE.find(x=>x.slug===value)?.nume||named(value, statuses));
  group('priority_is', en ? 'Priority' : 'Prioritate', value => named(value, priorities));
  group('agent_is', en ? 'Agent' : 'Agent', value => named(value, agents));
  group('tags_has', en ? 'Tags' : 'Etichete', value => named(value, tags));
  const logistics: Record<string, string> = en ? { montaj: 'Assembly', curier: 'Courier', ridicare: 'Pickup', livrare: 'Delivery', nedefinit: 'Undefined' } : { montaj: 'Montaj', curier: 'Curier', ridicare: 'Ridicare', livrare: 'Livrare', nedefinit: 'Nedefinit' };
  group('logistics_is', en ? 'Logistics' : 'Logistică', value => logistics[value] || value);
  const deadline: Record<string, string> = en ? { fix: 'Fixed', estimat: 'Estimated', in_transe: 'Partial deliveries', tbd: 'TBD' } : { fix: 'Fix', estimat: 'Estimat', in_transe: 'În tranșe', tbd: 'De stabilit' };
  group('deadline_type_is', 'Deadline', value => deadline[value] || value);
  if (r.only_mine) labels.push(en ? 'Only my orders' : 'Doar comenzile mele');
  if (r.scheduled_is) labels.push(`${en ? 'Production' : 'Producție'}: ${r.scheduled_is === 'yes' ? en ? 'Scheduled' : 'Planificate' : en ? 'Not scheduled' : 'Neplanificate'}`);
  if (r.type_is) labels.push(`${en ? 'Order' : 'Comenzi'}: ${r.type_is === 'ferma' ? en ? 'Confirmed' : 'Fermă' : r.type_is === 'cotatie' ? en ? 'Quote' : 'Cotație' : String(r.type_is)}`);
  if (r.date_mode && r.date_mode !== 'all') {
    const modes: Record<string, string> = en ? { today: 'Today', late: 'Overdue', week: 'This week', month: 'This month', interval: 'Date range' } : { today: 'Azi', late: 'Întârziate', week: 'Săptămâna curentă', month: 'Luna curentă', interval: 'Interval' };
    const interval = record(r.custom_interval);
    labels.push(`${en ? 'Date' : 'Dată'}: ${modes[String(r.date_mode)] || r.date_mode}${r.date_mode === 'interval' ? ` (${interval.start ? String(interval.start).slice(0, 10) : '—'} → ${interval.end ? String(interval.end).slice(0, 10) : '—'})` : ''}`);
  }
  return <section aria-label={en ? 'Active order filters' : 'Filtre active comenzi'} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
    <div className="contents"><p className="text-[10px] text-slate-500">{en ? 'View' : 'Vedere'}: <strong className="text-slate-700">{viewName}</strong></p><button type="button" disabled={!canReset} onClick={onReset} title={en ? 'Clears search and returns to the All view. Saved view rules are retained.' : 'Golește căutarea și revine la vederea Toate (sau prima vedere disponibilă). Regulile salvate se păstrează.'} className="order-last ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"><RotateCcw size={10} />{en ? 'Reset filters' : 'Resetează filtrele'}</button></div>
    <div className="contents">
      {search && <span className="max-w-full break-words rounded border border-indigo-100 bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">{en ? 'Search' : 'Căutare'}: {search}</span>}
      {deep && <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">{en ? 'Deep search' : 'Căutare extinsă'}</span>}
      {labels.map((label, index) => <span key={index} title={en ? 'Saved view rule' : 'Regulă salvată a vederii'} className="max-w-full break-words rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600">{label}</span>)}
    </div>
    {!!labels.length && <p className="text-[9px] text-slate-400">{en ? 'Saved rules are managed in view settings.' : 'Regulile salvate se modifică din setările vederii.'}</p>}
  </section>;
}

export function OrderStatusBadge({ label, color }: { label: string; color: string }) {
  const { locale } = useLanguage();
  const match = /^#([\da-f]{6}|[\da-f]{3})$/i.exec(color || '');
  const hex = match ? match[1].length === 3 ? match[1].split('').map(char => char + char).join('') : match[1] : '';
  const light = hex && (parseInt(hex.slice(0, 2), 16) * .299 + parseInt(hex.slice(2, 4), 16) * .587 + parseInt(hex.slice(4, 6), 16) * .114) > 155;
  return <span data-ui-type="ordersStatus" aria-label={`${locale === 'en' ? 'Order status' : 'Status comandă'}: ${tr(label)}`} title={label} className="block w-fit max-w-full truncate rounded-full border px-2 py-0.5 text-center text-[10px] font-bold" style={{ backgroundColor: color, borderColor: color, color: light ? '#1e293b' : '#ffffff' }}>{label}</span>;
}

export function OrderFluxIndicators({ flux }: { flux?: unknown }) {
  const { locale } = useLanguage(), en = locale === 'en', values = record(flux);
  const states: Record<string, { label: string; style: string }> = {
    terminat: { label: en ? 'Done' : 'Terminat', style: 'bg-green-500 border-green-600' },
    in_curs: { label: en ? 'In progress' : 'În curs', style: 'bg-yellow-400 border-yellow-500' },
    oprit: { label: en ? 'Stopped' : 'Oprit', style: 'bg-red-500 border-red-600' },
    nepornit: { label: en ? 'Not started' : 'Nepornit', style: 'bg-slate-200 border-slate-300' },
  };
  const stages = [{ key: 'aprobare_grafica', label: en ? 'Artwork approval' : 'Aprobare grafică' }, { key: 'proiectare', label: en ? 'Design' : 'Proiectare' }, { key: 'dtp', label: 'DTP' }, { key: 'aprovizionare', label: en ? 'Procurement' : 'Aprovizionare' }];
  return <div role="group" aria-label={en ? 'Workflow status' : 'Status flux'} className="flex justify-center gap-1">{stages.map(stage => { const state = states[String(values[stage.key])] || states.nepornit; return <span key={stage.key} role="img" aria-label={`${stage.label}: ${state.label}`} title={`${stage.label}: ${state.label}`} className={`h-2 w-2 shrink-0 rounded-full border ${state.style}`} />; })}</div>;
}

export function OrdersListLegend() {
  const { locale } = useLanguage(), en = locale === 'en';
  return <details className="text-[10px] text-slate-500"><summary className="w-fit cursor-pointer rounded-md py-0.5 font-semibold">{en ? 'Status and workflow guide' : 'Legendă status, flux și logistică'}</summary><div className="mt-1 flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-slate-50 p-2">
    <span>{en ? 'Colored pill: order status, using configured colors.' : 'Etichetă colorată: statusul comenzii, în culorile configurate.'}</span>
    <span>{en ? 'Outlined icon: delivery, courier, pickup or assembly.' : 'Icon cu chenar: livrare, curier, ridicare sau montaj.'}</span>
    <span>{en ? 'Four dots: artwork, design, DTP, procurement. Gray: not started; yellow: in progress; green: done; red: stopped.' : 'Patru puncte: grafică, proiectare, DTP, aprovizionare. Gri: nepornit; galben: în curs; verde: terminat; roșu: oprit.'}</span>
  </div></details>;
}
