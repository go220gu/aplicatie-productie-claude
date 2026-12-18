"use client";
import {useState} from 'react';
import {Trash2,LoaderCircle} from 'lucide-react';
import {deleteSurveyJob} from '@/lib/surveyJobsClient';
export default function SurveyJobDeleteButton({id,title='',className='',size=14,onDeleted,disabled=false}:{id:string;title?:string;className?:string;size?:number;onDeleted?:()=>void;disabled?:boolean}){
  const [busy,setBusy]=useState(false);
  return <button type="button" disabled={busy||disabled} aria-label="Șterge releveul" title="Șterge releveul, fotografiile și programările lui" className={`text-red-500 hover:bg-red-50 disabled:opacity-40 ${className}`} onPointerDown={event=>event.stopPropagation()} onMouseDown={event=>event.stopPropagation()} onClick={async event=>{event.preventDefault();event.stopPropagation();if(busy||!confirm(`Ștergi releveul${title?` „${title}”`:''}? Se șterg fotografiile, cotele, referințele și programările lui. Comanda mamă rămâne păstrată.`))return;setBusy(true);try{await deleteSurveyJob(id);onDeleted?.();}catch(e){alert((e as Error).message);}finally{setBusy(false);}}}>{busy?<LoaderCircle size={size} className="animate-spin"/>:<Trash2 size={size}/>}</button>;
}
