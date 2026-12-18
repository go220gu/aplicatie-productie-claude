"use client";

import { useDraggable } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';

type Props = Pick<ReturnType<typeof useDraggable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'> & {
  disabled?: boolean;
  className?: string;
};

export default function CalendarWorkDragHandle({ attributes, listeners, setActivatorNodeRef, disabled, className = '' }: Props) {
  return <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
    disabled={disabled} data-calendar-work-drag-handle
    aria-label="Trage lucrarea" title="Trage pe o zi sau pe denumirea unui utilaj · Shift: clonează între utilaje"
    className={`inline-flex h-6 w-6 shrink-0 touch-none select-none items-center justify-center rounded border border-current/20 bg-white/80 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 cursor-grab active:cursor-grabbing disabled:opacity-40 ${className}`}
    onPointerDown={event => { event.stopPropagation(); listeners?.onPointerDown?.(event); }}
    onMouseDown={event => { event.stopPropagation(); listeners?.onMouseDown?.(event); }}
    onTouchStart={event => { event.stopPropagation(); listeners?.onTouchStart?.(event); }}
    onKeyDown={event => { event.stopPropagation(); listeners?.onKeyDown?.(event); }}
    onClick={event => { event.preventDefault(); event.stopPropagation(); }}
    onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}>
    <GripVertical size={13} />
  </button>;
}
