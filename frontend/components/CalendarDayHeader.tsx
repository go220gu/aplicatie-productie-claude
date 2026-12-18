"use client";
import { useDroppable } from '@dnd-kit/core';
import type { ReactNode } from 'react';

export default function CalendarDayHeader({ dayKey, dayLabel, disabled, className, children }: {
  dayKey: string; dayLabel: string; disabled: boolean; className: string; children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `calendar-day:${dayKey}`, disabled,
    data: { calendarDayDrop: true, dayKey, dayLabel } });
  return <div ref={setNodeRef} data-calendar-day={dayKey}
    title={disabled ? undefined : 'Trage o comandă aici: primul slot liber, apoi detalii și culoare'}
    className={`${className} ${isOver ? 'ring-2 ring-inset ring-indigo-500 !border-indigo-500 !bg-indigo-100' : ''}`}>
    {children}
  </div>;
}
