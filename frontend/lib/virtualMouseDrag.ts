export type MousePoint = { x: number; y: number };
export const VIRTUAL_POINTER_ID = 987654;
/** Bridges the application's pointer/mouse sensors and its native HTML5 drag handlers. */
export function beginVirtualMouseDrag(source: Element, start: MousePoint) {
  const native = source.closest<HTMLElement>('[draggable="true"]');
  const data = native ? new DataTransfer() : null;
  let over: Element | null = null, allowed = false, finished = false;
  const restorers: (() => void)[] = [];
  const mouse = (type: string, point: MousePoint, buttons: number) => (source.isConnected ? source : document).dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button: 0, buttons, view: window }));
  const pointer = (type: string, point: MousePoint, buttons: number) => (source.isConnected ? source : document).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, pointerId: VIRTUAL_POINTER_ID, pointerType: 'mouse', isPrimary: true, button: 0, buttons, view: window }));
  const htmlDrag = (type: string, element: Element, point: MousePoint) => !element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: data }));
  if (native) {
    const accepted = native.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y, dataTransfer: data }));
    if (!accepted) return null;
  } else {
    // Synthetic pointer ids are not active OS pointers. Capture remains on the
    // touchpad while application handlers are allowed to capture the virtual id.
    for (let node: Element | null = source; node; node = node.parentElement) for (const name of ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const) {
      const element = node, descriptor = Object.getOwnPropertyDescriptor(element, name), original = element[name];
      Object.defineProperty(element, name, { configurable: true, value: (id: number) => id === VIRTUAL_POINTER_ID ? name === 'hasPointerCapture' : Reflect.apply(original, element, [id]) });
      restorers.push(() => { if (descriptor) Object.defineProperty(element, name, descriptor); else delete (element as unknown as Record<string, unknown>)[name]; });
    }
    pointer('pointerdown', start, 1); mouse('mousedown', start, 1);
  }
  return {
    move(point: MousePoint, target: Element) {
      if (finished) return;
      if (native) { if (over !== target) { if (over) htmlDrag('dragleave', over, point); htmlDrag('dragenter', target, point); over = target; } allowed = htmlDrag('dragover', target, point); }
      else { pointer('pointermove', point, 1); mouse('mousemove', point, 1); }
    },
    end(point: MousePoint, target: Element, cancel = false) {
      if (finished) return; finished = true;
      try {
        if (native) { if (!cancel && allowed) htmlDrag('drop', target, point); else if (over) htmlDrag('dragleave', over, point); htmlDrag('dragend', native, point); }
        else {
          if (cancel) { const escape = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }); escape.preventDefault(); document.dispatchEvent(escape); pointer('pointercancel', point, 0); }
          pointer('pointerup', point, 0); mouse('mouseup', point, 0);
        }
      } finally { for (const restore of restorers.reverse()) restore(); }
    },
  };
}
