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
import { CalendarCheck2, Check, Eye, Pin, SlidersHorizontal, HardHat, Ruler } from "lucide-react";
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
  comfortable: {
    cell: "px-2 py-2 min-h-[4.5rem]",
    actions: "top-1 right-1",
    btn: "p-1",
    icon: 12,
    livratWrap: "bottom-1 right-1",
    livrat: "text-[9px] px-1.5 py-0.5",
    contentPad: "pr-12",
    empty: "text-[11px]",
    id: "text-[11px]",
    client: "text-xs",
    title: "text-[11px] leading-snug line-clamp-2",
    notes: "text-[10px]",
    freeText: "text-xs line-clamp-4",
    showTitle: true,
  },
  dense: {
    cell: "px-1.5 py-1 min-h-[3.25rem]",
    actions: "top-0.5 right-0.5",
    btn: "p-0.5",
    icon: 10,
    livratWrap: "bottom-0.5 right-0.5",
    livrat: "text-[8px] px-1 py-0",
    contentPad: "pr-9",
    empty: "text-[10px]",
    id: "text-[9px]",
    client: "text-[11px]",
    title: "text-[10px] leading-tight line-clamp-1",
    notes: "text-[9px]",
    freeText: "text-[11px] line-clamp-2",
    showTitle: true,
  },
  compact: {
    cell: "px-1.5 py-1 min-h-[2.75rem]",
    actions: "top-0.5 right-0.5",
    btn: "p-0.5",
    icon: 10,
    livratWrap: "bottom-0.5 right-0.5",
    livrat: "text-[8px] px-1 py-0",
    contentPad: "pr-9",
    empty: "text-[10px]",
    id: "text-[9px]",
    client: "text-[10px]",
    title: "",
    notes: "text-[9px]",
    freeText: "text-[10px] line-clamp-2",
    showTitle: false,
  },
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
  const style: React.CSSProperties = {
    background: color.fundal, borderColor: isOver || windowOver ? undefined : color.margine, color: color.text, outlineColor: isDone ? color.margine : undefined,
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
      className={`relative w-full text-left rounded-[3px] border transition select-none ${S.cell} ${
        "flex flex-col" /* fără înălțimi în procente: în Safari rândul ar crește și nu ar mai reveni */
      } ${
        entry ? "opacity-100 cursor-grab active:cursor-grabbing" : "opacity-70 hover:opacity-100 border-dashed cursor-pointer"
      } ${isOver || windowOver ? "ring-2 ring-indigo-400 border-indigo-400" : ""} ${
        isDragging ? "shadow-lg" : "hover:shadow-sm"
      } ${groupHighlight && !isDone ? "ring-2 ring-violet-400/80" : ""} ${
        entry?.pinned && !isDone ? "outline outline-1 outline-offset-[-1px] outline-amber-500" : ""
      } ${isDone ? "outline outline-2 outline-offset-[-2px]" : ""}`}
      data-workflow-problem={hasWorkflowProblem || undefined}
    >
      {hasWorkflowProblem && (
        <span title="Problemă semnalată" aria-label="Problemă semnalată" className="absolute bottom-1 left-1 z-10 rounded-full bg-red-700 px-1 text-xs font-bold text-white">!</span>
      )}
      {entry && (
        <div className={`absolute z-10 flex items-center gap-0.5 ${S.actions}`}>
          {survey&&entry.comanda&&<Link href={paginaTeren(entry.comanda)} prefetch={false} aria-label={montaj?'Deschide montajul':'Deschide releveul'} title={montaj?'Deschide montajul':'Deschide releveul'} className={`rounded border border-cyan-200 bg-white/95 text-cyan-700 ${S.btn}`} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>{montaj?<HardHat size={S.icon}/>:<Ruler size={S.icon}/>}</Link>}
          {survey&&!montaj&&entry.comanda&&!isReadOnly&&<SurveyJobDeleteButton id={entry.comanda} className={`rounded border bg-white/95 ${S.btn}`} size={S.icon}/>}
          {operationEditingEnabled && !survey && !isReadOnly && onEditProduction ? <button type="button" aria-label="Editează starea operațiilor" title="Progres, Gata / Redeschide, Problemă" className={`rounded-[2px] border border-indigo-200 bg-white/95 text-indigo-700 ${S.btn}`} onPointerDown={event=>event.stopPropagation()} onMouseDown={event=>event.stopPropagation()} onClick={event=>{event.preventDefault();event.stopPropagation();onMouseLeave();onEditProduction(event.currentTarget);}}><SlidersHorizontal size={S.icon}/></button> : !survey && <CalendarProgressButton target={entry.comanda || undefined} className={S.btn} size={S.icon}/>}
          {!isReadOnly && !montaj && onToggleDone && (
            <button
              type="button"
              data-tour={entry.comanda && !survey ? 'order-delivery' : undefined}
              aria-pressed={isDone}
              title={entry.comanda && !survey ? (isDone ? "Treci comanda în producție" : "Marchează comanda ca livrată") : (isDone ? "Marchează ca neterminat" : "Marchează ca terminat")}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleDone();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`rounded-[2px] transition border ${S.btn} ${
                isDone
                  ? "bg-emerald-600 text-white border-emerald-700 shadow"
                  : "bg-white/90 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 border-slate-200"
              }`}
            >
              <Check size={S.icon} strokeWidth={isDone ? 3 : 2} />
            </button>
          )}
          {!isReadOnly && onTogglePin && (
            <button
              type="button"
              title={entry.pinned ? "Anulează pin (sus)" : "Pin on top"}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onTogglePin();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`rounded-[2px] transition ${S.btn} ${
                entry.pinned
                  ? "bg-amber-500 text-white shadow"
                  : "bg-white/90 text-slate-400 hover:text-amber-600 hover:bg-amber-50 border border-slate-200"
              }`}
            >
              <Pin size={S.icon} className={entry.pinned ? "fill-current" : ""} />
            </button>
          )}
          {!isReadOnly && onForceRefresh && cellNotes && (
            <button
              type="button"
              title="Forțează afișarea observațiilor din celulă"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onForceRefresh();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`rounded-[2px] transition ${S.btn} bg-white/90 text-slate-500 hover:text-slate-900 hover:bg-slate-50 border border-slate-200`}
            >
              <Eye size={S.icon} />
            </button>
          )}
          {!survey && !isReadOnly && onSyncDelivery && (
            <button
              type="button"
              title="Sincronizează termenul de livrare din comandă cu data din calendar (schimbă în FIX)"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSyncDelivery();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`rounded-[2px] transition ${S.btn} bg-white/90 text-orange-500 hover:text-orange-700 hover:bg-orange-50 border border-slate-200`}
            >
              <CalendarCheck2 size={S.icon} />
            </button>
          )}
        </div>
      )}

      {isDone && (
        <div className={`absolute z-10 pointer-events-none ${S.livratWrap} ${!isReadOnly ? onCuloare ? '!right-12' : '!right-7' : ''}`}>
          <span data-ui-type="calendarStatus" className={`font-black tracking-wide uppercase bg-emerald-600 text-white rounded-[2px] ${S.livrat}`}>
            {montaj ? 'Terminat' : 'Livrat'}
          </span>
        </div>
      )}

      <div
        className={`w-full grow ${entry && !isReadOnly ? S.contentPad : ""} ${
          isDone ? "opacity-80" : ""
        } ${isDone ? "pb-4" : ""}`}
        {...(entry && !isReadOnly ? { ...listeners, ...attributes } : {})}
      >
        {!entry ? (
          <span className={`text-slate-400 ${S.empty}`}>+ slot {slot + 1}</span>
        ) : cmd ? (
          <div className={`space-y-0.5 pointer-events-none ${isDone ? "line-through decoration-emerald-700/70" : ""}`}>
            <div className="flex items-center gap-1 min-w-0">
              <div data-ui-type="calendarNumber" className={`shrink-0 font-mono font-bold opacity-80 ${S.id}`}>#{cmd.ibee_id || cmd.numar || "—"}</div>
              {!survey&&<CalendarProductionIndicator orderId={entry.comanda}/>}
            </div>
            {legendLabel && <div data-ui-type="calendarStatus" title={legendLabel} className={`truncate font-semibold leading-tight opacity-75 ${density === "compact" ? "text-[9px]" : "text-[10px]"}`}>{legendLabel}</div>}
            <div data-ui-type="calendarClient" className={`font-bold leading-snug line-clamp-2 ${S.client}`}>{cmd.client || "—"}</div>
            {(S.showTitle || isShelfDay(dayKey)) && <div data-ui-type="calendarTitle" title={cmd.titlu || undefined} className={`opacity-90 ${S.title || "text-[10px] leading-snug line-clamp-2"}`}>{cmd.titlu || "—"}</div>}
            {cellNotes ? (
              <div data-ui-type="calendarNotes"
                className={`italic opacity-80 leading-snug whitespace-pre-wrap mt-0.5 pt-0.5 border-t border-current/15 no-underline ${S.notes}`}
              >
                {cellNotes}
              </div>
            ) : null}
          </div>
        ) : (
          <div className={`pointer-events-none ${isDone ? "line-through decoration-emerald-700/70" : ""}`}>
            {legendLabel ? (
              <div data-ui-type="calendarStatus" className="mb-0.5 text-[10px] font-semibold leading-tight opacity-75">{legendLabel}</div>
            ) : null}
            <div data-ui-type="calendarNotes" className={`font-semibold leading-snug whitespace-pre-wrap ${S.freeText}`}>
              {entry.text || "—"}
            </div>
            {cellNotes ? (
              <div data-ui-type="calendarNotes"
                className={`italic opacity-80 leading-snug whitespace-pre-wrap mt-0.5 pt-0.5 border-t border-current/15 no-underline ${S.notes}`}
              >
                {cellNotes}
              </div>
            ) : null}
          </div>
        )}
        {!survey&&<WorkflowOverview target={entry?.comanda || undefined} fallback={production.length > 0 ? <MachineProgressBars items={production} orderId={entry?.comanda || undefined} /> : null}/>}
      </div>
      {entry && !isReadOnly && onCuloare && <AlegeCuloare valoare={entry.color} onAlege={onCuloare} marime={12} className="absolute bottom-0.5 right-6 z-10 grid h-5 w-5 place-items-center rounded-[2px] border border-slate-200 bg-white/90 text-slate-500 hover:text-indigo-700"/>}
      {entry && !isReadOnly && <CalendarWorkDragHandle attributes={attributes} listeners={listeners} setActivatorNodeRef={setActivatorNodeRef}
        onWindowDrag={allowWindowDrag && windowUserId && onWindowDrop ? e => {
              e.stopPropagation(); onMouseLeave();
              const payload: CalendarWindowDrag = { version: 1, transferId: calendarTransferId(), origin: window.location.origin, userId: windowUserId, entryId: entry.id, sourceDay: dayKey, sourceSlot: slot, clone: e.shiftKey, startedAt: Date.now() };
              if (!registerCalendarWindowDrag(payload)) { e.preventDefault(); window.alert('Transferul între ferestre necesită stocarea locală a browserului. Permite stocarea pentru această aplicație.'); return; }
              e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData(CALENDAR_WINDOW_MIME, JSON.stringify(payload));
              e.dataTransfer.setDragImage(e.currentTarget.closest('[data-calendar-cell]') as HTMLElement, 15, 15);
        } : undefined}
        className="absolute bottom-0.5 right-0.5 z-10 !h-5 !w-5" />}
    </div>
  );
}
