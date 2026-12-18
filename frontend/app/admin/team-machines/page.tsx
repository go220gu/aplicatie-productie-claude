"use client";

import { Suspense } from 'react';
import TeamMachinesWorkspace from '@/components/TeamMachinesWorkspace';

export default function TeamMachinesPage() {
  return <Suspense fallback={<p className="p-6 text-sm text-slate-500">Se încarcă…</p>}><TeamMachinesWorkspace /></Suspense>;
}
