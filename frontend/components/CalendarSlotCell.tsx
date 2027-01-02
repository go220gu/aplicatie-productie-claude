"use client";
import CalendarWorkDragHandle from '@/components/CalendarWorkDragHandle';
import {esteMontaj,lucrareTeren,paginaTeren} from '@/lib/montaje';
import SurveyJobDeleteButton from './SurveyJobDeleteButton';
import CalendarProgressButton from '@/components/CalendarProgressButton';
import { WorkflowOverview } from '@/components/WorkflowControls';
import { useAppFeature } from '@/context/AppFeaturesProvider';

import Link from "next/link";
import {useRouter} from 'next/navigation';
import React, { useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { CalendarCheck2, Check, Eye, Pin, Plus, SlidersHorizontal, HardHat, Ruler } from "lucide-react";
import { CALENDAR_WINDOW_MIME, calendarTransferId, readTrustedCalendarWindowDrag, registerCalendarWindowDrag, type CalendarWindowDrag } from '@/lib/calendarWindows';
import { useLegenda } from '@/hooks/useLegendaCalendar';
import AlegeCuloare from '@/components/calendar/AlegeCuloare';
import { culoareIntrare } from '@/lib/calendarLegenda';
import { isShelfDay, type CalendarEntry } from "@/lib/calendarWeek";
import { MachineProgressBars, type OrderMachineProgress } from "@/components/CalendarMachineBar";
import { useMachineAlerts } from '@/context/MachineAlertsProvider';
import CalendarProductionIndicator from '@/components/CalendarProductionIndicator';

export function cellDropId(dayKey: string, slot: number) {
  return `cell:${dayKey}:${slot}`;
}

export function parseCellDropId(id: string): { dayKey: string; slot: number } | null {
  if (!id.startsWith("cell:")) return null;
  const parts = id.split(":");
  if (parts.length < 3) return null;
  const slot = Number(parts[parts.length - 1]);
  const dayKey = parts.slice(1, -1).join(":");
  if (!dayKey || Number.isNaN(slot)) return null;
  return { dayKey, slot };
}

/** comfortable = sidebar ascuns; dense = sidebar vizibil; compact = multi-săptămână */
export type SlotDensity = "comfortable" | "dense" | "compact";

type Props = {
  dayKey: string;
  dayLabel: string;
  slot: number;
  entry: CalendarEntry | null;
  production?: OrderMachineProgress[];
  isReadOnly: boolean;
  groupHighlight?: boolean;
  density?: SlotDensity;
  /** @deprecated folosește density="compact" */
  compact?: boolean;
  onOpen: () => void;
  onTogglePin?: () => void;
  onToggleDone?: () => void;
  onCuloare?: (id: string) => void;
  onEditProduction?: (anchor: HTMLElement) => void;
  onForceRefresh?: () => void;
  onSyncDelivery?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
  windowUserId?: string;
  allowWindowDrag?: boolean;
  onWindowDrop?: (payload: CalendarWindowDrag, day: string, slot: number, clone: boolean) => void;
};

const DENSITY = {
  comfortable: { cell: "min-h-[5rem] px-2.5 py-1.5", id: "text-xs", client: "text-sm", title: "text-[13px] line-clamp-2", notes: "text-xs", freeText: "text-sm line-clamp-4", showTitle: true },
  dense: { cell: "min-h-[3.5rem] px-2 py-1", id: "text-[11px]", client: "text-[13px]", title: "text-xs line-clamp-1", notes: "text-[11px]", freeText: "text-xs line-clamp-2", showTitle: true },
  compact: { cell: "min-h-[2.75rem] px-1.5 py-1", id: "text-[11px]", client: "text-xs", title: "", notes: "text-[11px]", freeText: "text-[11px] line-clamp-2", showTitle: false },
} as const;

export default function CalendarSlotCell({
  dayKey,
  slot,
  entry,
  production = [],
  isReadOnly,
  groupHighlight,
  density,
  compact = false,
  onOpen,
  onTogglePin,
  onToggleDone,
  onCuloare,
  onEditProduction,
  onForceRefresh,
  onSyncDelivery,
  onContextMenu,
  onMouseMove,
  onMouseLeave,
  windowUserId,
  allowWindowDrag = true,
  onWindowDrop,
}: Props) {
  const [windowOver, setWindowOver] = useState(false);
  const d: SlotDensity = density ?? (compact ? "compact" : "comfortable");
  const operationEditingEnabled=useAppFeature('calendarOperationEditing');
  const S = DENSITY[d];

  const dropId = cellDropId(dayKey, slot);
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: dropId,
    data: { dayKey, slot },
    disabled: isReadOnly,
  });

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    setActivatorNodeRef,
    transform,
    isDragging,
  } = useDraggable({
    id: entry ? `entry:${entry.id}` : `empty:${dayKey}:${slot}`,
    disabled: isReadOnly || !entry,
    data: { dayKey, slot, entry },
  });

  const setRefs = (node: HTMLElement | null) => {
    setDropRef(node);
    setDragRef(node);
  };

  const { problemOrderIds = [] } = useMachineAlerts();
  const router=useRouter();
  const hasWorkflowProblem = !!entry?.comanda && problemOrderIds.includes(entry.comanda);
  const survey=lucrareTeren(entry?.comanda),montaj=esteMontaj(entry?.comanda);
  const color = culoareIntrare(useLegenda(), entry);
  const cmd = entry?.expand?.comanda;
  const isDone = !!entry?.done;
  const cellNotes = entry?.notes?.trim() || "";
  const legendLabel = montaj ? (isDone ? 'MONTAJ TERMINAT' : 'MONTAJ') : survey ? 'RELEVEU' : color.nume;
  const stareLegenda = isDone ? (montaj ? 'Terminat' : color.nume && legendLabel === color.nume && /^livrat/i.test(color.nume) ? color.nume : 'Livrat') : legendLabel;
  const style: React.CSSProperties = {
    ...(entry ? { background: color.fundal, borderLeftColor: color.margine, color: color.text } : {}),
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.45 : 1,
    pointerEvents: isDragging ? "none" : undefined,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setRefs}
      data-calendar-cell={dropId}
      data-calendar-entry={entry?.id}
      onDragOver={e => {
        if (isReadOnly || !onWindowDrop || !e.dataTransfer.types.includes(CALENDAR_WINDOW_MIME)) return;
        e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = e.shiftKey ? 'copy' : 'move'; setWindowOver(true);
      }}
      onDragLeave={() => setWindowOver(false)}
      onDrop={e => {
        setWindowOver(false);
        if (isReadOnly || !onWindowDrop || !windowUserId || !e.dataTransfer.types.includes(CALENDAR_WINDOW_MIME)) return;
        e.preventDefault(); e.stopPropagation();
        const payload = readTrustedCalendarWindowDrag(e.dataTransfer.getData(CALENDAR_WINDOW_MIME), windowUserId, window.location.origin);
        if (payload) onWindowDrop(payload, dayKey, slot, e.shiftKey || payload.clone);
      }}
      style={style}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (isDragging) return;
        if(survey&&entry?.comanda){router.push(paginaTeren(entry.comanda));return;}
        onOpen();
      }}
      onContextMenu={(e) => {
        const orderId = entry?.comanda || entry?.expand?.comanda?.id;
        if(survey&&orderId){e.preventDefault();e.stopPropagation();router.push(paginaTeren(orderId));return;}
        if (!orderId || !onContextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if(survey&&entry?.comanda)router.push(paginaTeren(entry.comanda));else onOpen();
        }
      }}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={`cartonas group/c relative flex w-full flex-col rounded-[3px] text-left select-none ${S.cell} ${entry ? "cursor-grab border-l-4 active:cursor-grabbing" : "cartonas-gol cursor-pointer"} ${
        isOver || windowOver ? "ring-2 ring-indigo-500" : groupHighlight && !isDone ? "ring-2 ring-indigo-300" : ""} ${isDragging ? "shadow-lg" : ""}`}
      data-workflow-problem={hasWorkflowProblem || undefined}
    >
      {entry && (
        <div className="cartonas-actiuni" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
          {survey && entry.comanda && <Link href={paginaTeren(entry.comanda)} prefetch={false} aria-label={montaj ? 'Deschide montajul' : 'Deschide releveul'} title={montaj ? 'Deschide montajul' : 'Deschide releveul'}>{montaj ? <HardHat size={14}/> : <Ruler size={14}/>}</Link>}
          {survey && !montaj && entry.comanda && !isReadOnly && <SurveyJobDeleteButton id={entry.comanda} className="" size={14}/>}
          {!isReadOnly && !montaj && onToggleDone && <button type="button" data-tour={entry.comanda && !survey ? 'order-delivery' : undefined} aria-pressed={isDone} onClick={onToggleDone}
            title={entry.comanda && !survey ? (isDone ? "Treci comanda în producție" : "Marchează comanda ca livrată") : (isDone ? "Marchează ca neterminat" : "Marchează ca terminat")}><Check size={14} strokeWidth={2.5}/></button>}
          {operationEditingEnabled && !survey && !isReadOnly && onEditProduction ? <button type="button" aria-label="Editează starea operațiilor" title="Progres, Gata / Redeschide, Problemă" onClick={event => { onMouseLeave(); onEditProduction(event.currentTarget); }}><SlidersHorizontal size={14}/></button> : !survey && <CalendarProgressButton target={entry.comanda || undefined} size={14}/>}
          {!isReadOnly && onCuloare && <AlegeCuloare valoare={entry.color} onAlege={onCuloare} marime={14} className=""/>}
          {!isReadOnly && onTogglePin && <button type="button" aria-pressed={!!entry.pinned} title={entry.pinned ? "Anulează pin (sus)" : "Ține sus"} onClick={onTogglePin}><Pin size={14}/></button>}
          {!survey && !isReadOnly && onSyncDelivery && <button type="button" title="Sincronizează termenul de livrare din comandă cu data din calendar (schimbă în FIX)" onClick={onSyncDelivery}><CalendarCheck2 size={14}/></button>}
          {!isReadOnly && onForceRefresh && cellNotes && <button type="button" title="Forțează afișarea observațiilor din celulă" onClick={onForceRefresh}><Eye size={14}/></button>}
          {!isReadOnly && <CalendarWorkDragHandle attributes={attributes} listeners={listeners} setActivatorNodeRef={setActivatorNodeRef}
            onWindowDrag={allowWindowDrag && windowUserId && onWindowDrop ? e => {
              e.stopPropagation(); onMouseLeave();
              const payload: CalendarWindowDrag = { version: 1, transferId: calendarTransferId(), origin: window.location.origin, userId: windowUserId, entryId: entry.id, sourceDay: dayKey, sourceSlot: slot, clone: e.shiftKey, startedAt: Date.now() };
              if (!registerCalendarWindowDrag(payload)) { e.preventDefault(); window.alert('Transferul între ferestre necesită stocarea locală a browserului. Permite stocarea pentru această aplicație.'); return; }
              e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData(CALENDAR_WINDOW_MIME, JSON.stringify(payload));
              e.dataTransfer.setDragImage(e.currentTarget.closest('[data-calendar-cell]') as HTMLElement, 15, 15);
            } : undefined}/>}
        </div>
      )}

      <div className="flex w-full grow flex-col" {...(entry && !isReadOnly ? { ...listeners, ...attributes } : {})}>
        {!entry ? <span className="cartonas-adauga"><Plus size={14}/>{isReadOnly ? '' : 'Adaugă'}</span> : <div className="pointer-events-none min-w-0">
          <div className={`flex min-w-0 items-center gap-1.5 leading-5 opacity-80 ${S.id}`}>
            {cmd && <span data-ui-type="calendarNumber" className="shrink-0 tabular-nums">{cmd.ibee_id || cmd.numar || "—"}</span>}
            {cmd && !survey && <CalendarProductionIndicator orderId={entry.comanda}/>}
            {entry.pinned && <Pin size={11} aria-label="Ținut sus" className="shrink-0 fill-current"/>}
            {hasWorkflowProblem && <span title="Problemă semnalată" aria-label="Problemă semnalată" className="shrink-0 rounded-sm bg-red-700 px-1 text-[11px] font-semibold leading-4 text-white opacity-100">Problemă</span>}
            <span data-ui-type="calendarStatus" title={stareLegenda} className="ml-auto inline-flex min-w-0 items-center gap-1">{isDone && <Check size={12} strokeWidth={3} className="shrink-0"/>}<span className="truncate">{stareLegenda}</span></span>
          </div>
          {cmd ? <>
            <div data-ui-type="calendarClient" className={`font-semibold leading-snug line-clamp-2 ${S.client}`}>{cmd.client || "—"}</div>
            {(S.showTitle || isShelfDay(dayKey)) && <div data-ui-type="calendarTitle" title={cmd.titlu || undefined} className={`leading-snug ${S.title || "text-xs line-clamp-2"}`}>{cmd.titlu || "—"}</div>}
          </> : <div data-ui-type="calendarNotes" className={`font-semibold leading-snug whitespace-pre-wrap ${S.freeText}`}>{entry.text || "—"}</div>}
          {cellNotes && <div data-ui-type="calendarNotes" className={`mt-1 whitespace-pre-wrap border-t border-current/15 pt-1 leading-snug ${S.notes}`}>{cellNotes}</div>}
        </div>}
        {entry && !survey && <div className="mt-auto pt-1 empty:hidden"><WorkflowOverview target={entry.comanda || undefined} fallback={production.length > 0 ? <MachineProgressBars items={production} orderId={entry.comanda || undefined}/> : null}/></div>}
      </div>
    </div>
  );
}
