"use client";
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import type { IdWidget } from '@/lib/acasa';

type Rand = { id: IdWidget; nume: string; bifat: boolean };
function Loc({ id, nume, bifat, onComuta }: Rand & { onComuta: () => void }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id });
  return <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`flex h-10 items-center rounded border bg-white ${isDragging ? 'relative z-10 border-slate-900 shadow-elevated' : 'border-slate-200'}`}>
    <label className={`flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2.5 pl-3 text-sm ${bifat ? 'text-slate-900' : 'text-slate-500'}`}><input type="checkbox" checked={bifat} onChange={onComuta} className="h-4 w-4 shrink-0"/><span className="truncate" title={nume}>{nume}</span></label>
    <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Mută: ${nume}`} title="Trage pentru a schimba ordinea" className="grid h-full w-8 shrink-0 cursor-grab touch-none place-items-center text-slate-400 hover:text-slate-900"><GripVertical size={15}/></button></li>;
}
/** Toate widgeturile pe trei coloane: bifa le arată, mânerul le mută. */
export default function Personalizeaza({ randuri, onComuta, onOrdine }: { randuri: Rand[]; onComuta: (id: IdWidget) => void; onOrdine: (ordine: IdWidget[]) => void }) {
  const ids = randuri.map(r => r.id), senzori = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return <DndContext id="personalizeaza" sensors={senzori} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (over && over.id !== active.id) onOrdine(arrayMove(ids, ids.indexOf(active.id as IdWidget), ids.indexOf(over.id as IdWidget))); }}>
    <SortableContext items={ids} strategy={rectSortingStrategy}><ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{randuri.map(r => <Loc key={r.id} {...r} onComuta={() => onComuta(r.id)}/>)}</ul></SortableContext></DndContext>;
}
