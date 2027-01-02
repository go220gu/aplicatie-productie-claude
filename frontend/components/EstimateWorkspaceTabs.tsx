"use client";
import Taburi from '@/components/ui/Taburi';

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
  return <Taburi role="navigation" aria-label="Estimare și materiale" aria-busy={busy}>
    {SECTIONS.map(section => <button
      key={section.id}
      type="button"
      aria-current={active === section.id ? 'page' : undefined}
      disabled={busy}
      onClick={() => void onChange(section.id)}
      className="tab"
    >{section.label}</button>)}
  </Taburi>;
}
