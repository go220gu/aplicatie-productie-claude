"use client";

export type EstimateWorkspaceView = 'item' | 'oferta' | 'aprovizionare';

const SECTIONS: { id: EstimateWorkspaceView; label: string }[] = [
  { id: 'item', label: 'Consumuri' },
  { id: 'oferta', label: 'Prețuri și ofertă' },
  { id: 'aprovizionare', label: 'Aprovizionare' },
];

export default function EstimateWorkspaceTabs({ active, onChange, busy }: {
  active: EstimateWorkspaceView;
  onChange: (view: EstimateWorkspaceView) => Promise<void>;
  busy: boolean;
}) {
  return <nav aria-label="Estimare și materiale" aria-busy={busy} className="flex min-w-0 gap-1 overflow-x-auto py-2">
    {SECTIONS.map(section => <button
      key={section.id}
      type="button"
      aria-current={active === section.id ? 'page' : undefined}
      disabled={busy}
      onClick={() => void onChange(section.id)}
      className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm disabled:opacity-60 ${active === section.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}
    >{section.label}</button>)}
  </nav>;
}
