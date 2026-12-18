"use client";
import {useState} from 'react';
import {X,Trash2,Calculator,Pencil} from 'lucide-react';
import {surfaceAreaText,surfaceLabelPoint,type PhotoSurface,type SurfaceSource} from '@/lib/surveyPhotoSurfaces';

export function SurfaceMarks({surfaces,width,height,selectedId,onSelect}:{surfaces:PhotoSurface[];width:number;height:number;selectedId?:string;onSelect?:(surface:PhotoSurface)=>void}){
  const size=Math.max(width,height)/42;
  return <>{surfaces.filter(s=>s.polygon.length>=3).map(s=>{const p=surfaceLabelPoint(s.polygon),selected=s.id===selectedId;return <g key={s.id} data-surface={s.id} style={{cursor:onSelect?'pointer':undefined}} onPointerDown={event=>{if(onSelect)event.stopPropagation();}} onClick={event=>{if(onSelect){event.stopPropagation();onSelect(s);}}}>
    <polygon points={s.polygon.map(p=>`${p.x*width},${p.y*height}`).join(' ')} fill={s.color} fillOpacity={selected?.45:.25} stroke={selected?'#fbbf24':s.color} strokeWidth={size*(selected?.18:.09)} strokeLinejoin="round"/>
    <rect x={p.x*width-size*1.1} y={p.y*height-size*.7} width={size*2.2} height={size*1.4} rx={size*.2} fill={selected?'#fef3c7':'white'} fillOpacity={.95} stroke={selected?'#f59e0b':s.color} strokeWidth={size*.08}/>
    <text x={p.x*width} y={p.y*height} textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontSize={size*.8} fontWeight="bold">{s.label}</text><title>{s.name} · {surfaceAreaText(s.area)}</title>
  </g>;})}</>;
}

export function SurfacePanel({surfaces,busy,error,onClose,onFormula,onDelete,onLegend,onEdit}:{surfaces:PhotoSurface[];busy:boolean;error:string;onClose:()=>void;onFormula:(source:SurfaceSource)=>void;onDelete:(id:string)=>void;onLegend:(id:string,show:boolean)=>void;onEdit:(id:string)=>void}){
  const [a,setA]=useState(''),[b,setB]=useState(''),[operation,setOperation]=useState<'subtract'|'add'>('subtract');
  const left=surfaces.find(s=>s.id===a),right=surfaces.find(s=>s.id===b),result=left&&right?(operation==='add'?left.area+right.area:left.area-right.area):null;
  return <section aria-label="Suprafețe și calcule" className="absolute inset-x-3 bottom-20 top-14 z-30 mx-auto max-w-lg overflow-auto rounded-xl border border-slate-500 bg-slate-900 p-3 shadow-2xl">
    <header className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">Suprafețe și calcule</h2><button type="button" aria-label="Închide suprafețele" onClick={onClose} className="p-2"><X size={18}/></button></header>
    {error&&<p role="alert" className="mb-2 rounded bg-red-950 p-2 text-xs text-red-100">{error}</p>}
    <p className="mb-3 text-xs text-slate-300">Aici apar și suprafețele ascunse din legendă. Aria se recalculează când modifici cotele sursă.</p>
    <div className="space-y-2">{surfaces.map(s=><div key={s.id} className="rounded border border-slate-600 p-2 text-xs"><div className="flex items-center gap-2"><span className="font-bold" style={{color:s.color}}>{s.label}</span><span className="min-w-0 flex-1 break-words">{s.name}</span><strong>{surfaceAreaText(s.area)}</strong><button type="button" aria-label={`Reglează conturul ${s.label}`} title="Reglează punctele conturului" disabled={busy||!s.polygon.length} className="p-2 text-amber-300 disabled:opacity-30" onClick={()=>onEdit(s.id)}><Pencil size={16}/></button><button type="button" aria-label={`Șterge suprafața ${s.label}`} disabled={busy} className="p-2 text-red-300" onClick={()=>onDelete(s.id)}><Trash2 size={16}/></button></div><div className="mt-1 flex items-center justify-between gap-2"><label className="flex items-center gap-2"><input type="checkbox" checked={s.showLegend} disabled={busy} onChange={event=>onLegend(s.id,event.target.checked)}/>În legendă</label><span className="text-slate-400">{s.source.kind==='formula'?`${surfaces.find(v=>v.id===s.source.a)?.label||'?'} ${s.source.operation==='add'?'+':'−'} ${surfaces.find(v=>v.id===s.source.b)?.label||'?'}`:'Din două cote · L × l'}</span></div></div>)}</div>
    {!surfaces.length&&<p className="py-4 text-sm text-slate-400">Folosește +S pentru prima suprafață.</p>}
    {surfaces.length>=2&&<form className="mt-4 space-y-3 rounded-lg border border-slate-500 bg-slate-800 p-3" onSubmit={event=>{event.preventDefault();if(a&&b&&a!==b)onFormula({kind:'formula',a,b,operation});}}>
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Calculator size={16}/>Suprafață calculată</h3>
      <p className="text-xs text-slate-300">Exemplu: perete − fereastră. Sursele pot rămâne ascunse și fără contur.</p>
      <div className="flex gap-2">{([0,1] as const).map(index=><div className="flex min-w-0 flex-1 flex-col gap-1" key={index}><label className="text-xs" htmlFor={`surface-source-${index}`}>{index===0?'Prima suprafață':'A doua suprafață'}</label><select id={`surface-source-${index}`} required value={index===0?a:b} onChange={e=>index===0?setA(e.target.value):setB(e.target.value)} className="min-w-0 rounded border border-slate-600 bg-slate-950 p-2 text-sm"><option value="">Alege…</option>{surfaces.filter(s=>s.id!==(index===0?b:a)).map(s=><option key={s.id} value={s.id}>{s.label} · {s.name}</option>)}</select></div>)}</div>
      <select aria-label="Operația între suprafețe" value={operation} onChange={e=>setOperation(e.target.value as 'add'|'subtract')} className="w-full rounded border border-slate-600 bg-slate-950 p-2 text-sm"><option value="subtract">Prima − a doua</option><option value="add">Prima + a doua</option></select>
      {result!==null&&<p className={result<0?'text-xs text-red-300':'text-sm font-bold text-amber-300'}>{result<0?'Rezultatul este negativ. Inversează suprafețele sau verifică sursele.':`Rezultat: ${surfaceAreaText(result)}`}</p>}
      <button type="submit" disabled={busy||!a||!b||a===b||result===null||result<0} className="w-full rounded bg-indigo-600 p-2 text-sm font-semibold disabled:opacity-40">Continuă cu rezultatul</button>
    </form>}
  </section>;
}
