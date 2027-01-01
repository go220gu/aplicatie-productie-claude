"use client";
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import FisaCampanie from '@/components/campanii/FisaCampanie';
import ListaCampanii from '@/components/campanii/ListaCampanii';
import { SeIncarca } from '@/components/ui/Baza';

function Continut() { const id = useSearchParams().get('id') || ''; return /^[a-z0-9]{15}$/.test(id) ? <FisaCampanie key={id} id={id}/> : <ListaCampanii/>; }
export default function Campanii() { return <Suspense fallback={<SeIncarca/>}><Continut/></Suspense>; }
