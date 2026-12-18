"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Sidebar from '@/components/Sidebar';
import { usePermissions } from '@/hooks/usePermissions';
import { useAppFeature } from '@/context/AppFeaturesProvider';
const OrderedMaterials = dynamic(() => import('@/components/OrderedMaterialsDialog'), { ssr: false });
export default function OrderedMaterialsPage() {
  const router = useRouter(), { can, loading } = usePermissions(), [sidebarOpen, setSidebarOpen] = useState(true);
  const receipts = useAppFeature('procurementReceipts'), transfers = useAppFeature('receiptStockTransfers');
  return <div className="flex h-dvh overflow-hidden bg-slate-100"><Sidebar onToggle={setSidebarOpen}/><main className={`flex h-full min-h-0 min-w-0 flex-1 flex-col ${sidebarOpen ? 'md:ml-64' : 'ml-0'}`}>
    {loading ? <p className="p-10">Se încarcă…</p> : can('aprovizionare') === 'none' ? <p className="p-10">Nu ai acces la aprovizionare.</p> : !receipts || !transfers ? <p className="p-10">Activează Recepții și Transferul recepțiilor în magazie din funcțiile firmei.</p> : <OrderedMaterials embedded onClose={() => router.push('/aprovizionare')}/>}
  </main></div>;
}
