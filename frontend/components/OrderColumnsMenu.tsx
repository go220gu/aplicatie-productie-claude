"use client";
import {useEffect,useRef} from 'react';
import {Columns3} from 'lucide-react';
export default function OrderColumnsMenu({columns,hidden,onToggle,onRestore}:{columns:{id:string;label:string}[];hidden:string[];onToggle:(id:string)=>void;onRestore:()=>void}){
  const root=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{const close=(event:PointerEvent)=>{if(root.current&&!root.current.contains(event.target as Node))root.current.open=false;};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  return <details ref={root} className="relative"><summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg border bg-white px-2 py-1.5 text-xs font-semibold text-slate-600"><Columns3 size={14}/>Coloane{hidden.length>0&&<span className="rounded bg-indigo-50 px-1 text-indigo-600">{hidden.length} ascunse</span>}</summary><div className="absolute right-0 z-40 mt-1 w-64 max-w-[90vw] rounded-xl border bg-white p-3 text-xs shadow-xl"><p className="mb-2 font-semibold text-slate-700">Coloane vizibile · setare personală</p><div className="grid max-h-72 gap-1 overflow-auto">{columns.map(column=><label key={column.id} className="flex cursor-pointer items-center gap-2 rounded p-1.5 hover:bg-slate-50"><input type="checkbox" checked={!hidden.includes(column.id)} onChange={()=>onToggle(column.id)}/>{column.label}</label>)}</div><button type="button" className="mt-2 w-full rounded border px-2 py-2 font-semibold text-indigo-700" onClick={onRestore}>Arată toate coloanele</button></div></details>;
}
