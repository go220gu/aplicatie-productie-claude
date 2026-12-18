"use client";

import { Suspense } from 'react';
import Sidebar from '@/components/Sidebar';
import WorkflowIssuesWorkspace from '@/components/WorkflowIssuesWorkspace';

export default function WorkflowIssuesPage() {
  return <div className="flex min-h-screen bg-slate-50"><Sidebar /><main className="min-w-0 flex-1 px-3 pb-10 pt-16 md:px-6 md:pt-4"><Suspense fallback={<p className="text-sm text-slate-500">Se încarcă problemele…</p>}><WorkflowIssuesWorkspace /></Suspense></main></div>;
}
