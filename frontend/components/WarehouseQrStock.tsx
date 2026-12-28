"use client";
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Package } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { categoryPath, type WarehouseCategory } from '@/lib/warehouseOrganization';
import { useDate } from '@/hooks/useDate';
import Miscare, { type StocMaterial } from '@/components/magazie/Miscare';
import { Avertizare } from '@/components/ui/Baza';

/** Pagina deschisă de codul QR lipit pe raft. */
export default function WarehouseQrStock({ materialId }: { materialId: string | null }) {
  const [d, setD] = useState<StocMaterial | null>(null), { date: categorii } = useDate(() => pb.collection('categorii_materiale').getFullList<WarehouseCategory>({ requestKey: null }), []), m = d?.material;
  return <main className="mx-auto min-h-dvh w-full max-w-xl bg-slate-50 p-4 pb-10">
    <header className="mb-4 flex items-center gap-3">{m?.imagine ? <Image unoptimized width={112} height={112} src={pb.files.getURL(m, m.imagine)} alt="" className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"/> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200"><Package size={24}/></span>}
      <div className="min-w-0 flex-1"><h1 className="break-words text-lg font-bold leading-tight text-slate-900">{m?.nume || 'Material'}</h1><p className="text-xs text-slate-500">{[m?.cod_produs, m && categorii && categoryPath(categorii, m.categorie_id)].filter(Boolean).join(' · ')}</p></div>
      <Link href="/magazie" className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium">Magazie</Link></header>
    {materialId ? <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><Miscare materialId={materialId} onDate={setD}/></div> : <Avertizare ton="red">Codul QR nu conține un material. Printează-l din nou din Magazie.</Avertizare>}
  </main>;
}
