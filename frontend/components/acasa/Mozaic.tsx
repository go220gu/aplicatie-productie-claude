"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type CollisionDetection } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { GripVertical } from 'lucide-react';
import { Tragere } from './Cadru';

type Piesa = { id: string; nume: string; element: ReactNode };
const PAS = 4, SPATIU = 20;
const cauta: CollisionDetection = a => { const p = pointerWithin(a); return p.length ? p : closestCenter(a); };

/** Fiecare widget ocupă exact înălțimea lui, ca să nu rămână goluri între widgeturi de mărimi diferite. */
function Loc({ id, nume, element }: Piesa) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging, isOver } = useSortable({ id }), corp = useRef<HTMLDivElement>(null), [randuri, setRanduri] = useState(1);
  useLayoutEffect(() => { const c = corp.current; if (!c) return; const m = () => setRanduri(Math.ceil((c.offsetHeight + SPATIU) / PAS)); m(); const o = new ResizeObserver(m); o.observe(c); return () => o.disconnect(); }, []);
  return <div ref={setNodeRef} data-widget={id} style={{ gridRowEnd: `span ${randuri}` }} className="min-w-0"><div ref={corp} className={`rounded-2xl ${isDragging ? 'opacity-40' : isOver ? 'outline outline-2 outline-offset-4 outline-indigo-500' : ''}`}>
    <Tragere.Provider value={{ nume, legaManer: setActivatorNodeRef, attributes, listeners }}>{element}</Tragere.Provider></div></div>;
}
export default function Mozaic({ piese, onMuta }: { piese: Piesa[]; onMuta: (ordine: string[]) => void }) {
  const [tras, setTras] = useState<string | null>(null), ids = piese.map(p => p.id);
  const senzori = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return <DndContext id="acasa" sensors={senzori} collisionDetection={cauta} onDragStart={e => setTras(String(e.active.id))} onDragCancel={() => setTras(null)}
    onDragEnd={({ active, over }) => { setTras(null); if (over && over.id !== active.id) onMuta(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))); }}>
    <SortableContext items={ids} strategy={() => null}><div className="grid gap-x-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" style={{ gridAutoRows: PAS }}>{piese.map(p => <Loc key={p.id} {...p}/>)}</div></SortableContext>
    <DragOverlay dropAnimation={null}>{tras && <div className="flex cursor-grabbing items-center gap-2 rounded-2xl border border-indigo-300 bg-white px-4 py-4 text-sm font-semibold text-slate-800 shadow-elevated"><GripVertical size={16} className="text-slate-400"/>{piese.find(p => p.id === tras)?.nume}</div>}</DragOverlay>
  </DndContext>;
}
