"use client";

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

export const MATERIAL_SECTIONS = ['data', 'formats', 'stock', 'history'] as const;
export type WarehouseMaterialSection = typeof MATERIAL_SECTIONS[number];
export type WarehouseMaterialRequest = { id: string; section: WarehouseMaterialSection } | null;
export function warehouseMaterialSection(value: string | null): WarehouseMaterialSection {
  return MATERIAL_SECTIONS.find(section => section === value) || 'data';
}

// Keep URL parsing inside the caller's Suspense boundary for production prerendering.
export function WarehouseMaterialRouteSelection({ onRequest }: { onRequest: (request: WarehouseMaterialRequest) => void }) {
  const params = useSearchParams();
  const id = params.get('material'), section = params.get('section');
  useEffect(() => { onRequest(id ? { id, section: warehouseMaterialSection(section) } : null); }, [id, section, onRequest]);
  return null;
}

export default function WarehouseMaterialNavigation({ active, onChange, english = false }: {
  active: WarehouseMaterialSection; onChange: (section: WarehouseMaterialSection) => void; english?: boolean;
}) {
  const labels = english ? ['Material details', 'Formats and prices', 'Stock', 'History'] : ['Date material', 'Formate și prețuri', 'Stoc', 'Istoric'];
  return <nav data-tour="warehouse-material-tabs" aria-label={english ? 'Material sections' : 'Secțiunile materialului'} className="mb-3 flex min-w-0 gap-1 overflow-x-auto border-b border-slate-200 py-2">
    {MATERIAL_SECTIONS.map((section, index) => <button key={section} type="button" aria-pressed={active === section} data-material-section={section} onClick={() => onChange(section)} className={`shrink-0 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${active === section ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}>{labels[index]}</button>)}
  </nav>;
}
