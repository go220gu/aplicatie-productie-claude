"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Plus,Ruler} from 'lucide-react';
import {usePermissions} from '@/hooks/usePermissions';
import {surveyJobsRequest} from '@/lib/surveyJobsClient';
import SurveyJobForm from './SurveyJobForm';
export default function CalendarCreateActions(){const {can,loading}=usePermissions(),[allowed,setAllowed]=useState(false),[open,setOpen]=useState(false);useEffect(()=>{const abort=new AbortController();surveyJobsRequest<{canCreate:boolean}>('/access',undefined,abort.signal).then(r=>{if(!abort.signal.aborted)setAllowed(r.canCreate);}).catch(()=>{});return()=>abort.abort();},[]);return <div className="flex shrink-0 items-center gap-1.5" data-order-create-actions>
  {!loading&&(can('lista_comenzi')==='edit'||can('fise_comanda')==='edit')&&<Link href="/comenzi/noua" prefetch={false} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"><Plus size={14}/>Comandă Nouă</Link>}
  {allowed&&<button type="button" className="flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100" onClick={()=>setOpen(true)}><Ruler size={14}/>Releveu nou</button>}
  {open&&<SurveyJobForm onClose={()=>setOpen(false)} onSaved={()=>setOpen(false)}/>}
</div>;}
