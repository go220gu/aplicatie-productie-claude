/** Toate butoanele din bara calendarului au aceeași înălțime, același colț și aceeași culoare; ce este ales este negru. */
const baza = 'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors disabled:opacity-50';
export const BUTON = `${baza} rounded border border-slate-300 bg-white px-3 text-slate-900 hover:bg-slate-50`;
export const BUTON_ICON = `${baza} w-9 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900`;
export const BUTON_PRINCIPAL = `${baza} rounded border border-indigo-600 bg-indigo-600 px-3 text-white hover:bg-indigo-700`;
/** Grup de butoane lipite: conturul îl dă grupul. */
export const GRUP = 'inline-flex h-9 shrink-0 items-stretch overflow-hidden rounded border border-slate-300 bg-white divide-x divide-slate-300';
export const IN_GRUP = 'inline-flex items-center justify-center gap-1 !rounded-none px-3 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50';
export const IN_GRUP_ALES = 'inline-flex items-center justify-center gap-1 !rounded-none bg-slate-900 px-3 text-sm font-medium text-white';
/** Butoanele mici de lângă legendă și departamente. */
export const MIC = 'inline-flex h-7 shrink-0 items-center gap-1.5 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50';
export const MIC_ICON = 'inline-grid h-7 w-7 shrink-0 place-items-center rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50';
