"use client";
import {Suspense} from 'react';
import {useSearchParams} from 'next/navigation';
import {useAuth} from '@/context/AuthProvider';
import SurveyJobsWorkspace from '@/components/SurveyJobsWorkspace';
function Workspace(){const params=useSearchParams(),{user,isLoading}=useAuth();return isLoading?<p className="p-5">Se verifică sesiunea…</p>:!user?<p className="p-5">Autentifică-te pentru a continua.</p>:<SurveyJobsWorkspace key={user.id} initialJob={params.get('id')||undefined}/>;}
export default function SurveysPage(){return <Suspense fallback={<p className="p-5">Se încarcă…</p>}><Workspace/></Suspense>;}
