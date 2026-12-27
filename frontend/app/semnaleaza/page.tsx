'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { Mic, Camera, ImagePlus, Trash2, Send, ArrowLeft } from 'lucide-react';
import { reportPhoto, reportsRequest } from '@/lib/operatorReportsClient';
import { REPORT_EVENT, REPORT_MAX_PHOTOS, reportText, type ReportWork } from '@/lib/operatorReports';
import { useReportDictation } from '@/hooks/useReportDictation';

export default function ReportPage(){
  const {user,isLoading}=useAuth();
  const [query,setQuery]=useState(''),[works,setWorks]=useState<ReportWork[]>([]),[page,setPage]=useState(1),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(false),[reload,setReload]=useState(0);
  const [work,setWork]=useState<ReportWork|null>(null),[step,setStep]=useState(1),[text,setText]=useState(''),[photos,setPhotos]=useState<{file:File;url:string}[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[preparing,setPreparing]=useState(false),[sent,setSent]=useState(false);
  const mounted=useRef(true),photosRef=useRef(photos),identity=useRef(user?.id); photosRef.current=photos;identity.current=user?.id;
  const requestId=useRef('');
  const dictation=useReportDictation(value=>setText(old=>(old+(old?'\n':'')+value).slice(0,6000)));
  const cancelDictation=dictation.cancel;
  useEffect(()=>{requestId.current='';},[text,work,photos]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;photosRef.current.forEach(photo=>URL.revokeObjectURL(photo.url));};},[]);
  useEffect(()=>{setWork(null);setWorks([]);setPage(1);setHasMore(false);setQuery('');setStep(1);setText('');setPhotos(old=>{old.forEach(photo=>URL.revokeObjectURL(photo.url));return [];});setSent(false);setBusy(false);setPreparing(false);cancelDictation();},[user?.id,cancelDictation]);
  useEffect(()=>{
    if(!user?.id || work)return;
    const controller=new AbortController();let disposed=false;setLoading(true);setError('');
    const timer=setTimeout(()=>{reportsRequest<{works:ReportWork[];hasMore:boolean}>(`/works?q=${encodeURIComponent(query)}&page=${page}`,undefined,controller.signal).then(result=>{if(disposed)return;setWorks(old=>page===1?result.works:[...old,...result.works.filter(item=>!old.some(existing=>existing.target===item.target))]);setHasMore(result.hasMore);}).catch(e=>{if(!disposed)setError(e.message);}).finally(()=>{if(!disposed)setLoading(false);});},250);
    return()=>{disposed=true;clearTimeout(timer);controller.abort();};
  },[query,page,user?.id,work,reload]);
  const addPhotos=async(files:FileList|null)=>{
    if(!files)return;setError('');const actor=user?.id;setPreparing(true);
    const added:{file:File;url:string}[]=[];
    try{
      if(files.length+photos.length>REPORT_MAX_PHOTOS)throw new Error('Poți atașa maximum 6 fotografii.');
      for(const file of Array.from(files)){const compressed=await reportPhoto(file);added.push({file:compressed,url:URL.createObjectURL(compressed)});}
      if(!mounted.current || identity.current!==actor){added.forEach(photo=>URL.revokeObjectURL(photo.url));return;}
      setPhotos(old=>[...old,...added]);
    }catch(e){added.forEach(photo=>URL.revokeObjectURL(photo.url));if(mounted.current && identity.current===actor)setError((e as Error).message);}
    finally{if(mounted.current && identity.current===actor)setPreparing(false);}
  };
  const submit=async()=>{
    if(!work || busy || preparing || dictation.listening)return;
    const actor=user?.id;
    try{
      const body=reportText(text);setError('');setBusy(true);
      if(!requestId.current)requestId.current=crypto.randomUUID().replaceAll('-','').slice(0,15);
      const form=new FormData();form.set('target',work.target);form.set('text',body);form.set('requestId',requestId.current);photos.forEach(photo=>form.append('images',photo.file));
      await reportsRequest('',form);
      if(!mounted.current || identity.current!==actor)return;
      setSent(true);window.dispatchEvent(new Event(REPORT_EVENT));
      setPhotos(old=>{old.forEach(photo=>URL.revokeObjectURL(photo.url));return [];});setText('');
    }catch(e){if(mounted.current && identity.current===actor)setError((e as Error).message);}
    finally{if(mounted.current && identity.current===actor)setBusy(false);}
  };
  const button='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50';
  return <main className="mx-auto min-h-dvh max-w-xl bg-slate-50 p-4 pb-28">
    <header className="mb-5 flex items-center justify-between gap-3"><h1 className="text-xl font-bold text-red-700">Semnalează / mențiune</h1><Link href="/hala" className={button}><ArrowLeft size={16}/> Înapoi</Link></header>
    {isLoading?<p>Se verifică sesiunea…</p>:!user?<p>Autentifică-te pentru a trimite o semnalare. <Link className="underline" href="/login?returnUrl=/semnaleaza">Autentificare</Link></p>:sent?<section className="space-y-4 rounded-xl border border-emerald-300 bg-white p-5"><h2 className="font-bold text-emerald-700">Semnalarea a fost trimisă.</h2><p className="text-sm">Persoanele desemnate o pot verifica din calendar.</p><button className={button} onClick={()=>{setSent(false);setWork(null);setStep(1);}}>Trimite altă semnalare</button><Link className={button} href="/calendar">Calendar</Link></section>:<>
    <p className="mb-3 text-sm text-slate-500">{step} / 3 · {step===1?'Alege lucrarea':step===2?'Fotografii (opțional)':'Scrie sau dictează'}</p>
    {error && <div role="alert" className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}<button className="ml-2 underline" onClick={()=>setReload(n=>n+1)}>Reîncearcă</button></div>}
    {work && <section className="mb-4 rounded-lg border bg-white p-3 text-sm"><b>{work.number?`#${work.number} · `:''}{work.client}</b><p>{work.title}</p><p className="mt-1 text-xs text-indigo-700">{work.departments.join(' · ') || 'Inclus direct în comandă'}</p></section>}
    {step===1 && <section className="space-y-3"><input autoFocus aria-label="Caută în lucrările mele" type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Caută număr, client sau titlu…" className="min-h-12 w-full rounded-lg border bg-white px-3"/>
      <div className="space-y-2">{works.map(item=><button key={item.target} onClick={()=>{setWork(item);setStep(2);setError('');}} className="w-full rounded-lg border bg-white p-4 text-left"><b className="text-sm">{item.number?`#${item.number} · `:''}{item.client}</b><p>{item.title}</p><small className="text-indigo-700">{item.departments.join(' · ')}</small></button>)}</div>
      {loading?<p>Se încarcă lucrările…</p>:!works.length?<p className="text-sm text-slate-600">Nu am găsit lucrări în care ești inclus. Verifică atribuirea utilizatorului la departamente sau la comandă.</p>:null}
      {!loading&&hasMore&&<button className={button} onClick={()=>setPage(n=>n+1)}>Mai multe lucrări</button>}
    </section>}
    {step===2 && <section className="space-y-4"><p className="text-sm">Vrei să adaugi una sau mai multe fotografii?</p><fieldset disabled={preparing||busy} className="flex flex-wrap gap-2">
      <label className={button}><Camera size={18}/> Fă o poză<input className="sr-only" type="file" accept="image/*" capture="environment" onChange={e=>{void addPhotos(e.target.files);e.target.value='';}}/></label>
      <label className={button}><ImagePlus size={18}/> Galerie / fișiere<input className="sr-only" type="file" accept="image/*" multiple onChange={e=>{void addPhotos(e.target.files);e.target.value='';}}/></label>
    </fieldset><div className="grid grid-cols-3 gap-2">{photos.map((photo,index)=><div key={photo.url} className="relative"><Image unoptimized width={160} height={160} src={photo.url} alt={`Fotografie ${index+1}`} className="aspect-square w-full rounded object-cover"/><button disabled={preparing} aria-label={`Șterge fotografia ${index+1}`} className="absolute right-1 top-1 rounded bg-white p-2 text-red-700" onClick={()=>{URL.revokeObjectURL(photo.url);setPhotos(old=>old.filter(item=>item!==photo));}}><Trash2 size={16}/></button></div>)}</div>
    {preparing&&<p role="status">Se pregătesc fotografiile…</p>}<div className="flex justify-between gap-2"><button className={button} disabled={preparing} onClick={()=>{setStep(1);setWork(null);}}>Schimbă lucrarea</button><button className={button+' bg-red-600 text-white'} disabled={preparing} onClick={()=>setStep(3)}>{photos.length?'Continuă':'Continuă fără poze'}</button></div></section>}
    {step===3 && <section className="space-y-3"><fieldset disabled={busy} className="space-y-3"><label className="block text-sm font-semibold" htmlFor="report-text">Ce vrei să semnalezi?</label><textarea id="report-text" rows={7} maxLength={6000} value={text} onChange={e=>setText(e.target.value)} className="w-full rounded-lg border bg-white p-3" placeholder="Descrie problema sau mențiunea…"/>
      <button type="button" className={button+(dictation.listening?' border-red-500 bg-red-50 text-red-700':' bg-white')} onClick={dictation.toggle}><Mic size={18}/>{dictation.listening?'Oprește dictarea':'Dictează în română'}</button>
      {dictation.interim&&<p className="text-sm text-slate-500">{dictation.interim}</p>}{dictation.error&&<p role="status" className="text-sm text-amber-800">{dictation.error}</p>}
      <p className="text-xs text-slate-500">{photos.length} fotografii · {text.length}/6000 caractere. Trimiterea nu blochează automat lucrarea.</p>
      <div className="flex justify-between gap-2"><button className={button} onClick={()=>{dictation.stop();setStep(2);}}>Fotografii</button><button disabled={busy||preparing||dictation.listening||!text.trim()} onClick={()=>void submit()} className={button+' border-red-600 bg-red-600 text-white'}><Send size={17}/>{busy?'Se trimite…':'Trimite'}</button></div>
    </fieldset></section>}
    </>}
  </main>;
}
