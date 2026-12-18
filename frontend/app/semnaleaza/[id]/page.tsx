'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { reportsRequest } from '@/lib/operatorReportsClient';
import type { OperatorReport } from '@/lib/operatorReports';
import OperatorReportImages from '@/components/OperatorReportImages';

export default function ReportReceiptPage(){
  const {id}=useParams<{id:string}>(),{user,isLoading}=useAuth();
  const [snapshot,setSnapshot]=useState<{actor:string;report:OperatorReport}|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  useEffect(()=>{
    let disposed=false;const controller=new AbortController();
    if(!user?.id)return;
    reportsRequest<OperatorReport>(`/${encodeURIComponent(id)}`,undefined,controller.signal).then(result=>{if(!disposed){setSnapshot({actor:user.id,report:result});setError('');}}).catch(e=>{if(!disposed)setError(e.message);});
    return()=>{disposed=true;controller.abort();};
  },[id,user?.id,reload]);
  const report=snapshot?.actor===user?.id && snapshot?.report.id===id?snapshot.report:null;
  return <ReportReceipt key={`${user?.id}:${id}`} id={id} userId={user?.id} loading={isLoading} report={report} error={error} reload={()=>setReload(n=>n+1)}/>;
}

function ReportReceipt({id,userId,loading,report,error,reload}:{id:string;userId?:string;loading:boolean;report:OperatorReport|null;error:string;reload:()=>void}){
  const button='inline-block rounded-lg border bg-white px-4 py-2 text-sm font-semibold';
  return <main className="mx-auto min-h-dvh max-w-2xl space-y-4 bg-slate-50 p-4 pb-28">
    <header className="flex items-center justify-between gap-2"><h1 className="text-xl font-bold">Mențiunea ta</h1><Link className={button} href="/hala">Înapoi</Link></header>
    {loading?<p>Se verifică sesiunea…</p>:!userId?<Link className={button} href={`/login?returnUrl=${encodeURIComponent(`/semnaleaza/${id}`)}`}>Autentificare</Link>:error?<div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}<button className="ml-2 underline" onClick={reload}>Reîncearcă</button></div>:!report?<p>Se încarcă mențiunea…</p>:<article className="space-y-4 rounded-xl border bg-white p-4">
      <div className={`rounded-lg border p-3 font-semibold ${report.status==='resolved'?'border-emerald-300 bg-emerald-50 text-emerald-800':report.status==='not_needed'?'border-slate-300 bg-slate-50 text-slate-700':'border-amber-300 bg-amber-50 text-amber-800'}`}>
        {report.status==='resolved'?'Mențiunea a fost rezolvată':report.status==='not_needed'?'Marcată „Nu este necesară”':'Mențiunea așteaptă verificarea'}
        {report.data.reviewedAt&&<p className="mt-1 text-xs font-normal">{report.data.reviewerName} · {new Date(report.data.reviewedAt).toLocaleString('ro-RO')}</p>}
      </div>
      <div><h2 className="font-bold">{report.data.work.number?`#${report.data.work.number} · `:''}{report.data.work.client}</h2><p>{report.data.work.title}</p><p className="text-sm text-indigo-700">{report.data.work.departments.join(' · ')}</p><p className="mt-1 text-xs text-slate-500">Trimisă de {report.data.author} · {new Date(report.submitted).toLocaleString('ro-RO')}</p></div>
      <p className="whitespace-pre-wrap break-words text-sm">{report.data.text}</p>
      <OperatorReportImages key={report.id} report={report}/>
    </article>}
    <Link href="/semnaleaza" className={button}>Trimite altă mențiune</Link>
  </main>;
}
