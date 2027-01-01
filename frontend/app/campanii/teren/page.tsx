"use client";
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import EchipaMea from '@/components/campanii/EchipaMea';
import { SeIncarca } from '@/components/ui/Baza';

function Continut() { const q = useSearchParams(), id = q.get('id') || '', e = q.get('echipa') || ''; return <EchipaMea key={id + e} id={id} echipa={e}/>; }
export default function TerenCampanii() { return <Suspense fallback={<SeIncarca/>}><Continut/></Suspense>; }
