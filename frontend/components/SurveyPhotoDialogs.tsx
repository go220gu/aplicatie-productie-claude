"use client";
import {useState,type ReactNode} from 'react';
import {Trash2,X} from 'lucide-react';
import type {PhotoDimension} from '@/lib/surveyJobs';
import type {PhotoSurface} from '@/lib/surveyPhotoSurfaces';
import {valoareScrisa} from '@/lib/surveyRuler';
/** Fereastră lipită de partea de sus: jumătatea de jos a ecranului este acoperită de tastatura telefonului. */
function Fereastra({titlu,onClose,children}:{titlu:string;onClose:()=>void;children:ReactNode}){
  return <div className="fixed inset-0 z-[10100] flex items-start justify-center bg-slate-950/60 p-2 sm:p-6" onPointerDown={e=>{if(e.target===e.currentTarget)e.preventDefault();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}}><section role="dialog" aria-modal="true" aria-label={titlu} className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white text-slate-900 shadow-xl"><header className="flex shrink-0 items-center justify-between border-b border-slate-200 py-1 pl-4 pr-1"><h2 className="text-base font-semibold">{titlu}</h2><button type="button" aria-label="Închide fereastra" className="p-3 text-slate-500" onClick={onClose}><X size={18}/></button></header>{children}</section></div>;
}
export type ValoriCota={value:number;name:string;notes:string};
export function CotaDialog({litera,cota,busy,error,onSave,onDelete,onClose}:{litera:string;cota?:PhotoDimension;busy:boolean;error:string;onSave:(valori:ValoriCota)=>void;onDelete?:()=>void;onClose:()=>void}){
  const [valoare,setValoare]=useState(cota?.value?String(cota.value).replace('.',','):''),[nume,setNume]=useState(cota?.name||''),[observatii,setObservatii]=useState(cota?.notes||''),[gresit,setGresit]=useState('');
  const camp='mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[16px] text-slate-900',obligatoriu=!cota?.quick;
  return <Fereastra titlu={`Cota ${litera}`} onClose={()=>{if(!busy)onClose();}}><form noValidate className="flex min-h-0 flex-col" onSubmit={e=>{
    e.preventDefault();const mm=valoareScrisa(valoare);
    if(mm===null||obligatoriu&&!mm){setGresit('Scrie dimensiunea în milimetri, de exemplu 1250 sau 1250,5.');return;}
    if(obligatoriu&&!nume.trim()){setGresit('Scrie denumirea cotei.');return;}
    setGresit('');onSave({value:mm,name:nume.trim(),notes:observatii.trim()});
  }}>
    <div className="min-h-0 space-y-3 overflow-y-auto p-4 text-sm">
      <label className="block">Dimensiune (mm)<input autoFocus inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={16} disabled={busy} value={valoare} onFocus={e=>e.target.select()} onChange={e=>setValoare(e.target.value)} className={camp+' font-semibold'}/></label>
      <label className="block">Denumire{!obligatoriu&&' · opțional'}<input autoComplete="off" enterKeyHint="done" maxLength={120} disabled={busy} value={nume} onChange={e=>setNume(e.target.value)} className={camp}/></label>
      <label className="block">Observații · opțional<textarea rows={2} maxLength={1000} disabled={busy} value={observatii} onChange={e=>setObservatii(e.target.value)} className={camp}/></label>
      {(gresit||error)&&<p role="alert" className="rounded bg-red-50 p-2 text-red-700">{gresit||error}</p>}
    </div>
    <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 p-3 text-sm font-semibold">{onDelete&&<button type="button" disabled={busy} aria-label="Șterge cota" className="mr-auto flex items-center gap-1 px-2 py-3 text-red-700 disabled:opacity-40" onClick={onDelete}><Trash2 size={16}/>Șterge</button>}<button type="button" disabled={busy} className="rounded-lg border border-slate-300 bg-white px-4 py-3 disabled:opacity-40" onClick={onClose}>Renunță</button><button type="submit" disabled={busy} className="rounded-lg bg-indigo-600 px-5 py-3 text-white disabled:opacity-40">{busy?'Se salvează…':'Salvează'}</button></footer>
  </form></Fereastra>;
}
export function PuncteDialog({cote,suprafete,onCota,onSuprafata,onClose}:{cote:PhotoDimension[];suprafete:PhotoSurface[];onCota:(cota:PhotoDimension)=>void;onSuprafata:(id:string)=>void;onClose:()=>void}){
  const rand=(cheie:string,litera:string,nume:string,culoare:string|undefined,alege:()=>void)=><button type="button" key={cheie} className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-slate-200 px-3 text-left text-sm active:bg-amber-100" onClick={alege}><strong className="w-8 text-indigo-700" style={{color:culoare}}>{litera}</strong><span className="min-w-0 flex-1 truncate">{nume}</span></button>;
  return <Fereastra titlu="Reglează punctele" onClose={onClose}><div className="space-y-2 overflow-y-auto p-3">
    {cote.map(d=>rand(d.id,d.letter,[d.name,d.value?`${String(d.value).replace('.',',')} mm`:'nemăsurată'].filter(Boolean).join(' · '),undefined,()=>onCota(d)))}
    {suprafete.length>0&&<h3 className="pt-2 text-xs font-semibold text-slate-500">Suprafețe</h3>}
    {suprafete.map(s=>rand(s.id,s.label,s.name,s.color,()=>onSuprafata(s.id)))}
  </div></Fereastra>;
}
