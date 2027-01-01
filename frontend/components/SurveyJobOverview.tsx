"use client";
import PreviewImage from 'next/image';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Camera,Download,ImagePlus,Images,FileText,Pencil,X,CalendarDays,Users} from 'lucide-react';
import {surveyJobAsset} from '@/lib/surveyJobsClient';
import {surveyDeadline,type SurveyJob,type SurveyJobPhoto} from '@/lib/surveyJobs';
import SurveyAddress from './SurveyAddress';
import {SurveyPhotoThumbnail} from './SurveyPhotoMode';

type Reference={id:string;name:string;file:string};
function SurveyReference({job,reference}:{job:string;reference:Reference}){
  const [url,setUrl]=useState(''),[error,setError]=useState('');
  useEffect(()=>{const abort=new AbortController();let source='';surveyJobAsset(job,`reference/${reference.id}`,abort.signal).then(result=>{source=result;if(!abort.signal.aborted)setUrl(result);else URL.revokeObjectURL(result);}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>{abort.abort();if(source)URL.revokeObjectURL(source);};},[job,reference.id]);
  return <a href={url||undefined} target="_blank" rel="noopener noreferrer" title={reference.name} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-indigo-700 transition-colors hover:border-indigo-300">
    {url&&!/\.pdf$/i.test(reference.file)?<PreviewImage unoptimized width={1024} height={768} src={url} alt={reference.name} className="mb-2 h-24 w-full object-contain"/>:<FileText size={28} className="mx-auto my-6 text-slate-400"/>}
    <span className="line-clamp-2 break-all">{error||reference.name}</span>
  </a>;
}

type Props={job:SurveyJob;photos:SurveyJobPhoto[];references:Reference[];busy:boolean;photosReady:boolean;notice:string;canEdit:boolean;onEdit:()=>void;onCamera:()=>void;onGallery:()=>void;onExport:()=>void;onOpen:(photo:SurveyJobPhoto)=>void;onRemove:(photo:SurveyJobPhoto)=>void};
export default function SurveyJobOverview({job,photos,references,busy,photosReady,notice,canEdit,onEdit,onCamera,onGallery,onExport,onOpen,onRemove}:Props){
  const count=photos.reduce((total,photo)=>total+(photo.data.dimensions?.length||0),0);
  const action='inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-40 lg:min-h-10';
  return <div data-survey-overview className="grid min-w-0 items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
    <aside data-tour="info" data-survey-summary className="min-w-0 space-y-4 lg:sticky lg:top-4">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileText size={16} className="text-indigo-500"/>Detalii releveu</h2>{canEdit&&<button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-40" data-tour="edit" onClick={onEdit}><Pencil size={13}/>Editează</button>}</div>
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm text-slate-700"><CalendarDays size={15} className="shrink-0 text-slate-400"/><span><strong>Deadline:</strong> {surveyDeadline(job)}</span></p><span className="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{job.priority}</span></div>
          <div className="space-y-1.5 border-t border-slate-100 pt-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Agent</p><p className="break-words text-sm text-slate-700">{job.agentName||'—'}</p></div>
          {(job.machines.length>0||job.people.length>0)&&<div className="space-y-2"><h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><Users size={13}/>Departamente și persoane</h3><div className="flex flex-wrap gap-1.5">{job.machines.map(name=><span key={'machine-'+name} className="max-w-full break-words rounded border border-indigo-100 bg-indigo-50 px-2 py-1 text-xs text-indigo-700">{name}</span>)}{job.people.map(name=><span key={'person-'+name} className="max-w-full break-words rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600">{name}</span>)}</div></div>}
          {job.montaj&&<Link className="block break-words rounded-lg border border-indigo-100 bg-indigo-50 p-2 text-xs font-medium text-indigo-700 hover:underline" href={`/montaje?id=${job.montaj}`}>↑ Montajul legat</Link>}
          {job.parentOrder&&<Link data-tour="parent" className="block break-words rounded-lg border border-indigo-100 bg-indigo-50 p-2 text-xs font-medium text-indigo-700 hover:underline" href={`/comenzi/${job.parentOrder}`}>↑ Comanda mamă: {job.parentTitle||job.parentOrder}</Link>}
          <div className="space-y-1.5 border-t border-slate-100 pt-3"><h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Observații</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{job.details||'Fără observații suplimentare.'}</p></div>
          <SurveyAddress address={job.address||''}/>
        </div>
      </section>
      {references.length>0&&<section data-tour="refs" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><Images size={16} className="text-indigo-500"/>Referințe vizuale <span className="ml-auto text-xs font-normal text-slate-400">{references.length}</span></h2><div className="grid grid-cols-2 gap-2">{references.map(reference=><SurveyReference key={reference.id} job={job.id} reference={reference}/>)}</div></section>}
    </aside>
    <section data-survey-gallery className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="space-y-3 border-b border-slate-100 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="flex items-center gap-2 text-base font-semibold text-slate-800"><Images size={18} className="text-indigo-500"/>Fotografii și măsurători</h2><p className="mt-1 text-xs text-slate-500">{photos.length} fotografii · {count} cote · apasă o fotografie pentru vizualizare și editare</p></div><span role="status" className="text-xs text-emerald-700">{busy?'Se procesează…':notice}</span></div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"><button type="button" disabled={busy||!photosReady} className={action+' border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'} data-tour="camera" onClick={onCamera}><Camera size={19}/>Mod photo</button><button type="button" disabled={busy||!photosReady||!photos.length} className={action+' border-slate-200 bg-white text-slate-700 hover:bg-slate-50 sm:order-last sm:ml-auto'} data-tour="pdf" onClick={onExport}><Download size={18}/>Export PDF</button><button type="button" disabled={busy||!photosReady} className={action+' col-span-2 border-slate-200 bg-slate-50 text-indigo-700 hover:bg-indigo-50'} data-tour="gallery" onClick={onGallery}><ImagePlus size={18}/>Încarcă fotografie din galerie</button></div>
      </div>
      {!photosReady?<p role="status" className="p-8 text-center text-sm text-slate-500">Se încarcă fotografiile…</p>:photos.length?<div data-tour="photos" data-survey-photo-grid className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">{photos.map((photo,index)=><article key={photo.id} className="group relative min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-2 transition-shadow hover:border-indigo-200 hover:shadow-md"><SurveyPhotoThumbnail job={job.id} photo={photo} onOpen={()=>onOpen(photo)}/><button type="button" disabled={busy} aria-label={`Șterge fotografia ${index+1}`} className="absolute right-3 top-3 rounded-md border border-slate-200 bg-white/95 p-1.5 text-red-600 shadow-sm hover:bg-red-50 disabled:opacity-40" onClick={()=>onRemove(photo)}><X size={15}/></button><div className="flex items-start justify-between gap-2 px-0.5 pb-0.5 pt-2"><p className="min-w-0 break-words text-xs font-medium text-slate-700">{photo.data.title||`Foto ${index+1}`}</p><span className="shrink-0 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-600">{photo.data.dimensions?.length||0} cote</span></div></article>)}</div>:<div className="flex min-h-52 flex-col items-center justify-center gap-2 p-6 text-center text-slate-400"><Camera size={32}/><p className="text-sm font-medium text-slate-600">Nicio fotografie încă</p><p className="text-xs">Folosește Mod photo sau încarcă o fotografie din galerie.</p></div>}
    </section>
  </div>;
}
