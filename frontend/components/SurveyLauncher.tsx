"use client";
import Link from 'next/link';
import {useAuth} from '@/context/AuthProvider';
import {Ruler,ArrowUpRight} from 'lucide-react';
export default function SurveyLauncher({compact=false}:{compact?:boolean}){const {user}=useAuth();return user?<Link data-tour="surveys" href="/relevee" className={compact?'group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md md:p-6':'flex min-h-24 items-center justify-center rounded-3xl bg-cyan-600 p-5 text-2xl font-bold text-white shadow-xl'}>{compact?<><div className="mb-4 flex items-center justify-between"><span className="rounded-xl bg-cyan-50 p-3 text-cyan-600"><Ruler size={23}/></span><ArrowUpRight size={17} className="text-slate-400"/></div><h2 className="text-lg font-semibold">Releveele mele</h2><p className="mt-1 text-sm text-slate-500">Fotografii, cote și rapoarte din teren.</p></>:'Releveele mele'}</Link>:null;}
