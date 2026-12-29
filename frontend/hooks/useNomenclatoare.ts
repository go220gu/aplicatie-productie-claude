"use client";
import { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { loadProcessCurrency } from '@/lib/processPricing';
import type { ProcessDefinition, StockFormat, StockMaterial } from '@/lib/estimateTypes';

/** Materialele, formatele și procesele firmei, pentru tabelele de consum. */
export function useNomenclatoare(activ = true) {
  const [stocMateriale, setMateriale] = useState<StockMaterial[]>([]), [stocFormate, setFormate] = useState<StockFormat[]>([]), [proceseDefinite, setProcese] = useState<ProcessDefinition[]>([]), [lipsa, setLipsa] = useState(false);
  const magazie = useCallback(async () => {
    const o = { sort: 'nume', requestKey: null }, [m, f] = await Promise.all([pb.collection('materiale').getFullList<StockMaterial>({ ...o, expand: 'formate_suportate' }), pb.collection('formate').getFullList<StockFormat>(o)]); setMateriale(m); setFormate(f);
  }, []);
  useEffect(() => {
    if (!activ) return;
    void Promise.allSettled([Promise.resolve().then(magazie), Promise.all([pb.collection('procese_definitii').getFullList<ProcessDefinition>({ sort: 'nume', requestKey: null }), loadProcessCurrency(pb)]).then(([p, moneda]) => setProcese(p.map(x => ({ ...x, moneda }))))]).then(r => setLipsa(r.some(x => x.status === 'rejected')));
  }, [activ, magazie]);
  return { stocMateriale, stocFormate, proceseDefinite, onMaterialAdded: () => magazie().catch(() => {}), lipsa };
}
