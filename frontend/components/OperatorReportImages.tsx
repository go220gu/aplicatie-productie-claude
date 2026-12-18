'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import pb from '@/lib/pocketbase';
import type { OperatorReport } from '@/lib/operatorReports';

export default function OperatorReportImages({report}:{report:OperatorReport}){
  const [images,setImages]=useState<string[]>([]),[error,setError]=useState(''),[reload,setReload]=useState(0);
  useEffect(()=>{
    let disposed=false;const urls:string[]=[];const controller=new AbortController(),actor=pb.authStore.record?.id;
    void Promise.all(report.images.map(async filename=>{
      const response=await fetch(`/api/operator-reports/${report.id}/image?file=${encodeURIComponent(filename)}`,{headers:{Authorization:`Bearer ${pb.authStore.token}`},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),cache:'no-store'});
      if(!response.ok)throw new Error('Unele fotografii nu au putut fi încărcate.');
      const blob=await response.blob();if(disposed||pb.authStore.record?.id!==actor)return;
      const url=URL.createObjectURL(blob);urls.push(url);setImages(old=>[...old,url]);
    })).catch(e=>{if(!disposed)setError(e.message);});
    return()=>{disposed=true;controller.abort();urls.forEach(url=>URL.revokeObjectURL(url));};
  },[report.id,report.images,reload]);
  return <div>{error&&<p role="alert" className="text-sm text-red-700">{error}<button className="ml-2 underline" onClick={()=>{setImages([]);setError('');setReload(n=>n+1);}}>Reîncearcă</button></p>}<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{images.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer" title="Deschide fotografia"><Image unoptimized width={800} height={600} className="max-h-96 w-full rounded border object-contain" src={url} alt={`Fotografie ${i+1}`}/></a>)}</div></div>;
}
