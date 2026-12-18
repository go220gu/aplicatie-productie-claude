"use client";
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import WarehouseQrStock from '@/components/WarehouseQrStock';
function StockPage() { const params = useSearchParams(); return <WarehouseQrStock materialId={params.get('id')} />; }
export default function Page() { return <Suspense fallback={<p className="p-4">Se încarcă materialul…</p>}><StockPage /></Suspense>; }
