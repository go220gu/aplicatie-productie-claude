import { editableField, type EditableField } from './virtualKeyboard';
/** inputmode affects the software keyboard only; values and hardware keys stay usable. */
export function suppressNativeKeyboard() {
  const original = new Map<EditableField, string>();
  const apply = (element: Element | null) => { if (!editableField(element)) return; if (!original.has(element)) original.set(element, element.inputMode); if (element.inputMode !== 'none') element.inputMode = 'none'; };
  const scan = () => { for (const [field, mode] of original) if (!field.isConnected) { field.inputMode = mode; original.delete(field); } document.querySelectorAll('input,textarea').forEach(apply); };
  const focus = (event: Event) => apply(event.target as Element);
  scan();
  const observer = new MutationObserver(scan); observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['inputmode'] });
  document.addEventListener('pointerdown', focus, true); document.addEventListener('focusin', focus, true);
  try { (navigator as Navigator & { virtualKeyboard?: { hide: () => void } }).virtualKeyboard?.hide(); } catch { /* inputmode remains the compatible mechanism. */ }
  return () => { observer.disconnect(); document.removeEventListener('pointerdown', focus, true); document.removeEventListener('focusin', focus, true); for (const [field, mode] of original) field.inputMode = mode; };
}
