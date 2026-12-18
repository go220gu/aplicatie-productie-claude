export type EditableField = HTMLInputElement | HTMLTextAreaElement;
const numberBuffers = new WeakMap<HTMLInputElement, string>();
export const KEYBOARD_SIZES = {
  small: { label: 'Mică', width: 22, numberWidth: 32, height: 26, font: 11 },
  medium: { label: 'Medie', width: 28, numberWidth: 40, height: 34, font: 13 },
  large: { label: 'Mare', width: 33, numberWidth: 48, height: 40, font: 15 },
} as const;
export type VirtualKeyboardSize = keyof typeof KEYBOARD_SIZES;
export function virtualBackquote() {
  // This is a shortcut key, not text entry: release field focus so the same
  // configurable dispatcher used by the physical keyboard can handle it.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: '`', code: 'Backquote', bubbles: true, cancelable: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: '`', code: 'Backquote', bubbles: true }));
}
export function editableField(element: Element | null): element is EditableField {
  return (element instanceof HTMLInputElement && !['button','submit','reset','checkbox','radio','range','file','hidden','date','time','color'].includes(element.type) || element instanceof HTMLTextAreaElement) && !element.disabled && !element.readOnly;
}
/** Publishes through native setters, so React controlled fields keep their values. */
export function virtualKey(field: EditableField, key: string) {
  if (!editableField(field) || !field.isConnected) return;
  field.focus({ preventScroll: true });
  if (key === 'Enter') { field.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true })); if (field instanceof HTMLTextAreaElement) virtualKey(field, '\n'); field.dispatchEvent(new KeyboardEvent('keyup', { key, code: key, bubbles: true })); return; }
  const numeric = field instanceof HTMLInputElement && field.type === 'number';
  const prior = numeric ? numberBuffers.get(field) : undefined;
  const value = prior !== undefined && (prior.replace(/\.$/, '') === field.value || prior === '-' && !field.value) ? prior : field.value;
  const start = field.selectionStart ?? value.length, end = field.selectionEnd ?? start;
  const from = key === 'Backspace' && start === end ? Math.max(0, start - 1) : start, insert = key === 'Backspace' ? '' : key;
  let next = value.slice(0, from) + insert + value.slice(end);
  if (field.maxLength >= 0 && next.length > field.maxLength) return;
  // A comma key is a decimal point for native number controls.
  if (numeric) { next = next.replace(',', '.').replace(/^(-?)0+(?=\d)/, '$1'); if (!/^-?\d*\.?\d*$/.test(next)) return; numberBuffers.set(field, next); }
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, numeric ? next.replace(/\.$/, '').replace(/^-$/, '') : next);
  try { field.setSelectionRange(from + insert.length, from + insert.length); } catch { /* Number inputs do not expose a caret API. */ }
  field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true }));
}
