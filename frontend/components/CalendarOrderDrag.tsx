"use client";

import { Children, type ComponentProps, type ReactNode } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';
import type { MachineOrder } from '@/lib/machineCalendar';

export const calendarListDragId = (orderId: string) => `calendar-order:${orderId}`;

export function CalendarOrderHandle({ order, disabled = false, surface = 'table' }: { order: MachineOrder; disabled?: boolean; surface?: 'table' | 'mobile' }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `${calendarListDragId(order.id)}:${surface}`, data: { machineSearchOrder: order, calendarListOrder: true }, disabled,
  });
  return <button data-tour="orders-drag-handle" ref={setNodeRef} type="button" {...attributes} {...listeners} disabled={disabled}
    aria-label={`Programează comanda ${order.ibee_id || order.titlu || order.id}`}
    title="Trage în calendar sau pe un departament pentru programare"
    onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
    className="inline-flex h-7 w-6 touch-none items-center justify-center rounded text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-default disabled:opacity-30 cursor-grab active:cursor-grabbing"
    style={{ opacity: isDragging ? 0.35 : undefined }}><GripVertical size={14}/></button>;
}

export function CalendarOrderRow({ order, index, highlightColor, children, dragDisabled, ...props }: ComponentProps<'tr'> & {
  order: MachineOrder; index: number; highlightColor?: string; children: ReactNode; dragDisabled?: boolean;
}) {
  return <tr {...props} data-order-id={order.id} className={`${props.className || ''} ${index % 2 ? 'bg-slate-50' : 'bg-white'}`}
    style={{ ...props.style, ...(highlightColor && highlightColor !== 'transparent' ? { backgroundColor: highlightColor } : {}) }}>
    <td className="w-8 border-r border-slate-100 p-0.5 text-center"><CalendarOrderHandle order={order} disabled={dragDisabled}/></td>{Children.toArray(children)}
  </tr>;
}
