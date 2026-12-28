"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Plus,Ruler} from 'lucide-react';
import {usePermissions} from '@/hooks/usePermissions';
import {surveyJobsRequest} from '@/lib/surveyJobsClient';
import {BUTON,BUTON_PRINCIPAL} from './calendar/stil';
import SurveyJobForm from './SurveyJobForm';
export default function CalendarCreateActions(){const {can,loading}=usePermissions(),[allowed,setAllowed]=useState(false),[open,setOpen]=useState(false);useEffect(()=>{const abort=new AbortController();surveyJobsRequest<{canCreate:boolean}>('/access',undefined,abort.signal).then(r=>{if(!abort.signal.aborted)setAllowed(r.canCreate);}).catch(()=>{});return()=>abort.abort();},[]);return <div className="flex shrink-0 items-center gap-1.5" data-order-create-actions>
  {allowed&&<button type="button" className={BUTON} onClick={()=>setOpen(true)}><Ruler size={14}/>Releveu nou</button>}
  {!loading&&(can('lista_comenzi')==='edit'||can('fise_comanda')==='edit')&&<Link href="/comenzi/noua" prefetch={false} className={BUTON_PRINCIPAL}><Plus size={14}/>Comandă nouă</Link>}
  {open&&<SurveyJobForm onClose={()=>setOpen(false)} onSaved={()=>setOpen(false)}/>}
</div>;}
