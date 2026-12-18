"use client";
import type { WarehouseCategoryNode } from '@/lib/warehouseOrganization';

export default function WarehouseCategoryTree({ nodes, expanded, selected, disabled, counts, onSelect, allLabel, total, onAll }: {
  nodes: WarehouseCategoryNode[]; expanded: Record<string, boolean>; selected: string | null; disabled: boolean;
  counts: Record<string, number>; onSelect: (node: WarehouseCategoryNode) => void; allLabel: string; total: number; onAll: () => void;
}) {
  const renderNode = (node: WarehouseCategoryNode) => <li key={node.id} className="min-w-0">
    <button type="button" data-category-nav={node.id} title={node.label} aria-expanded={node.children.length ? !!expanded[node.id] : undefined} aria-current={selected === node.id ? 'page' : undefined} disabled={disabled} onClick={() => onSelect(node)} className={`flex w-full min-w-0 items-center gap-1.5 rounded-md border px-2 py-2 text-left text-sm transition disabled:opacity-50 ${selected === node.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50'}`}>
      <span aria-hidden className={`w-3 shrink-0 text-[10px] ${node.children.length ? '' : 'text-slate-400'}`}>{node.children.length ? expanded[node.id] ? '▼' : '▶' : '·'}</span>
      <span data-ui-type="warehouseCategory" className="min-w-0 flex-1 truncate">{node.nume}</span><span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] ${selected === node.id ? 'bg-blue-500' : 'bg-slate-100 text-slate-500'}`}>{counts[node.id] || 0}</span>
    </button>
    {node.children.length > 0 && expanded[node.id] && <ul className="ml-3 space-y-1 border-l-2 border-slate-200 pl-3 pt-1">{node.children.map(renderNode)}</ul>}
  </li>;
  return <nav aria-label="Categorii materiale" className="min-w-0"><button type="button" disabled={disabled} onClick={onAll} className={`mb-2 flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm ${selected === null ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}><span>{allLabel}</span><span className="text-xs">{total}</span></button><ul className="space-y-1">{nodes.map(renderNode)}</ul></nav>;
}
