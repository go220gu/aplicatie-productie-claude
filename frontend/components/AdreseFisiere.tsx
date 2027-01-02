"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import OpenExplorerButton from '@/components/OpenExplorerButton';

type Adrese = { manual_path?: string; path_nas_print?: string };
/** Adresele fișierelor unei lucrări, numai de citit, fiecare cu butonul Explorer. Cu „comanda” le citește singură. */
export default function AdreseFisiere({ comanda, adrese, titlu = false }: { comanda?: string; adrese?: Adrese; titlu?: boolean }) {
  const [citite, setCitite] = useState<Adrese | null>(null);
  useEffect(() => {
    if (!comanda) return; let activ = true;
    void pb.collection('comenzi').getOne<Adrese>(comanda, { fields: 'manual_path,path_nas_print', requestKey: null }).then(r => { if (activ) setCitite(r); }).catch(() => {});
    return () => { activ = false; };
  }, [comanda]);
  const a = adrese || citite, randuri = ([['Tăiere și prelucrare', a?.manual_path], ['Print', a?.path_nas_print]] as const).filter(r => r[1]?.trim());
  if (!randuri.length) return null;
  // Calea lungă se taie la început: numele dosarului lucrării este la sfârșit.
  return <section data-adrese-fisiere>{titlu && <h3 className="mb-1 text-sm font-semibold text-slate-900">Fișiere</h3>}<div className="divide-y divide-slate-200 border-b border-slate-200">{randuri.map(([nume, cale]) => <div key={nume} className="flex items-center gap-3 py-1.5"><span className="w-[8.5rem] shrink-0 text-sm text-slate-900">{nume}</span><span dir="rtl" title={cale} className="min-w-0 flex-1 select-text truncate text-left text-sm text-slate-500"><bdi dir="ltr">{cale}</bdi></span><OpenExplorerButton value={cale!} label={`Deschide în Explorer: ${nume}`}/></div>)}</div></section>;
}
