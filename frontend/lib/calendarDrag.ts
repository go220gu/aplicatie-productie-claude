import type { Collision, DroppableContainer } from '@dnd-kit/core';

/** În sertarul unui departament lucrarea se poate lăsa oriunde pe coloana unei zile, inclusiv peste antet; departamentele acoperite de sertar nu primesc nimic. */
export function tintaSubSertar(sertar: HTMLElement, mouse: { x: number; y: number }, containere: DroppableContainer[]): Collision[] {
  const zile = containere.filter(c => c.data.current?.machineCalendarDrop && !!c.node.current && sertar.contains(c.node.current)).map(c => ({ c, r: (c.node.current!.closest('[data-machine-drawer-day]') || c.node.current!).getBoundingClientRect() }));
  const ales = zile.find(z => mouse.x >= z.r.left && mouse.x < z.r.right) || (zile.length === 1 ? zile[0] : undefined);
  return ales ? [{ id: ales.c.id, data: { droppableContainer: ales.c, value: 1 } }] : [];
}
