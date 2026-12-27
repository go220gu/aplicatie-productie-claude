export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Ziua mea', path: '/', icon: '📊', zone: '', defaultKey: '1', group: '' },
  { id: 'requests', label: 'Cereri și oferte', path: '/cereri', icon: '📥', zone: 'cereri', defaultKey: '', group: 'Comenzi' },
  { id: 'orders', label: 'Comenzi', path: '/comenzi', icon: '📦', zone: 'lista_comenzi', defaultKey: '3', group: 'Comenzi' },
  { id: 'calendar', label: 'Calendar', path: '/calendar', icon: '📅', zone: 'calendar', defaultKey: '', group: 'Comenzi' },
  { id: 'clients', label: 'Clienți', path: '/clienti', icon: '🏢', zone: 'clienti', defaultKey: '7', group: 'Comenzi' },
  { id: 'operator', label: 'Mod Operator', path: '/operator', icon: '👷', zone: 'mod_operator', defaultKey: '8', group: 'Producție' },
  { id: 'hall', label: 'Mod Hală', path: '/hala', icon: '🏭', zone: 'mod_hala', defaultKey: '', group: 'Producție' },
  { id: 'gantt', label: 'Gantt', path: '/productie', icon: '🏭', zone: 'gantt', defaultKey: '4', group: 'Producție' },
  { id: 'issues', label: 'Probleme și blocaje', path: '/probleme', icon: '⚠️', zone: '', defaultKey: '', group: 'Producție' },
  { id: 'deliveries', label: 'Livrări', path: '/livrari', icon: '🚚', zone: 'livrari', defaultKey: '', group: 'Producție' },
  { id: 'transport', label: 'Programul mașinilor', path: '/transport', icon: '🚚', zone: 'transport', defaultKey: '9', group: 'Producție' },
  { id: 'supplies', label: 'Aprovizionare', path: '/aprovizionare', icon: '📦', zone: 'aprovizionare', defaultKey: '6', group: 'Materiale' },
  { id: 'orderedMaterials', label: 'Materiale comandate', path: '/aprovizionare/materiale-comandate', icon: '📥', zone: 'aprovizionare', defaultKey: '', group: 'Materiale' },
  { id: 'warehouse', label: 'Magazie', path: '/magazie', icon: '🔧', zone: 'magazie', defaultKey: '5', group: 'Materiale' },
  { id: 'standardProducts', label: 'Produse standardizate', path: '/produse-standard', icon: '🧩', zone: 'produse_standard', defaultKey: '', group: 'Instrumente' },
  { id: 'quickQuotes', label: 'Încadrări și cotații rapide', path: '/cotatii-rapide', icon: '✨', zone: 'cotatii_rapide', defaultKey: '', group: 'Instrumente' },
  { id: 'personalTasks', label: 'Sarcinile mele', path: '/personal-tasks', icon: '🗂️', zone: '', defaultKey: '2', group: 'Instrumente' },
  { id: 'pontaj', label: 'Pontaj', path: '/pontaj', icon: '⏱️', zone: 'pontaj', defaultKey: '', group: 'Instrumente' },
] as const;
export const SHORTCUT_ACTIONS = [
  { id: 'back', label: 'Înapoi', defaultKey: 'Escape' },
  { id: 'home', label: 'Pagina de start a utilizatorului', defaultKey: 'Escape Escape' },
  { id: 'search', label: 'Căutare', defaultKey: 'Backquote' },
  { id: 'newTask', label: 'Task personal nou', defaultKey: 'Backquote Q' },
  { id: 'quickTasks', label: 'Vizualizare rapidă taskuri personale', defaultKey: 'Backquote W' },
  { id: 'sidebar', label: 'Arată / ascunde sidebar', defaultKey: 'Shift+Backquote' },
  ...NAV_ITEMS.map((item) => ({ id: `nav:${item.id}`, label: item.label, defaultKey: item.defaultKey })),
];
export type UiCustomization = { shortcuts: Record<string, string>; order: string[]; hidden: string[]; sidebarScale: number };
export function normalizeSidebarScale(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(200, Math.max(75, Math.round(value / 5) * 5)) : 100;
}
export function shortcutLabel(value: string) { return value.replaceAll('Backquote', '`').replaceAll('Escape', 'Esc').split(/\s+/).join(' → '); }
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function normalizeCustomization(value?: unknown): UiCustomization {
  const raw = object(value), keys = object(raw.shortcuts);
  const ids = NAV_ITEMS.map((item) => item.id as string);
  const strings = (v: unknown) => Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && ids.includes(id)) : [];
  const savedOrder = strings(raw.order), order = [...new Set([...savedOrder, ...ids])];
  if (!savedOrder.includes('orderedMaterials')) { order.splice(order.indexOf('orderedMaterials'), 1); order.splice(order.indexOf('supplies') + 1, 0, 'orderedMaterials'); }
  return { shortcuts: Object.fromEntries(SHORTCUT_ACTIONS.map((action) => { const value = keys[action.id]; return [action.id, typeof value === 'string' ? value : action.defaultKey]; })),
    order, hidden: [...new Set(strings(raw.hidden))], sidebarScale: normalizeSidebarScale(raw.sidebarScale) };
}
export function userCustomization(defaults: unknown, userId: string) {
  return normalizeCustomization(object(object(object(defaults).ui_preferences).customization_users)[userId]);
}
export function withUserCustomization(defaults: unknown, userId: string, value: UiCustomization) {
  const root = object(defaults), ui = object(root.ui_preferences);
  return { ...root, ui_preferences: { ...ui, customization_users: { ...object(ui.customization_users), [userId]: normalizeCustomization(value) } } };
}
export function normalizeChord(value: string): string {
  const parts = value.split('+').map((part) => part.trim());
  const raw = parts.pop() || '';
  const aliases: Record<string, string> = { esc: 'Escape', escape: 'Escape', '`': 'Backquote', '~': 'Backquote', backquote: 'Backquote', space: 'Space', ' ': 'Space', enter: 'Enter', tab: 'Tab', backspace: 'Backspace', delete: 'Delete', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight' };
  for (const key of ['Home', 'End', 'Insert', 'PageUp', 'PageDown', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash']) aliases[key.toLowerCase()] = key;
  const key = aliases[raw.toLowerCase()] || (/^[a-z0-9]$/i.test(raw) ? raw.toUpperCase() : /^f([1-9]|1[0-9]|2[0-4])$/i.test(raw) ? raw.toUpperCase() : '');
  const modifiers = parts.map((part) => ({ ctrl: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Meta', win: 'Meta', cmd: 'Meta' })[part.toLowerCase()]);
  if (!key || modifiers.some((mod) => !mod) || new Set(modifiers).size !== modifiers.length) return '';
  return [...['Ctrl', 'Alt', 'Shift', 'Meta'].filter((mod) => modifiers.includes(mod)), key].join('+');
}
export function shortcutSequence(value: string): string[] {
  return value.trim() ? value.trim().split(/\s+/).map(normalizeChord) : [];
}
export function keyboardChord(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>) {
  const physical = ['Backquote', 'Space', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash'];
  const key = physical.includes(event.code) ? event.code : /^(Key[A-Z]|Digit[0-9])$/.test(event.code) ? event.code.replace(/^(Key|Digit)/, '') : event.key === ' ' ? 'Space' : event.key;
  return normalizeChord([...event.ctrlKey ? ['Ctrl'] : [], ...event.altKey ? ['Alt'] : [], ...event.shiftKey ? ['Shift'] : [], ...event.metaKey ? ['Meta'] : [], key].join('+'));
}
export function customizationErrors(value: UiCustomization): string[] {
  const seen = new Map<string, string>(), errors: string[] = [];
  for (const action of SHORTCUT_ACTIONS) {
    const binding = value.shortcuts[action.id] || '', sequence = shortcutSequence(binding);
    if (!binding.trim()) continue;
    if (sequence.length > 2 || sequence.some((key) => !key)) { errors.push(`${action.label}: folosește o combinație sau o secvență de maximum două taste.`); continue; }
    const normalized = sequence.join(' '), other = seen.get(normalized);
    if (other) errors.push(`${action.label} și ${other} folosesc aceeași scurtătură.`);
    seen.set(normalized, action.label);
  }
  return errors;
}
/** A single chord waits only when it is also the prefix of a two-step shortcut. */
export function createShortcutDispatcher(bindings: Record<string, string>, run: (action: string) => void, delay = 350) {
  let first = '', timer: ReturnType<typeof setTimeout> | undefined;
  const entries = Object.entries(bindings).map(([id, value]) => ({ id, keys: shortcutSequence(value) })).filter((item) => item.keys.length && item.keys.every(Boolean));
  const reset = () => { if (timer) clearTimeout(timer); timer = undefined; first = ''; };
  const feed = (chord: string): boolean => {
    if (!chord) return false;
    if (first) {
      const next = entries.find((item) => item.keys.length === 2 && item.keys[0] === first && item.keys[1] === chord);
      reset();
      if (next) { run(next.id); return true; }
    }
    const single = entries.find((item) => item.keys.length === 1 && item.keys[0] === chord);
    if (entries.some((item) => item.keys.length === 2 && item.keys[0] === chord)) {
      first = chord;
      timer = setTimeout(() => { reset(); if (single) run(single.id); }, delay);
      return true;
    }
    if (single) { run(single.id); return true; }
    return false;
  };
  return { feed, reset };
}
