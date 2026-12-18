'use client';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { surveysRequest } from '@/lib/surveysClient';
import type { ReportAccess } from '@/lib/operatorReports';

export default function AdminSurveyAccessSettings(){
  const {user}=useAuth();const identity=useRef(user?.id);identity.current=user?.id;
  const [data,setData]=useState<ReportAccess|null>(null),[selected,setSelected]=useState<string[]>([]),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0),[saved,setSaved]=useState(false);
  useEffect(()=>{let disposed=false;const controller=new AbortController();setError('');setData(null);setSelected([]);setSaved(false);setBusy(false);if(user?.id)surveysRequest<ReportAccess>('/access?manage=1',undefined,controller.signal).then(result=>{if(!disposed){setData(result);setSelected(result.userIds||[]);}}).catch(e=>{if(!disposed)setError(e.message);});return()=>{disposed=true;controller.abort();};},[reload,user?.id]);
  const save=async()=>{if(!data)return;const actor=user?.id;setBusy(true);setError('');setSaved(false);try{const result=await surveysRequest<ReportAccess>('/access',{revision:data.revision,userIds:selected});if(identity.current!==actor)return;setData(result);setSelected(result.userIds||[]);setSaved(true);}catch(e){if(identity.current===actor)setError((e as Error).message);}finally{if(identity.current===actor)setBusy(false);}};
  return <section className="max-w-3xl space-y-4 rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Acces la modul Relevee</h2><p className="text-sm text-slate-600">Utilizatorii bifați pot crea relevee noi și consulta arhiva veche. Colegii atribuiți direct sau prin utilaje/departamente își văd automat releveele și pot adăuga fotografii și cote. Administratorii pot consulta toate releveele. Drepturile existente de editare comenzi sau calendar permit și crearea releveelor. Fotografiile sunt protejate pe server.</p><a href="/relevee" className="inline-block text-sm text-indigo-700 underline">Deschide modulul Relevee</a>
    {error&&<p role="alert" className="text-sm text-red-700">{error}<button className="ml-2 underline" onClick={()=>setReload(n=>n+1)}>Reîncarcă</button></p>}
    {!data&&!error?<p>Se încarcă…</p>:data&&!data.canManage?<p>Ai nevoie de drept de administrare pentru a schimba accesul.</p>:data&&<>
      <input type="search" aria-label="Caută utilizator" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Caută utilizator…" className="min-h-10 w-full rounded border px-3"/>
      <fieldset disabled={busy} className="grid max-h-96 grid-cols-1 gap-1 overflow-auto rounded border p-2 sm:grid-cols-2">{data.users?.filter(user=>user.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(user=><label key={user.id} className="flex min-h-11 cursor-pointer items-center gap-2 p-2 text-sm"><input type="checkbox" checked={selected.includes(user.id)} onChange={e=>{setSaved(false);setSelected(old=>e.target.checked?[...old,user.id]:old.filter(id=>id!==user.id));}}/>{user.name}</label>)}</fieldset>
      <button disabled={busy} onClick={()=>void save()} className="rounded bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?'Se salvează…':'Salvează accesul'}</button>{saved&&<p role="status" className="text-sm text-emerald-700">Accesul a fost salvat. Reîncarcă Mod hală pentru a vedea butonul Releveele mele.</p>}
    </>}
  </section>;
}
