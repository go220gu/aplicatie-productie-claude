"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import OpenExplorerButton from '@/components/OpenExplorerButton';

type Adrese = { manual_path?: string; path_nas_print?: string };
/** Adresele fișierelor unei lucrări, numai de citit, fiecare cu butonul Explorer. Cu „comanda” le citește singură. */
export default function AdreseFisiere({ comanda, adrese }: { comanda?: string; adrese?: Adrese }) {
  const [citite, setCitite] = useState<Adrese | null>(null);
  useEffect(() => {
    if (!comanda) return; let activ = true;
    void pb.collection('comenzi').getOne<Adrese>(comanda, { fields: 'manual_path,path_nas_print', requestKey: null }).then(r => { if (activ) setCitite(r); }).catch(() => {});
    return () => { activ = false; };
  }, [comanda]);
  const a = adrese || citite, randuri = ([['Tăiere și prelucrare', a?.manual_path], ['Print', a?.path_nas_print]] as const).filter(r => r[1]?.trim());
  if (!randuri.length) return null;
  return <div data-adrese-fisiere className="space-y-1.5 rounded-lg bg-slate-50 p-2.5">{randuri.map(([nume, cale]) => <div key={nume} className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-slate-600">{nume}</p><p className="select-text break-all font-mono text-[11px] text-slate-600">{cale}</p></div><OpenExplorerButton value={cale!} label={`Deschide în Explorer: ${nume}`}/></div>)}</div>;
}
