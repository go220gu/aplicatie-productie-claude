"use client";
import { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { moduleActive, zonaActiva } from '@/lib/module';
import { mutaInOrdine, NAV_ITEMS, normalizeCustomization } from '@/lib/uiCustomization';
import { Buton } from '@/components/ui/Baza';

/** Ordinea butoanelor din bara laterală pentru toată firma. Un coleg care își aranjează singur meniul o păstrează pe a lui. */
export default function PasMeniu({ ordine, module, onSchimba, pentruToti, onPentruToti }: { ordine: string[]; module: string[]; onSchimba: (o: string[]) => void; pentruToti?: boolean; onPentruToti?: (v: boolean) => void }) {
  const [tras, setTras] = useState<string | null>(null), active = moduleActive(module), vizibile = ordine.flatMap(id => NAV_ITEMS.filter(n => n.id === id && (!n.zone || zonaActiva(n.zone, active))));
  const pune = (id: string, tinta: string) => onSchimba(mutaInOrdine(ordine, id, tinta)), buton = 'rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-30';
  return <><h1 className="text-xl font-bold">Ordinea din meniu</h1><p className="mb-6 mt-1 text-sm text-slate-500">Trage butoanele în ordinea în care vrei să apară în bara laterală sau folosește săgețile. Fiecare coleg vede numai paginile la care are drept și își poate face propria ordine din Personalizare.</p>
    <ol className="max-w-xl space-y-1.5">{vizibile.map((n, i) => <li key={n.id} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', n.id); e.dataTransfer.effectAllowed = 'move'; setTras(n.id); }} onDragEnd={() => setTras(null)} onDragOver={e => { if (!tras) return; e.preventDefault(); if (tras !== n.id) pune(tras, n.id); }} onDrop={e => { e.preventDefault(); setTras(null); }} className={`flex cursor-grab items-center gap-3 rounded-lg border bg-white px-3 py-2 ${tras === n.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}>
      <GripVertical size={16} className="shrink-0 text-slate-400" aria-hidden="true"/><span className="w-5 text-xs tabular-nums text-slate-500">{i + 1}</span><span className="flex-1 text-sm font-medium">{n.label}</span>
      <button type="button" className={buton} aria-label={`Mută ${n.label} în sus`} disabled={!i} onClick={() => pune(n.id, vizibile[i - 1].id)}><ArrowUp size={15}/></button><button type="button" className={buton} aria-label={`Mută ${n.label} în jos`} disabled={i === vizibile.length - 1} onClick={() => pune(n.id, vizibile[i + 1].id)}><ArrowDown size={15}/></button></li>)}</ol>
    <div className="mt-4 flex flex-wrap items-center gap-4"><Buton mic onClick={() => onSchimba(normalizeCustomization().order)}>Ordinea inițială</Buton>{onPentruToti && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!pentruToti} onChange={e => onPentruToti(e.target.checked)}/>Aplică și colegilor care și-au făcut deja propria ordine</label>}</div></>;
}
