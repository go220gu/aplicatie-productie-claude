"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {surveyJobsRequest} from '@/lib/surveyJobsClient';
import type {SurveyJob} from '@/lib/surveyJobs';
export function OrderSurveyLink({order}:{order:string}){const [jobs,setJobs]=useState<SurveyJob[]>([]),[error,setError]=useState('');useEffect(()=>{const abort=new AbortController();surveyJobsRequest<{items:SurveyJob[]}>(`?parent=${order}`,undefined,abort.signal).then(r=>{if(!abort.signal.aborted)setJobs(r.items);}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>abort.abort();},[order]);return jobs.length?<div className="flex flex-wrap gap-2 rounded border border-cyan-200 bg-cyan-50 p-2"><span className="self-center text-xs font-semibold text-cyan-800">Relevee asociate</span>{jobs.map(job=><Link key={job.id} href={`/relevee?id=${job.id}`} className="rounded border bg-white px-2 py-1 text-xs text-cyan-800">↓ {job.title}</Link>)}</div>:error?<p className="text-xs text-slate-500" title={error}>Releveele asociate nu au putut fi verificate.</p>:null;}
