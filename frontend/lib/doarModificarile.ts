/** Trimite numai câmpurile schimbate față de ce a fost încărcat, ca doi colegi să nu își anuleze reciproc munca. */
const DATA = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/;
const normal = (v: unknown): unknown => {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'string') return DATA.test(v) ? v.replace(' ', 'T').slice(0, 19) : v;
  if (Array.isArray(v)) return v.map(normal);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, normal(x)]).filter(([, x]) => x !== ''));
  return v;
};
const gol = (v: unknown) => { const n = normal(v); return n === '' || n === 0 || n === false || (Array.isArray(n) && !n.length) || (typeof n === 'object' && !Array.isArray(n) && !Object.keys(n as object).length); };
export function doarModificarile<T extends object>(inainte: unknown, acum: T): Partial<T> {
  if (!inainte || typeof inainte !== 'object') return { ...acum };
  const vechi = inainte as Record<string, unknown>;
  return Object.fromEntries(Object.entries(acum).filter(([k, v]) => v !== undefined && !(gol(v) && gol(vechi[k])) && JSON.stringify(normal(v)) !== JSON.stringify(normal(vechi[k])))) as Partial<T>;
}
