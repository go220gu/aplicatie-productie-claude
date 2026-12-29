"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';
import { useSyncExternalStore } from 'react';
import { ExternalLink } from 'lucide-react';
import { explorerUri, openInExplorer } from '@/lib/explorerOpener';
const subscribe = () => () => {};
const windows = () => /Win/i.test(navigator.platform || navigator.userAgent);

function OpenExplorerButtonContent({ value, label = 'Deschide în Explorer' }: { value: string; label?: string }) {
  const supported = useSyncExternalStore(subscribe, windows, () => false);
  const valid = !!explorerUri(value);
  return <button type="button" disabled={!supported || !valid} aria-label={label}
    title={!supported ? 'Explorer se deschide numai pe calculatoarele cu Windows.' : !valid ? 'Completează o cale Windows sau de rețea.' : `${label}. Pe alte calculatoare decât serverul, instalează întâi programul din Resurse downloadabile.`}
    onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); openInExplorer(value); }}
    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"><ExternalLink size={14} /> Explorer</button>;
}

export default function OpenExplorerButton(props: ComponentProps<typeof OpenExplorerButtonContent>) {
  return <FeatureGate id="explorerIntegration"><OpenExplorerButtonContent {...props} /></FeatureGate>;
}
