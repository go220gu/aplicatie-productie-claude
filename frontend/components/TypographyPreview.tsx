"use client";
import type { CSSProperties, ReactNode } from 'react';
import { DndContext } from '@dnd-kit/core';
import CalendarSlotCell from '@/components/CalendarSlotCell';
import { typographyCss, type TypographyRole, type TypographySettings } from '@/lib/uiTypography';
import type { CalendarEntry } from '@/lib/calendarWeek';

type Props = { settings: TypographySettings; selected: TypographyRole; group: string; onSelect: (id: TypographyRole) => void; device: 'desktop' | 'phone'; sidebar: boolean; zoom: number };
export default function TypographyPreview({ settings, selected, group, onSelect, device, sidebar, zoom }: Props) {
  const text = (id: TypographyRole, children: ReactNode, color = '#1a1f21', className = '') => <span data-ui-type={id} data-typography-selected={selected === id || undefined} style={{ '--type-auto-color': color } as CSSProperties} className={`inline-block cursor-pointer rounded-sm ${selected === id ? 'outline outline-2 outline-offset-1 outline-indigo-400' : 'hover:outline hover:outline-1 hover:outline-indigo-200'} ${className}`}>{children}</span>;
  const card = (index: number, color: string) => ({ id: `preview-card-${index}`, day: '2026-11-25', slot: index, comanda: 'preview-order', color, text: '', notes: 'Verifică finisajele și ambalarea individuală.', done: false, pinned: false, expand: { comanda: { id: 'preview-order', ibee_id: '19124', client: 'Emblema Retail Solutions S.R.L.', titlu: 'Display pentru campania de iarnă — 7 puzzle-uri' } } }) as CalendarEntry;
  return <div className="min-w-0">
    <p className="mb-2 text-xs text-slate-500">Apasă pe un text din exemplu ca să selectezi setarea lui. Exemple fictive; previzualizarea nu modifică lucrări.</p>
    <style>{typographyCss(settings, true) + '[data-typography-preview] [data-ui-type]{pointer-events:auto}'}{`[data-typography-preview] [data-ui-type="${selected}"]{outline:2px solid #818cf8;outline-offset:2px}`}</style>
    <div className="overflow-auto rounded-lg border bg-slate-100 p-2">
      <div data-typography-preview data-preview-device={device} className="mx-auto min-w-0 bg-white p-3" style={{ width: device === 'phone' ? 360 : '100%', maxWidth: '100%' }}
        onClickCapture={event => { event.preventDefault(); event.stopPropagation(); const element = (event.target as HTMLElement).closest<HTMLElement>('[data-ui-type]'); if (element?.dataset.uiType) onSelect(element.dataset.uiType as TypographyRole); }}
        onPointerDownCapture={event => event.stopPropagation()} onContextMenu={event => event.preventDefault()}>
        {group === 'Calendar' && <div className="flex min-w-0 gap-2">
          {sidebar && device === 'desktop' && <div aria-hidden className="w-20 shrink-0 space-y-3 bg-slate-900 p-2 text-[11px] text-slate-200">Meniu<div className="bg-indigo-600 p-1">Calendar</div><div>Comenzi</div><div>Operator</div></div>}
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-2 rounded border bg-indigo-50 p-2">{text('calendarMachine', 'CNC')} · {text('calendarMachine', 'DTP')} · {text('calendarMachine', 'Epson')}</div>
            <div style={{ zoom: zoom / 100 }}>
              <div className={`mb-2 grid gap-1 ${device === 'phone' ? 'grid-cols-1' : 'grid-cols-3'}`}>{['Luni', 'Marți', 'Miercuri'].slice(0, device === 'phone' ? 1 : 3).map(day => <div key={day} className="rounded border bg-slate-50 p-2 text-center">{text('calendarDay', day)}<br/>{text('calendarDate', '25.11', '#64748b')}</div>)}</div>
              <DndContext><div className={`grid gap-1 ${device === 'phone' ? 'grid-cols-1' : 'grid-cols-3'}`}>{['amber', 'blue', 'green'].slice(0, device === 'phone' ? 1 : 3).map((color, index) => <CalendarSlotCell key={color} dayKey="2026-11-25" dayLabel="Miercuri" slot={index} entry={card(index, color)} density={sidebar ? 'dense' : 'comfortable'} isReadOnly onOpen={() => {}} onMouseMove={() => {}} onMouseLeave={() => {}}/>)}</div></DndContext>
              <div className="mt-2 flex items-center gap-2">{text('calendarClock', 'CNC', '#0d5f66', 'flex h-8 w-8 items-center justify-center rounded-full border-2 border-indigo-400')}{text('calendarStatus', 'ÎN LUCRU', '#a16207')}</div>
            </div>
          </div>
        </div>}
        {group === 'Ferestre calendar' && <div className="mx-auto max-w-md space-y-3 border p-3">
          <div className="border-b pb-2">{text('calendarWindowHeading', 'Miercuri 25.11 · slot 1')}<br/>{text('calendarDate', '2026-11-25', '#64748b')}</div>
          <div className="rounded border bg-slate-50 p-3">{text('calendarWindowNumber', '#19124')}<br/>{text('calendarWindowClient', 'Emblema Retail Solutions S.R.L.')}<br/>{text('calendarWindowTitle', 'Display pentru campania de iarnă')}</div>
          <div className="flex gap-2"><span className="h-5 w-5 rounded-full bg-amber-200"/><span className="h-5 w-5 rounded-full bg-indigo-200"/></div>
          <div className="rounded border p-2">{text('calendarMachine', '▾ CNC')}<div className="my-2 h-1.5 rounded bg-indigo-500"/>{text('calendarProgress', '37% · În curs: Debitare', '#a16207')}</div>
          <div className="rounded border bg-amber-50 p-2">{text('calendarJobTitle', 'Emblema Retail — Display de iarnă')}<br/>{text('calendarJobDetails', 'Forex 5 mm, muchii curate. Ambalare individuală.')}</div>
        </div>}
        {group === 'Lista de comenzi' && <>
          <div className="mb-3 rounded border bg-slate-50 p-2">{text('ordersFilters', 'Caută titlu, client…  ·  Toate  ·  Astăzi  ·  Sortează')}</div>
          {device === 'desktop' ? <div className="overflow-auto"><table className="w-full text-left"><thead><tr>{['IBEE', 'Client', 'Titlu', 'Deadline', 'Status'].map(label => <th key={label} className="border-b p-2">{text('ordersHead', label, '#64748b')}</th>)}</tr></thead><tbody><tr><td className="p-2">{text('ordersNumber', '19124')}</td><td className="p-2">{text('ordersClient', 'Emblema Retail Solutions')}</td><td className="p-2">{text('ordersTitle', 'Display de iarnă')}</td><td className="p-2">{text('ordersDeadline', '25.11.2026', '#dc2626')}</td><td className="p-2">{text('ordersStatus', 'În producție', '#a16207', 'rounded bg-amber-100 p-1')}</td></tr></tbody></table></div> : <div className="space-y-2 rounded border p-3">{text('ordersHead', 'COMANDĂ')}<br/>{text('ordersNumber', '#19124')}<br/>{text('ordersClient', 'Emblema Retail Solutions')}<br/>{text('ordersTitle', 'Display de iarnă')}<br/>{text('ordersDeadline', '25.11.2026', '#dc2626')} · {text('ordersStatus', 'În producție', '#a16207')}</div>}
          <div className="mt-2 rounded border p-2">{text('ordersDetails', 'Agent: Andrei · CNC · Livrare')}</div>
        </>}
        {group === 'Aprovizionare' && <div className="space-y-3">
          <div className="rounded border bg-slate-50 p-2">{text('procurementControls', 'Caută comandă… · Roșu · Galben · Verde')}</div>
          <div className="grid grid-cols-1 gap-2 rounded border bg-slate-100 p-3 md:grid-cols-3"><div>{text('procurementNumber', '#19124')} · {text('procurementClient', 'Emblema Retail Solutions')}</div>{text('procurementTitle', 'Display de iarnă')}{text('procurementDeadline', '25.11.2026', '#dc2626')}<div className="md:col-span-3">{text('procurementMeta', 'Acum 10 min · Andrei', '#64748b')}</div></div>
          <div className="overflow-auto rounded border"><table className="w-full text-left"><thead><tr>{['Material / Cod / Format', 'Necesar', 'Preț', 'Status'].map(label => <th key={label} className="border-b p-2">{text('procurementTableHead', label, '#64748b')}</th>)}</tr></thead><tbody><tr><td className="p-2">{text('procurementMaterial', 'Forex 5 mm · FX-5 · 2050×3050')}</td><td className="p-2">{text('procurementQuantity', '2 buc.')}</td><td className="p-2">{text('procurementPrice', '21 EUR')}</td><td className="p-2">{text('procurementStatus', 'Comandat', '#a16207')}</td></tr></tbody></table></div>
          <div className="rounded border border-red-200 bg-red-50 p-2">{text('procurementNotes', 'Observații: verifică termenul de livrare cu furnizorul.', '#b91c1c')}</div>
        </div>}
        {group === 'Materiale comandate' && <div className="space-y-3">
          {text('orderedHeading', 'Materiale comandate')}
          <div className="rounded border bg-slate-50 p-2">{text('orderedControls', 'Caută material… · Roșu · Galben · Verde · Ignorate')}</div>
          <div className="max-w-md space-y-2 rounded-lg border p-3">{text('orderedMaterial', 'Forex alb 5 mm')}<br/>{text('orderedFormat', '2050×3050 mm · cod FX-5', '#64748b')}<br/>{text('orderedOrder', '#19124 · Emblema Retail — Display de iarnă', '#3730a3')}<br/>{text('orderedQuantity', 'Comandat: 3 · primit: 2 · Furnizor')}<br/>{text('orderedDate', 'Recepționat: 25.11.2026, 14:30', '#047857')}<div className="flex gap-2">{text('orderedControls', 'Recepționează', '#047857')}{text('orderedControls', 'Retur', '#c2410c')}{text('orderedControls', 'Ignoră', '#64748b')}</div></div>
        </div>}
        {group === 'Magazie' && <div className="space-y-3">
          <div className="rounded border bg-slate-50 p-2">{text('warehouseControls', 'Caută material… · Fișă inventar · Selectează')}</div>
          <div className="rounded border bg-slate-100 p-2">{text('warehouseCategory', 'Materiale rigide / Forex')}</div>
          <div className="space-y-2 rounded-lg border p-3"><div>{text('warehouseName', 'Forex alb 5 mm')} · {text('warehouseCode', 'FX-5', '#64748b')}</div><div>{text('warehousePrice', '21 EUR/mp', '#0a4b51')}</div><div>{text('warehouseStock', 'Fizic 24 mp · Rezervat 6 mp · Disponibil 18 mp')}</div><div className="flex flex-wrap gap-2 rounded border p-2">{text('warehouseFormat', '2050 × 3050 mm')}{text('warehouseStock', '3 plăci', '#047857')}</div><div className="flex flex-wrap gap-2 rounded border p-2">{text('warehouseFormat', '1000 × 2000 mm')}{text('warehouseStock', '0 plăci', '#64748b')}</div></div>
        </div>}
        {group === 'Mod operator' && <div className="mx-auto max-w-sm space-y-3">
          <div className="rounded border bg-slate-50 p-3">{text('operatorHeader', 'CNC · În curs / Restanțe')}</div>
          <div className="space-y-2 rounded-lg border border-l-8 border-l-green-500 p-3">
            <div className="flex justify-between gap-2">{text('operatorNumber', 'Ordine #1 · 19124 · 25.11')}{text('operatorStatus', '● RULEAZĂ', '#16a34a')}</div>
            {text('operatorClient', 'Emblema Retail Solutions S.R.L.')}<br/>{text('operatorTitle', 'Display pentru campania de iarnă')}
            <div>{text('operatorDescription', '7 seturi din Forex de 5 mm, cu finisare pe contur.')}</div>
            <div className="break-all rounded border bg-slate-50 p-2">{text('operatorPaths', '\\Server\Productie\Campanie iarna\Fisiere')}</div>
            <div className="rounded border border-indigo-200 bg-indigo-50 p-2">{text('operatorInstructions', 'Verifică dimensiunile înainte de debitare. Protejează fețele printate.')}</div>
            <div className="h-1.5 rounded bg-green-500"/>{text('operatorProgress', '37% · În curs: Debitare', '#a16207')}
            <div className="flex justify-between gap-2 border-t pt-2">{text('operatorActions', 'PAUZĂ', '#a16207')}{text('operatorActions', 'Gata', '#0d5f66')}{text('operatorActions', 'Problemă', '#dc2626')}</div>
          </div>
        </div>}
      </div>
    </div>
  </div>;
}
