"use client";
const STARI = { nepornit: ['Nepornit', 'bg-slate-300'], in_curs: ['În curs', 'bg-amber-400'], terminat: ['Terminat', 'bg-emerald-500'], oprit: ['Oprit', 'bg-red-500'] } as const;
export type StareFlux = keyof typeof STARI;
/** Un pas din flux, cât o etichetă: punctul arată starea, iar apăsarea deschide lista. */
export default function FluxMic({ nume, stare, blocat = false, onSchimba }: { nume: string; stare?: string; blocat?: boolean; onSchimba: (s: StareFlux) => void }) {
  const s = (stare && stare in STARI ? stare : 'nepornit') as StareFlux;
  return <label title={`${nume}: ${STARI[s][0]}`} className={`relative inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-slate-600 focus-within:ring-2 focus-within:ring-indigo-400 ${blocat ? '' : 'cursor-pointer hover:bg-slate-100 hover:text-slate-900'}`}><span className={`h-2.5 w-2.5 rounded-full ${STARI[s][1]}`}/>{nume}
    <select aria-label={`Stare ${nume}`} disabled={blocat} value={s} onChange={e => onSchimba(e.target.value as StareFlux)} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default">{Object.entries(STARI).map(([v, [n]]) => <option key={v} value={v}>{n}</option>)}</select></label>;
}
