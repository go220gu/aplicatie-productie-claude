"use client";
import { useLayoutEffect, useRef } from 'react';
import useWarehouseInlineSave, { type WarehouseDraftRegistry } from '@/hooks/useWarehouseInlineSave';

export default function WarehouseStockEditor({ stock, label, editorKey, readOnly, onSave, register, onChangeAction }: {
  stock: number; label: string; editorKey: string; readOnly: boolean;
  onSave: (value: string, expected: number) => Promise<boolean>; register: WarehouseDraftRegistry; onChangeAction: () => void;
}) {
  const baseline = useRef(stock);
  const editor = useWarehouseInlineSave(editorKey, String(stock), value => onSave(value, baseline.current), register, value => value.trim() && Number.isFinite(Number(value.replace(',', '.'))) ? Number(value.replace(',', '.')) : value);
  useLayoutEffect(() => { const parsed = Number(editor.baseline); if (Number.isFinite(parsed)) baseline.current = parsed; }, [editor.baseline]);
  if (readOnly) return <span data-ui-type="warehouseStock" className="font-semibold tabular-nums text-slate-800">{stock.toLocaleString('ro-RO', { maximumFractionDigits: 6 })}</span>;
  return <span className="inline-flex items-center gap-1"><input aria-label={label} data-ui-type="warehouseStock" type="number" min="0" step="any" value={editor.value} disabled={editor.saving} title="Enter ou ieșirea din câmp salvează ajustarea și istoricul" className="w-16 rounded border border-blue-200 bg-white px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-blue-800 disabled:opacity-60" onChange={event => { onChangeAction(); editor.change(event.target.value); }} onBlur={() => void editor.commit()} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); void editor.commit(); } }} />{editor.saving ? <span role="status" className="text-[10px] text-slate-400">…</span> : editor.error ? <button type="button" aria-label={`Reîncearcă ${label}`} title="Salvarea nu a reușit. Reîncearcă." onClick={() => void editor.commit()} className="text-xs font-bold text-red-700">↻</button> : editor.dirty ? <span className="text-[10px] text-amber-700" title="Nesalvat">●</span> : null}</span>;
}
