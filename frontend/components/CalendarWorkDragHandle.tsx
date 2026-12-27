"use client";

import { useDraggable } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';

type Props = Pick<ReturnType<typeof useDraggable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'> & {
  onWindowDrag?: React.DragEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  className?: string;
};

export default function CalendarWorkDragHandle({ attributes, listeners, setActivatorNodeRef, onWindowDrag, disabled, className = '' }: Props) {
  return <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
    disabled={disabled} data-calendar-work-drag-handle
    aria-label="Trage lucrarea" title={onWindowDrag ? "Trage pe o zi sau pe denumirea unui departament · Shift: clonează între departamente · Alt: mută între ferestre · Alt + Shift: copiază" : "Trage pe o zi sau pe denumirea unui departament · Shift: clonează între departamente"}
    className={`inline-flex h-6 w-6 shrink-0 touch-none select-none items-center justify-center rounded border border-current/20 bg-white/80 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 cursor-grab active:cursor-grabbing disabled:opacity-40 ${className}`}
    onPointerDown={event => { event.stopPropagation(); if (!onWindowDrag || !event.altKey) listeners?.onPointerDown?.(event); }}
    onMouseDown={event => {
      event.stopPropagation();
      if (onWindowDrag) {
        event.currentTarget.draggable = event.altKey && event.button === 0;
        if (event.currentTarget.draggable) return;
      }
      listeners?.onMouseDown?.(event);
    }}
    onDragStart={onWindowDrag}
    onDragEnd={event => { event.currentTarget.draggable = false; }}
    onMouseUp={event => { event.currentTarget.draggable = false; }}
    onTouchStart={event => { event.stopPropagation(); listeners?.onTouchStart?.(event); }}
    onKeyDown={event => { event.stopPropagation(); listeners?.onKeyDown?.(event); }}
    onClick={event => { event.preventDefault(); event.stopPropagation(); }}
    onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}>
    <GripVertical size={13} />
  </button>;
}
